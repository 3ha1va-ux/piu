import { after, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Anti-spam sliding windows (temporary only — NEVER permanently bans a user)
const EMAIL_COOLDOWN_MS = 60 * 1000; // 1 email per 60 seconds per email
const EMAIL_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
const EMAIL_DAILY_MAX = 3; // Max 3 sign-in emails per email address / 24h

const IP_HOURLY_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const IP_HOURLY_MAX = 5; // Max 5 sign-in emails per IP / hour
const IP_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
const IP_DAILY_MAX = 10; // Max 10 sign-in emails per IP / 24h

const MAX_TRACKED_KEYS = 3000;

interface RateLimitStore {
  byEmail: Map<string, number[]>;
  byIp: Map<string, number[]>;
}

const globalForRateLimit = globalThis as unknown as {
  __piuAuthLinkRateLimit?: RateLimitStore;
};

function getStore(): RateLimitStore {
  if (!globalForRateLimit.__piuAuthLinkRateLimit) {
    globalForRateLimit.__piuAuthLinkRateLimit = {
      byEmail: new Map<string, number[]>(),
      byIp: new Map<string, number[]>(),
    };
  }
  return globalForRateLimit.__piuAuthLinkRateLimit;
}

function pruneMap(map: Map<string, number[]>, maxAgeMs: number, now: number) {
  if (map.size < 1500) return;
  for (const [key, timestamps] of map.entries()) {
    const fresh = timestamps.filter((t) => now - t < maxAgeMs);
    if (fresh.length === 0) {
      map.delete(key);
    } else {
      map.set(key, fresh);
    }
  }
  // Hard safety cap against memory exhaustion under extreme DDoS
  if (map.size > MAX_TRACKED_KEYS) {
    const toRemove = map.size - MAX_TRACKED_KEYS;
    let removed = 0;
    for (const key of map.keys()) {
      map.delete(key);
      removed += 1;
      if (removed >= toRemove) break;
    }
  }
}

function getFreshTimestamps(
  map: Map<string, number[]>,
  key: string,
  windowMs: number,
  now: number,
): number[] {
  const existing = map.get(key);
  if (!existing || existing.length === 0) return [];
  const fresh = existing.filter((t) => now - t < windowMs);
  if (fresh.length === 0) {
    map.delete(key);
  } else if (fresh.length !== existing.length) {
    map.set(key, fresh);
  }
  return fresh;
}

function recordTimestamp(map: Map<string, number[]>, key: string, now: number) {
  const existing = map.get(key) || [];
  existing.push(now);
  map.set(key, existing);
}

function resolveSafeRedirect(raw: unknown, request: Request): string {
  const fallback = "https://piu.ge";
  let reqOrigin = fallback;
  try {
    reqOrigin = new URL(request.url).origin;
  } catch {
    reqOrigin = fallback;
  }

  if (typeof raw !== "string" || !raw.trim()) {
    return reqOrigin;
  }

  try {
    const parsed = new URL(raw.trim());
    const allowedOrigins = new Set([
      "https://piu.ge",
      "https://www.piu.ge",
      reqOrigin,
    ]);
    const isLocalhost =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (allowedOrigins.has(parsed.origin) || isLocalhost) {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return reqOrigin;
}

const DEFAULT_SUPABASE_URL = "https://etxrjqodhxbbpcmwdkjb.supabase.co";
const DEFAULT_ANON_KEY = "sb_publishable_M14kTz239MvcYwCvuDwH-A_ctplZszw";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      redirectTo?: unknown;
    } | null;

    const cleanEmail =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!cleanEmail || cleanEmail.length > 160 || !EMAIL_REGEX.test(cleanEmail)) {
      return NextResponse.json(
        { ok: false, code: "invalid_email", error: "Invalid email address" },
        { status: 400 },
      );
    }

    const ip = extractClientIp(request);

    // 1. Check Admin Blocklist (fail-safe so config issues never crash login)
    try {
      const config = await getAdminConfig();
      if (isIpBlocked(ip, config) || isEmailBlocked(cleanEmail, config)) {
        return NextResponse.json(
          { ok: false, code: "blocked", error: "Access restricted" },
          { status: 403 },
        );
      }
    } catch {
      // Never fail closed on transient config read error
    }

    // 2. Temporary sliding-window rate limits (Email + IP)
    const now = Date.now();
    const store = getStore();
    pruneMap(store.byEmail, EMAIL_DAILY_WINDOW_MS, now);
    pruneMap(store.byIp, IP_DAILY_WINDOW_MS, now);

    const emailHits = getFreshTimestamps(
      store.byEmail,
      cleanEmail,
      EMAIL_DAILY_WINDOW_MS,
      now,
    );
    const lastEmailHit = emailHits[emailHits.length - 1];
    if (lastEmailHit && now - lastEmailHit < EMAIL_COOLDOWN_MS) {
      return NextResponse.json(
        { ok: false, code: "cooldown_60s", error: "Please wait 60 seconds" },
        { status: 429 },
      );
    }
    if (emailHits.length >= EMAIL_DAILY_MAX) {
      return NextResponse.json(
        {
          ok: false,
          code: "email_daily_limit",
          error: "Daily email limit reached (3/24h)",
        },
        { status: 429 },
      );
    }

    const ipDailyHits = getFreshTimestamps(
      store.byIp,
      ip,
      IP_DAILY_WINDOW_MS,
      now,
    );
    const ipHourlyCount = ipDailyHits.filter(
      (t) => now - t < IP_HOURLY_WINDOW_MS,
    ).length;

    if (ipHourlyCount >= IP_HOURLY_MAX || ipDailyHits.length >= IP_DAILY_MAX) {
      return NextResponse.json(
        {
          ok: false,
          code: "ip_rate_limit",
          error: "Too many requests from this IP",
        },
        { status: 429 },
      );
    }

    // 3. Send Magic Link via Supabase Auth (implicit flow — works with browser hash handler)
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: "implicit",
      },
    });

    const emailRedirectTo = resolveSafeRedirect(body?.redirectTo, request);

    const { error } = await authClient.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: true,
        emailRedirectTo,
      },
    });

    if (error) {
      const ua = request.headers.get("user-agent") || "";
      const parsedUa = parseUaSimple(ua);
      const geo = extractGeoFromRequest(request);
      after(async () => {
        try {
          await recordFailureEvent({
            context: "auth_email",
            message: `Supabase email error (${cleanEmail}): ${error.message}`,
            status: 400,
            page: "/auth/email-link",
            ip,
            city: geo.city,
            country: geo.country,
            deviceType: parsedUa.deviceType,
            browser: parsedUa.browser,
            os: parsedUa.os,
            userEmail: cleanEmail,
          });
        } catch {
          // non-blocking
        }
      });
      return NextResponse.json(
        { ok: false, code: "supabase_error", error: error.message },
        { status: 400 },
      );
    }

    // Record successful send in both Email and IP sliding windows
    recordTimestamp(store.byEmail, cleanEmail, now);
    recordTimestamp(store.byIp, ip, now);

    // Also attach IP/GeoIP/UA to the user's dossier right at signup request time
    try {
      const { data: listData } = await supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const matchedUser = listData?.users?.find(
        (u) => (u.email || "").toLowerCase() === cleanEmail,
      );
      if (matchedUser?.id) {
        const ua = request.headers.get("user-agent") || "";
        const parsedUa = parseUaSimple(ua);
        const geo = extractGeoFromRequest(request);
        await recordUserTelemetryEvent({
          userId: matchedUser.id,
          ip,
          city: geo.city,
          country: geo.country,
          action: "visit",
          page: "/auth/email-link",
          deviceType: parsedUa.deviceType,
          os: parsedUa.os,
          browser: parsedUa.browser,
          userAgent: ua,
          details: "მოითხოვა ელფოსტის შესვლის ბმული",
        });
      }
    } catch {
      // non-blocking
    }

    return NextResponse.json({
      ok: true,
      remainingToday: Math.max(0, EMAIL_DAILY_MAX - (emailHits.length + 1)),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unexpected auth error";
    return NextResponse.json(
      { ok: false, code: "server_error", error: msg },
      { status: 500 },
    );
  }
}
