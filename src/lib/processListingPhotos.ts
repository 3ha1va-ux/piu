import "server-only";

import { storeMediaObject } from "@/lib/mediaStorage";

/** Max upload size accepted before server-side compression (bytes). */
export const MAX_PHOTO_UPLOAD_BYTES = 12_000_000;

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i;

/**
 * Accept image uploads even when mobile WebViews (Android Gallery / Facebook IAB)
 * omit `file.type` (sending empty string or `application/octet-stream`).
 */
export function isAcceptedImageFile(f: File): boolean {
  if (f.size <= 0 || f.size > MAX_PHOTO_UPLOAD_BYTES) return false;
  if (f.type && f.type.startsWith("image/")) return true;
  if (IMAGE_EXT_RE.test(f.name || "")) return true;
  if (!f.type || f.type === "application/octet-stream") return true;
  return false;
}

function inferImageMeta(file: File): { ext: string; contentType: string } {
  const mime = (file.type || "").toLowerCase();
  const name = (file.name || "").toLowerCase();
  if (mime.includes("png") || name.endsWith(".png")) {
    return { ext: "png", contentType: "image/png" };
  }
  if (mime.includes("webp") || name.endsWith(".webp")) {
    return { ext: "webp", contentType: "image/webp" };
  }
  if (mime.includes("avif") || name.endsWith(".avif")) {
    return { ext: "avif", contentType: "image/avif" };
  }
  return { ext: "jpg", contentType: "image/jpeg" };
}

export type ProcessedListingPhotos = {
  photoUrls: string[];
  photoIconUrl: string;
  mainPhotoIndex: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let sharpInstance: any = null;
let sharpChecked = false;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getSharp(): Promise<any | null> {
  if (sharpChecked) return sharpInstance;
  sharpChecked = true;
  try {
    // Dynamic import prevents sharp native binary crash at startup in serverless environments
    const mod = await import("sharp");
    sharpInstance = mod.default || mod;
    return sharpInstance;
  } catch (err) {
    console.warn("sharp library is not available in current runtime, falling back to raw media storage:", err);
    sharpInstance = null;
    return null;
  }
}

/**
 * Process uploaded files: AVIF gallery images + one tiny icon for the main photo.
 * Falls back to JPEG or raw storage if sharp/AVIF encoding fails.
 */
export async function processAndStoreListingPhotos(
  listingId: string,
  files: File[],
  mainPhotoIndex = 0,
): Promise<ProcessedListingPhotos | null> {
  const images = files.filter(isAcceptedImageFile);
  if (images.length === 0) return null;

  const clampedMain = Math.min(
    Math.max(0, mainPhotoIndex),
    images.length - 1,
  );

  const photoUrls: string[] = [];
  let photoIconUrl = "";
  const sharp = await getSharp();

  for (let i = 0; i < images.length; i++) {
    const file = images[i]!;
    const input = Buffer.from(await file.arrayBuffer());

    // If sharp is not available (e.g. Lambda without native libvips), store raw image
    if (!sharp) {
      const meta = inferImageMeta(file);
      const full = await storeMediaObject({
        key: `uploads/${listingId}/photo-${i + 1}.${meta.ext}`,
        body: input,
        contentType: meta.contentType,
      });
      photoUrls.push(full.url);
      if (i === clampedMain) {
        photoIconUrl = full.url;
      }
      continue;
    }

    let fullBuf: Buffer;
    let fullType = "image/avif";
    let fullExt = "avif";
    try {
      fullBuf = await sharp(input)
        .rotate()
        .resize({
          width: 1600,
          height: 1600,
          fit: "inside",
          withoutEnlargement: true,
        })
        .avif({ quality: 52, effort: 4 })
        .toBuffer();
    } catch {
      try {
        fullBuf = await sharp(input)
          .rotate()
          .resize({
            width: 1600,
            height: 1600,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({ quality: 82, mozjpeg: true })
          .toBuffer();
        fullType = "image/jpeg";
        fullExt = "jpg";
      } catch {
        fullBuf = input;
        fullType = file.type || "image/jpeg";
        fullExt = "jpg";
      }
    }

    const full = await storeMediaObject({
      key: `uploads/${listingId}/photo-${i + 1}.${fullExt}`,
      body: fullBuf,
      contentType: fullType,
    });
    photoUrls.push(full.url);

    if (i === clampedMain) {
      let iconBuf: Buffer;
      let iconType = "image/avif";
      let iconExt = "avif";
      try {
        iconBuf = await sharp(input)
          .rotate()
          .resize({ width: 72, height: 72, fit: "cover", position: "attention" })
          .avif({ quality: 38, effort: 4 })
          .toBuffer();
      } catch {
        try {
          iconBuf = await sharp(input)
            .rotate()
            .resize({ width: 72, height: 72, fit: "cover", position: "attention" })
            .jpeg({ quality: 70, mozjpeg: true })
            .toBuffer();
          iconType = "image/jpeg";
          iconExt = "jpg";
        } catch {
          iconBuf = fullBuf;
          iconType = fullType;
          iconExt = fullExt;
        }
      }
      const icon = await storeMediaObject({
        key: `uploads/${listingId}/photo-${i + 1}-icon.${iconExt}`,
        body: iconBuf,
        contentType: iconType,
      });
      photoIconUrl = icon.url;
    }
  }

  if (!photoIconUrl && photoUrls[0]) {
    photoIconUrl = photoUrls[0];
  }

  return {
    photoUrls,
    photoIconUrl,
    mainPhotoIndex: clampedMain,
  };
}

/**
 * Process and store additional photos uploaded during listing edit.
 * Uses unique timestamped keys so existing kept photos are never overwritten.
 */
export async function processAdditionalListingPhotos(
  listingId: string,
  files: File[],
): Promise<{ url: string; iconUrl: string }[]> {
  const images = files.filter(isAcceptedImageFile);
  if (images.length === 0) return [];

  const sharp = await getSharp();
  const stamp = Date.now().toString(36);
  const results: { url: string; iconUrl: string }[] = [];

  for (let i = 0; i < images.length; i++) {
    const file = images[i]!;
    const input = Buffer.from(await file.arrayBuffer());
    const slot = `edit-${stamp}-${i + 1}`;

    if (!sharp) {
      const meta = inferImageMeta(file);
      const full = await storeMediaObject({
        key: `uploads/${listingId}/${slot}.${meta.ext}`,
        body: input,
        contentType: meta.contentType,
      });
      results.push({ url: full.url, iconUrl: full.url });
      continue;
    }

    let fullBuf: Buffer;
    let fullType = "image/avif";
    let fullExt = "avif";
    try {
      fullBuf = await sharp(input)
        .rotate()
        .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
        .avif({ quality: 52, effort: 4 })
        .toBuffer();
    } catch {
      try {
        fullBuf = await sharp(input)
          .rotate()
          .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 82, mozjpeg: true })
          .toBuffer();
        fullType = "image/jpeg";
        fullExt = "jpg";
      } catch {
        fullBuf = input;
        fullType = file.type || "image/jpeg";
        fullExt = "jpg";
      }
    }

    const full = await storeMediaObject({
      key: `uploads/${listingId}/${slot}.${fullExt}`,
      body: fullBuf,
      contentType: fullType,
    });

    let iconUrl = full.url;
    try {
      const iconBuf = await sharp(input)
        .rotate()
        .resize({ width: 72, height: 72, fit: "cover", position: "attention" })
        .avif({ quality: 38, effort: 4 })
        .toBuffer();
      const icon = await storeMediaObject({
        key: `uploads/${listingId}/${slot}-icon.avif`,
        body: iconBuf,
        contentType: "image/avif",
      });
      iconUrl = icon.url;
    } catch {
      // fall back to full photo url
    }

    results.push({ url: full.url, iconUrl });
  }

  return results;
}
