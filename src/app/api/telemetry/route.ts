import { NextResponse } from "next/server";
import { recordVisitorSession } from "@/lib/telemetryStore";
import { supabaseAdmin } from "@/lib/supabase";
import {
  extractGeoFromRequest,
  recordUserTelemetryEvent,
} from "@/lib/userTelemetry";

export const runtime = "nodejs";

function parseUserAgent(ua: string) {
  let browser = "სხვა";
  let os = "სხვა";

  // Detect OS
  if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/windows nt/i.test(ua)) os = "Windows";
  else if (/macintosh|mac os x/i.test(ua)) os = "macOS";
  else if (/linux/i.test(ua)) os = "Linux";

  // Detect Browser
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/opr\/|opera/i.test(ua)) browser = "Opera";
  else if (/brave/i.test(ua)) browser = "Brave";
  else if (/chrome|crios/i.test(ua)) browser = "Chrome";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = "Safari";

  return { browser, os };
}

export async function POST(request: Request) {
  try {
    const rawIp =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "127.0.0.1";

    const ua = request.headers.get("user-agent") || "";
    const { browser: uaBrowser, os: uaOs } = parseUserAgent(ua);

    let body: Record<string, unknown> = {};
    try {
      const parsed: unknown = await request.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      // Beacon or raw text
    }

    const deviceType: "mobile" | "desktop" | "tablet" =
      body.deviceType === "mobile" || body.deviceType === "tablet" || body.deviceType === "desktop"
        ? body.deviceType
        : /mobile|android|iphone/i.test(ua)
        ? "mobile"
        : "desktop";

    const asString = (val: unknown, fallback: string, maxLen = 80): string =>
      typeof val === "string" && val.trim() ? val.trim().slice(0, maxLen) : fallback;

    const session = recordVisitorSession({
      ip: rawIp.slice(0, 64),
      deviceType,
      screenResolution: asString(body.screenResolution, "უცნობი", 32),
      viewport: asString(body.viewport, "უცნობი", 32),
      browser: asString(body.browser, uaBrowser, 40),
      os: asString(body.os, uaOs, 40),
      language: asString(body.language, "ka", 24),
      batteryLevel:
        typeof body.batteryLevel === "number" &&
        Number.isFinite(body.batteryLevel) &&
        body.batteryLevel >= 0 &&
        body.batteryLevel <= 100
          ? Math.round(body.batteryLevel)
          : null,
      batteryCharging: typeof body.batteryCharging === "boolean" ? body.batteryCharging : null,
      batteryProtected: Boolean(body.batteryProtected),
      page: asString(body.page, "/", 120),
      referrer: asString(body.referrer, "direct", 120),
      connectionType:
        typeof body.connectionType === "string" && body.connectionType.trim()
          ? body.connectionType.trim().slice(0, 24)
          : undefined,
    });

    // If authenticated user sent a Bearer token, also persist to their private user dossier
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const { data } = await supabaseAdmin.auth.getUser(token);
          if (data?.user?.id) {
            const geo = extractGeoFromRequest(request);
            await recordUserTelemetryEvent({
              userId: data.user.id,
              ip: rawIp,
              city: geo.city,
              country: geo.country,
              action: "visit",
              page: session.page,
              deviceType: session.deviceType,
              os: session.os,
              browser: session.browser,
              screenResolution: session.screenResolution,
              viewport: session.viewport,
              language: session.language,
              connectionType: session.connectionType,
              batteryLevel: session.batteryLevel,
              batteryCharging: session.batteryCharging,
              userAgent: ua,
            });
          }
        } catch {
          // non-blocking
        }
      }
    }

    return NextResponse.json({ ok: true, id: session.id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
