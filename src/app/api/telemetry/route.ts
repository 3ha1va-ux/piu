import { NextResponse } from "next/server";
import {
  normalizeTrafficSource,
  recordActionEvent,
  recordBotHit,
  recordFailureEvent,
  recordVisitorSession,
  type ActionEventName,
  type FailureContext,
} from "@/lib/telemetryStore";
import { supabaseAdmin } from "@/lib/supabase";
import {
  extractGeoFromRequest,
  recordUserTelemetryEvent,
} from "@/lib/userTelemetry";

export const runtime = "nodejs";

const BOT_UA_REGEX =
  /googlebot|bingbot|yandex|baiduspider|duckduckbot|slurp|facebookexternalhit|facebot|twitterbot|linkedinbot|whatsapp|telegrambot|discordbot|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|perplexitybot|headlesschrome|lighthouse|puppeteer|playwright|applebot|crawler|spider|curl\/|wget\/|python-requests/i;

const VALID_ACTION_EVENTS = new Set<ActionEventName>([
  "call_click",
  "share_click",
  "poster_open",
  "route_click",
]);

const VALID_FAILURE_CONTEXTS = new Set<FailureContext>([
  "listing_submit",
  "photo_process",
  "video_upload",
  "auth_google",
  "auth_email",
  "auth_callback",
  "listing_edit",
]);

function parseUserAgent(ua: string) {
  let browser = "სხვა";
  let os = "სხვა";

  if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/windows nt/i.test(ua)) os = "Windows";
  else if (/macintosh|mac os x/i.test(ua)) os = "macOS";
  else if (/linux/i.test(ua)) os = "Linux";

  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/opr\/|opera/i.test(ua)) browser = "Opera";
  else if (/fban|fbav/i.test(ua)) browser = "Facebook App";
  else if (/instagram/i.test(ua)) browser = "Instagram App";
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

    // Separate search engine crawlers & automated bots from real human visitor stats
    // (Bots are NEVER blocked from crawling/indexing piu.ge — only separated in analytics)
    if (BOT_UA_REGEX.test(ua)) {
      await recordBotHit();
      return NextResponse.json({ ok: true, bot: true });
    }

    const { browser: uaBrowser, os: uaOs } = parseUserAgent(ua);
    const geo = extractGeoFromRequest(request);

    let body: Record<string, unknown> = {};
    try {
      const parsed: unknown = await request.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      // Beacon or empty body
    }

    // Lightweight funnel action event (call_click, share_click, poster_open, route_click)
    if (body.type === "event") {
      const ev = typeof body.event === "string" ? body.event : "";
      if (VALID_ACTION_EVENTS.has(ev as ActionEventName)) {
        await recordActionEvent(ev as ActionEventName);
      }
      return NextResponse.json({ ok: true, event: ev });
    }

    // Client-side failure / error telemetry (strictly allowlisted & length-capped)
    if (body.type === "error") {
      const ctx = typeof body.context === "string" ? body.context : "";
      const rawMsg = typeof body.message === "string" ? body.message.trim() : "";
      if (!VALID_FAILURE_CONTEXTS.has(ctx as FailureContext) || !rawMsg) {
        return NextResponse.json({ ok: true, ignored: true });
      }

      const errDeviceType: "mobile" | "desktop" | "tablet" =
        /ipad|android(?!.*mobile)/i.test(ua)
          ? "tablet"
          : /mobile|android|iphone|ipod/i.test(ua)
          ? "mobile"
          : "desktop";
      const errPage =
        typeof body.page === "string" && body.page.trim()
          ? body.page.trim().slice(0, 120)
          : "/";
      const errStatus =
        typeof body.status === "number" &&
        Number.isFinite(body.status) &&
        body.status >= 100 &&
        body.status <= 599
          ? Math.trunc(body.status)
          : undefined;

      let errUserId: string | undefined;
      let errUserEmail: string | undefined;
      const errAuthHeader = request.headers.get("authorization");
      if (errAuthHeader?.startsWith("Bearer ")) {
        const token = errAuthHeader.slice(7).trim();
        if (token) {
          try {
            const { data } = await supabaseAdmin.auth.getUser(token);
            if (data?.user?.id) {
              errUserId = data.user.id;
              errUserEmail = data.user.email || undefined;
            }
          } catch {
            // non-blocking
          }
        }
      }

      await recordFailureEvent({
        context: ctx as FailureContext,
        message: rawMsg,
        status: errStatus,
        page: errPage,
        ip: rawIp.slice(0, 64),
        city: geo.city,
        country: geo.country,
        deviceType: errDeviceType,
        browser: uaBrowser,
        os: uaOs,
        userId: errUserId,
        userEmail: errUserEmail,
      });

      if (errUserId) {
        try {
          await recordUserTelemetryEvent({
            userId: errUserId,
            ip: rawIp,
            city: geo.city,
            country: geo.country,
            action: "error",
            page: errPage,
            deviceType: errDeviceType,
            os: uaOs,
            browser: uaBrowser,
            userAgent: ua,
            details: `[${ctx}${errStatus ? ` ${errStatus}` : ""}] ${rawMsg.slice(0, 160)}`,
          });
        } catch {
          // non-blocking
        }
      }

      return NextResponse.json({ ok: true, logged: true });
    }

    const deviceType: "mobile" | "desktop" | "tablet" =
      body.deviceType === "mobile" ||
      body.deviceType === "tablet" ||
      body.deviceType === "desktop"
        ? body.deviceType
        : /mobile|android|iphone/i.test(ua)
        ? "mobile"
        : "desktop";

    const asString = (val: unknown, fallback: string, maxLen = 80): string =>
      typeof val === "string" && val.trim()
        ? val.trim().slice(0, maxLen)
        : fallback;

    const referrer = asString(body.referrer, "direct", 160);
    const utmSource =
      typeof body.utmSource === "string" && body.utmSource.trim()
        ? body.utmSource.trim().slice(0, 50)
        : undefined;
    const utmCampaign =
      typeof body.utmCampaign === "string" && body.utmCampaign.trim()
        ? body.utmCampaign.trim().slice(0, 60)
        : undefined;

    // Detect in-app browser traffic sources even when referrer is stripped by Facebook/Instagram apps
    const inferredUtm =
      utmSource ||
      (/fban|fbav/i.test(ua)
        ? "facebook"
        : /instagram/i.test(ua)
        ? "instagram"
        : /bytedance|tiktok/i.test(ua)
        ? "tiktok"
        : undefined);

    const source = normalizeTrafficSource(referrer, inferredUtm);

    // Resolve authenticated user if Bearer token is present
    let userId: string | undefined;
    let userEmail: string | undefined;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const { data } = await supabaseAdmin.auth.getUser(token);
          if (data?.user?.id) {
            userId = data.user.id;
            userEmail = data.user.email || undefined;
          }
        } catch {
          // non-blocking
        }
      }
    }

    const isStepProgress = Boolean(body.isStepProgress);

    const session = await recordVisitorSession(
      {
        visitorId: asString(body.visitorId, rawIp, 40),
        ip: rawIp.slice(0, 64),
        city: geo.city,
        country: geo.country,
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
        batteryCharging:
          typeof body.batteryCharging === "boolean" ? body.batteryCharging : null,
        batteryProtected: Boolean(body.batteryProtected),
        page: asString(body.page, "/", 120),
        referrer,
        source,
        utmCampaign,
        connectionType:
          typeof body.connectionType === "string" && body.connectionType.trim()
            ? body.connectionType.trim().slice(0, 24)
            : undefined,
        userId,
        userEmail,
      },
      { isStepProgress },
    );

    // Also persist to the signed-in user's private moderation dossier
    if (userId) {
      try {
        await recordUserTelemetryEvent({
          userId,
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
      } catch {
        // non-blocking
      }
    }

    return NextResponse.json({ ok: true, id: session.id });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
