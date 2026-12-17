import "server-only";

import { supabaseAdmin } from "@/lib/supabase";

export type UserIpRecord = {
  ip: string;
  city?: string;
  country?: string;
  firstSeen: string;
  lastSeen: string;
  hits: number;
};

export type UserDeviceRecord = {
  key: string;
  deviceType: "mobile" | "desktop" | "tablet";
  os: string;
  browser: string;
  screenResolution?: string;
  viewport?: string;
  language?: string;
  connectionType?: string;
  batteryLevel?: number | null;
  batteryCharging?: boolean | null;
  userAgent?: string;
  lastSeen: string;
};

export type UserActivityEvent = {
  at: string;
  action: "visit" | "create_listing" | "edit_listing" | "error";
  ip: string;
  city?: string;
  country?: string;
  page?: string;
  deviceType?: "mobile" | "desktop" | "tablet";
  os?: string;
  browser?: string;
  details?: string;
};

export type UserTelemetryProfile = {
  ips: UserIpRecord[];
  devices: UserDeviceRecord[];
  events: UserActivityEvent[];
  lastUpdatedAt?: string;
};

const MAX_IPS = 15;
const MAX_DEVICES = 10;
const MAX_EVENTS = 25;

export function parseUaSimple(ua: string): {
  browser: string;
  os: string;
  deviceType: "mobile" | "desktop" | "tablet";
} {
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

  const deviceType: "mobile" | "desktop" | "tablet" =
    /ipad|android(?!.*mobile)/i.test(ua)
      ? "tablet"
      : /mobile|iphone|ipod|android/i.test(ua)
      ? "mobile"
      : "desktop";

  return { browser, os, deviceType };
}

export function extractGeoFromRequest(request: Request): {
  city?: string;
  country?: string;
} {
  const rawCity =
    request.headers.get("x-vercel-ip-city") ||
    request.headers.get("cf-ipcity") ||
    "";
  const country =
    request.headers.get("x-vercel-ip-country") ||
    request.headers.get("cf-ipcountry") ||
    "";
  let city = rawCity.trim();
  if (city) {
    try {
      city = decodeURIComponent(city);
    } catch {
      // keep raw
    }
  }
  return {
    city: city || undefined,
    country: country.trim() || undefined,
  };
}

export function normalizeUserTelemetry(raw: unknown): UserTelemetryProfile {
  if (!raw || typeof raw !== "object") {
    return { ips: [], devices: [], events: [] };
  }
  const obj = raw as Record<string, unknown>;
  return {
    ips: Array.isArray(obj.ips) ? (obj.ips as UserIpRecord[]).slice(0, MAX_IPS) : [],
    devices: Array.isArray(obj.devices)
      ? (obj.devices as UserDeviceRecord[]).slice(0, MAX_DEVICES)
      : [],
    events: Array.isArray(obj.events)
      ? (obj.events as UserActivityEvent[]).slice(0, MAX_EVENTS)
      : [],
    lastUpdatedAt:
      typeof obj.lastUpdatedAt === "string" ? obj.lastUpdatedAt : undefined,
  };
}

/**
 * Persist IP, GeoIP, device/hardware fingerprint, and activity event into the
 * user's private server-only Supabase Auth app_metadata. Zero extra tables, $0 cost.
 */
export async function recordUserTelemetryEvent(params: {
  userId: string;
  ip: string;
  city?: string;
  country?: string;
  action: "visit" | "create_listing" | "edit_listing" | "error";
  page?: string;
  deviceType?: "mobile" | "desktop" | "tablet";
  os?: string;
  browser?: string;
  screenResolution?: string;
  viewport?: string;
  language?: string;
  connectionType?: string;
  batteryLevel?: number | null;
  batteryCharging?: boolean | null;
  userAgent?: string;
  details?: string;
}): Promise<void> {
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(
      params.userId,
    );
    if (error || !data?.user) return;

    const existingMeta = (data.user.app_metadata || {}) as Record<string, unknown>;
    const current = normalizeUserTelemetry(existingMeta.piu_telemetry);
    const nowIso = new Date().toISOString();

    // 1. Update IP history
    const cleanIp = params.ip.trim() || "unknown";
    const ips = [...current.ips];
    const ipIdx = ips.findIndex((x) => x.ip === cleanIp);
    if (ipIdx >= 0) {
      const prev = ips[ipIdx]!;
      ips.splice(ipIdx, 1);
      ips.unshift({
        ...prev,
        city: params.city || prev.city,
        country: params.country || prev.country,
        lastSeen: nowIso,
        hits: (prev.hits || 1) + 1,
      });
    } else {
      ips.unshift({
        ip: cleanIp,
        city: params.city,
        country: params.country,
        firstSeen: nowIso,
        lastSeen: nowIso,
        hits: 1,
      });
    }

    // 2. Update Device fingerprint history
    const os = params.os || "სხვა";
    const browser = params.browser || "სხვა";
    const deviceType = params.deviceType || "desktop";
    const devKey = `${deviceType}|${os}|${browser}|${params.screenResolution || ""}`;
    const devices = [...current.devices];
    const devIdx = devices.findIndex((d) => d.key === devKey);
    const updatedDevice: UserDeviceRecord = {
      key: devKey,
      deviceType,
      os,
      browser,
      screenResolution:
        params.screenResolution || devices[devIdx]?.screenResolution,
      viewport: params.viewport || devices[devIdx]?.viewport,
      language: params.language || devices[devIdx]?.language,
      connectionType: params.connectionType || devices[devIdx]?.connectionType,
      batteryLevel:
        params.batteryLevel !== undefined
          ? params.batteryLevel
          : devices[devIdx]?.batteryLevel ?? null,
      batteryCharging:
        params.batteryCharging !== undefined
          ? params.batteryCharging
          : devices[devIdx]?.batteryCharging ?? null,
      userAgent: params.userAgent
        ? params.userAgent.slice(0, 220)
        : devices[devIdx]?.userAgent,
      lastSeen: nowIso,
    };
    if (devIdx >= 0) devices.splice(devIdx, 1);
    devices.unshift(updatedDevice);

    // 3. Append rolling activity event
    const events: UserActivityEvent[] = [
      {
        at: nowIso,
        action: params.action,
        ip: cleanIp,
        city: params.city,
        country: params.country,
        page: params.page,
        deviceType,
        os,
        browser,
        details: params.details,
      },
      ...current.events,
    ].slice(0, MAX_EVENTS);

    const nextTelemetry: UserTelemetryProfile = {
      ips: ips.slice(0, MAX_IPS),
      devices: devices.slice(0, MAX_DEVICES),
      events,
      lastUpdatedAt: nowIso,
    };

    await supabaseAdmin.auth.admin.updateUserById(params.userId, {
      app_metadata: {
        ...existingMeta,
        piu_telemetry: nextTelemetry,
      },
    });
  } catch (err) {
    console.warn("recordUserTelemetryEvent non-blocking warning:", err);
  }
}
