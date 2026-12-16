import "server-only";

import { mkdirSync, writeFileSync, existsSync, unlinkSync } from "fs";
import path from "path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");

export type StoredObject = {
  /** Public URL used by the browser */
  url: string;
  /** Storage key / relative path */
  key: string;
};

function getR2BucketName(): string | null {
  const raw = (process.env.R2_BUCKET_NAME || process.env.R2_BUCKET)?.trim();
  return raw || null;
}

export function r2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      getR2BucketName() &&
      process.env.R2_PUBLIC_URL,
  );
}

export function getR2PublicBaseUrl(): string | null {
  const raw = process.env.R2_PUBLIC_URL?.trim();
  return raw ? raw.replace(/\/+$/, "") : null;
}

let s3Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (s3Client) return s3Client;
  s3Client = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
  return s3Client;
}

function ensureLocalUploadsDir() {
  try {
    if (!existsSync(UPLOADS_DIR)) mkdirSync(UPLOADS_DIR, { recursive: true });
  } catch {
    // Read-only serverless filesystem
  }
}

/**
 * Generate a SigV4 presigned PUT URL for direct browser-to-Cloudflare-R2 upload.
 * ContentLength & ContentType are cryptographically signed into the URL.
 */
export async function createR2PresignedUploadUrl(params: {
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds?: number;
}): Promise<{ signedUrl: string; publicUrl: string; key: string } | null> {
  if (!r2Configured()) return null;

  const cleanKey = params.key.replace(/^\/+/, "");
  const bucket = getR2BucketName()!;
  const publicBase = getR2PublicBaseUrl()!;

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: cleanKey,
    ContentType: params.contentType,
    ContentLength: params.contentLength,
    CacheControl: "public, max-age=31536000, immutable",
  });

  const signedUrl = await getSignedUrl(getR2Client(), command, {
    expiresIn: params.expiresInSeconds ?? 300,
  });

  return {
    signedUrl,
    publicUrl: `${publicBase}/${cleanKey}`,
    key: cleanKey,
  };
}

/**
 * Store a binary media object (photo / video) strictly in Cloudflare R2.
 * Supabase Storage is NEVER used for media.
 * Falls back to local `public/uploads` ONLY in local development when R2 is not configured.
 */
export async function storeMediaObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<StoredObject> {
  const { key, body, contentType } = params;
  const cleanKey = key.replace(/^\/+/, "");

  if (r2Configured()) {
    const bucket = getR2BucketName()!;
    const publicBase = getR2PublicBaseUrl()!;
    await getR2Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
        Body: body,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    return { key: cleanKey, url: `${publicBase}/${cleanKey}` };
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Cloudflare R2 is not configured (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL).",
    );
  }

  // Local development fallback only
  ensureLocalUploadsDir();
  const filename = cleanKey.replace(/^uploads\//, "").replace(/\//g, "-");
  const diskPath = path.join(UPLOADS_DIR, filename);
  writeFileSync(diskPath, body);
  return { key: `uploads/${filename}`, url: `/uploads/${filename}` };
}

export function isR2Enabled(): boolean {
  return r2Configured();
}

/**
 * Delete a media object from Cloudflare R2 (or local public/uploads in dev)
 * given its public URL. Safely ignores unknown/demo URLs.
 */
export async function deleteMediaObjectByUrl(url?: string | null): Promise<void> {
  if (!url || typeof url !== "string") return;
  const trimmed = url.trim();
  if (!trimmed) return;

  const publicBase = getR2PublicBaseUrl();
  if (r2Configured() && publicBase && trimmed.startsWith(`${publicBase}/`)) {
    const key = trimmed.slice(publicBase.length + 1).replace(/^\/+/, "");
    if (!key) return;
    try {
      await getR2Client().send(
        new DeleteObjectCommand({
          Bucket: getR2BucketName()!,
          Key: key,
        }),
      );
    } catch (err) {
      console.warn("Failed to delete R2 object:", key, err);
    }
    return;
  }

  // Local dev cleanup for /uploads/...
  if (trimmed.startsWith("/uploads/")) {
    const filename = path.basename(trimmed);
    const diskPath = path.join(UPLOADS_DIR, filename);
    try {
      if (existsSync(diskPath)) unlinkSync(diskPath);
    } catch {
      // ignore local fs errors
    }
  }
}

async function streamToBuffer(
  body: ReadableStream | NodeJS.ReadableStream | Blob | undefined,
): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (body instanceof Blob) {
    return Buffer.from(await body.arrayBuffer());
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** Read a JSON document from R2 (null if missing / R2 off). */
export async function readJsonFromR2<T>(key: string): Promise<T | null> {
  if (!r2Configured()) return null;
  try {
    const result = await getR2Client().send(
      new GetObjectCommand({
        Bucket: getR2BucketName()!,
        Key: key,
      }),
    );
    const buf = await streamToBuffer(
      result.Body as ReadableStream | NodeJS.ReadableStream | undefined,
    );
    return JSON.parse(buf.toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** Persist a JSON document to R2 when configured. */
export async function writeJsonToR2(key: string, data: unknown): Promise<boolean> {
  if (!r2Configured()) return false;
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: getR2BucketName()!,
      Key: key,
      Body: Buffer.from(JSON.stringify(data, null, 2), "utf8"),
      ContentType: "application/json",
      CacheControl: "no-store",
    }),
  );
  return true;
}
