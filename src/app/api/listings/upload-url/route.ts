import crypto from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { createR2PresignedUploadUrl } from "@/lib/mediaStorage";
import {
  extractClientIp,
  getAdminConfig,
  isEmailBlocked,
  isIpBlocked,
} from "@/lib/adminConfigStore";
import {
  extractGeoFromRequest,
  parseUaSimple,
  recordUserTelemetryEvent,
} from "@/lib/userTelemetry";
import { recordFailureEvent } from "@/lib/telemetryStore";

export const runtime = "nodejs";

const MAX_VIDEO_BYTES = 20_000_000;
const MAX_ACTIVE_LISTINGS_PER_USER = 3;
const ALLOWED_VIDEO_EXTS = new Set(["mp4", "mov", "webm", "m4v"]);

/** Per-user sliding-window rate limit: max 5 video upload URLs per hour. */
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_UPLOADS_PER_WINDOW = 5;
const uploadHistory = new Map<string, number[]>();

function isRateLimited(userId: string): boolean {
  const now = Date.now();
  if (uploadHistory.size > 1500) {
    for (const [k, list] of uploadHistory.entries()) {
      const fresh = list.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (fresh.length === 0) uploadHistory.delete(k);
      else uploadHistory.set(k, fresh);
    }
  }
  const prev = uploadHistory.get(userId) ?? [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_UPLOADS_PER_WINDOW) {
    uploadHistory.set(userId, recent);
    return true;
  }
  recent.push(now);
  uploadHistory.set(userId, recent);
  return false;
}

function extractExtension(fileName: string, mimeType: string): string {
  const fromName =
    fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
  if (ALLOWED_VIDEO_EXTS.has(fromName)) return fromName;
  if (mimeType.includes("webm")) return "webm";
  if (mimeType.includes("quicktime")) return "mov";
  return "mp4";
}

export async function POST(request: NextRequest) {
  let authedUserId: string | undefined;
  let authedUserEmail: string | undefined;
  try {
    const authHeader = request.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!token) {
      return NextResponse.json(
        { error: "ავტორიზაცია აუცილებელია." },
        { status: 401 },
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return NextResponse.json(
        { error: "სესია ვადაგასულია. გთხოვთ თავიდან შეხვიდეთ." },
        { status: 401 },
      );
    }

    const clientIp = extractClientIp(request);
    authedUserId = user.id;
    authedUserEmail = user.email || undefined;
    const adminConfig = await getAdminConfig();
    if (isIpBlocked(clientIp, adminConfig) || isEmailBlocked(user.email, adminConfig)) {
      return NextResponse.json(
        { error: "თქვენი წვდომა შეზღუდულია ადმინისტრაციის მიერ." },
        { status: 403 },
      );
    }

    // Enforce max 3 active listings per user before granting upload URLs
    try {
      const { count } = await supabaseAdmin
        .from("listings")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "active");

      if (count !== null && count >= MAX_ACTIVE_LISTINGS_PER_USER) {
        return NextResponse.json(
          {
            error:
              "ერთ მომხმარებელს შეუძლია მაქსიმუმ 3 აქტიური განცხადების განთავსება. ახლის დასამატებლად დაასრულეთ ან წაშალეთ ძველი განცხადება პირად კაბინეტში.",
          },
          { status: 429 },
        );
      }
    } catch {
      // ignore transient count error
    }

    if (isRateLimited(user.id)) {
      return NextResponse.json(
        {
          error:
            "ვიდეოს ატვირთვის დროებითი ლიმიტი ამოწურულია (მაქს. 5 საათში).",
        },
        { status: 429 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      fileName?: unknown;
      mimeType?: unknown;
      sizeBytes?: unknown;
    } | null;

    const fileName =
      typeof body?.fileName === "string" ? body.fileName : "video.mp4";
    const rawMime =
      typeof body?.mimeType === "string"
        ? body.mimeType.trim().toLowerCase()
        : "";
    const ext = extractExtension(fileName, rawMime);
    const mimeType = rawMime.startsWith("video/")
      ? rawMime
      : ext === "mov"
      ? "video/quicktime"
      : ext === "webm"
      ? "video/webm"
      : /\.(mp4|mov|webm|m4v|3gp)$/i.test(fileName)
      ? "video/mp4"
      : "";
    const sizeBytes = typeof body?.sizeBytes === "number" ? body.sizeBytes : 0;

    if (!mimeType.startsWith("video/")) {
      return NextResponse.json(
        { error: "დასაშვებია მხოლოდ ვიდეო ფაილი (MP4, MOV, WEBM)." },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(sizeBytes) ||
      sizeBytes <= 0 ||
      sizeBytes > MAX_VIDEO_BYTES
    ) {
      return NextResponse.json(
        { error: "ვიდეო მაქსიმუმ 20MB უნდა იყოს." },
        { status: 400 },
      );
    }

    const objectPath = `videos/${user.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;

    const presigned = await createR2PresignedUploadUrl({
      key: objectPath,
      contentType: mimeType,
      contentLength: sizeBytes,
      expiresInSeconds: 300,
    });

    if (!presigned) {
      return NextResponse.json(
        {
          error:
            "Cloudflare R2 მედია-საცავი ჯერ არ არის კონფიგურირებული.",
        },
        { status: 503 },
      );
    }

    return NextResponse.json({
      signedUrl: presigned.signedUrl,
      path: presigned.key,
      publicUrl: presigned.publicUrl,
      contentType: mimeType,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("Failed to create R2 upload URL:", err);
    const ua = request.headers.get("user-agent") || "";
    const parsedUa = parseUaSimple(ua);
    const geo = extractGeoFromRequest(request);
    const ip = extractClientIp(request);
    after(async () => {
      try {
        await recordFailureEvent({
          context: "video_upload",
          message: `R2 upload-url error: ${errMsg}`,
          status: 500,
          page: "/gancxadeba",
          ip,
          city: geo.city,
          country: geo.country,
          deviceType: parsedUa.deviceType,
          browser: parsedUa.browser,
          os: parsedUa.os,
          userId: authedUserId,
          userEmail: authedUserEmail,
        });
        if (authedUserId) {
          await recordUserTelemetryEvent({
            userId: authedUserId,
            ip,
            city: geo.city,
            country: geo.country,
            action: "error",
            page: "/gancxadeba",
            deviceType: parsedUa.deviceType,
            os: parsedUa.os,
            browser: parsedUa.browser,
            userAgent: ua,
            details: `[video_upload 500] ${errMsg.slice(0, 150)}`,
          });
        }
      } catch {
        // non-blocking
      }
    });
    return NextResponse.json(
      { error: "სერვერის შეცდომა ატვირთვის მომზადებისას." },
      { status: 500 },
    );
  }
}
