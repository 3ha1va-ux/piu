import "server-only";

import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isR2Enabled, readJsonFromR2, writeJsonToR2 } from "@/lib/mediaStorage";

const DATA_DIR = path.join(process.cwd(), "data");
const TELEMETRY_FILE = path.join(DATA_DIR, "telemetry.json");
const R2_TELEMETRY_KEY = "data/analytics-telemetry-v2.json";

export const MAX_RECENT_SESSIONS = 500;
export const MAX_RECENT_ERRORS = 100;
const MAX_DAILY_BUCKETS = 365;
const UNIQUE_HASH_RETENTION_DAYS = 95;
const MAX_UNIQUE_HASHES_PER_DAY = 10_000;
const MAX_ALL_TIME_HASHES = 25_000;
const CACHE_FRESH_MS = 5_000;

export type AnalyticsRange = "today" | "7d" | "30d" | "90d" | "all";

export type ActionEventName =
  | "listing_view"
  | "call_click"
  | "share_click"
  | "poster_open"
  | "route_click";

export type ActionCounts = Record<ActionEventName, number>;

function createEmptyActions(): ActionCounts {
  return {
    listing_view: 0,
    call_click: 0,
    share_click: 0,
    poster_open: 0,
    route_click: 0,
  };
}

export type VisitorSession = {
  id: string;
  visitorId: string;
  isNewVisitor?: boolean;
  ip: string;
  city?: string;
  country?: string;
  deviceType: "mobile" | "desktop" | "tablet";
  screenResolution: string;
  viewport: string;
  browser: string;
  os: string;
  language: string;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  batteryProtected: boolean;
  page: string;
  referrer: string;
  source?: string;
  utmCampaign?: string;
  connectionType?: string;
  userId?: string;
  userEmail?: string;
  createdAt: string;
};

export type FailureContext =
  | "listing_submit"
  | "photo_process"
  | "video_upload"
  | "auth_google"
  | "auth_email"
  | "auth_callback"
  | "listing_edit";

export type FailureEventEntry = {
  id: string;
  at: string;
  context: FailureContext;
  message: string;
  status?: number;
  page: string;
  ip: string;
  city?: string;
  country?: string;
  deviceType: "mobile" | "desktop" | "tablet";
  browser: string;
  os: string;
  userId?: string;
  userEmail?: string;
};

export type SearchStatEntry = {
  query: string;
  count: number;
  lastResults: number;
  lastSearchedAt: string;
};

export type DailyBucket = {
  date: string; // YYYY-MM-DD in Asia/Tbilisi (UTC+4)
  visits: number;
  uniqueCount: number;
  uniqueHashes?: string[];
  hourly: Record<string, number>; // "00".."23"
  deviceCounts: { mobile: number; desktop: number; tablet: number };
  browserCounts: Record<string, number>;
  osCounts: Record<string, number>;
  resolutionCounts: Record<string, number>;
  pageCounts: Record<string, number>;
  sourceCounts: Record<string, number>;
  campaignCounts: Record<string, number>;
  cityCounts: Record<string, number>;
  searches: Record<string, SearchStatEntry>;
  actions?: Partial<ActionCounts>;
  botHits?: number;
};

export type TelemetryData = {
  version: 2;
  totalVisits: number;
  totalUniqueVisitors: number;
  allTimeVisitorHashes: string[];
  totalSearches: number;
  totalBotHits: number;
  sessions: VisitorSession[];
  errors: FailureEventEntry[];
  daily: Record<string, DailyBucket>;
  // Legacy / all-time aggregates
  deviceCounts: { mobile: number; desktop: number; tablet: number };
  browserCounts: Record<string, number>;
  osCounts: Record<string, number>;
  resolutionCounts: Record<string, number>;
  pageCounts: Record<string, number>;
  sourceCounts: Record<string, number>;
  campaignCounts: Record<string, number>;
  cityCounts: Record<string, number>;
  searches: Record<string, SearchStatEntry>;
  actions: ActionCounts;
  updatedAt?: string;
};

let cachedStore: TelemetryData | null = null;
let cachedAt = 0;
let writeChain: Promise<void> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** Georgia time (UTC+4 — no DST). */
export function getGeorgiaDateParts(date: Date = new Date()): {
  dateKey: string;
  hourKey: string;
} {
  const shifted = new Date(date.getTime() + 4 * 60 * 60 * 1000);
  const iso = shifted.toISOString();
  return {
    dateKey: iso.slice(0, 10),
    hourKey: iso.slice(11, 13),
  };
}

function getDateKeyDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return getGeorgiaDateParts(d).dateKey;
}

function shortHash(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 10);
}

function createEmptyStore(): TelemetryData {
  return {
    version: 2,
    totalVisits: 0,
    totalUniqueVisitors: 0,
    allTimeVisitorHashes: [],
    totalSearches: 0,
    totalBotHits: 0,
    sessions: [],
    errors: [],
    daily: {},
    deviceCounts: { mobile: 0, desktop: 0, tablet: 0 },
    browserCounts: {},
    osCounts: {},
    resolutionCounts: {},
    pageCounts: {},
    sourceCounts: {},
    campaignCounts: {},
    cityCounts: {},
    searches: {},
    actions: createEmptyActions(),
  };
}

function createEmptyBucket(dateKey: string): DailyBucket {
  return {
    date: dateKey,
    visits: 0,
    uniqueCount: 0,
    uniqueHashes: [],
    hourly: {},
    deviceCounts: { mobile: 0, desktop: 0, tablet: 0 },
    browserCounts: {},
    osCounts: {},
    resolutionCounts: {},
    pageCounts: {},
    sourceCounts: {},
    campaignCounts: {},
    cityCounts: {},
    searches: {},
    actions: createEmptyActions(),
    botHits: 0,
  };
}

function incCapped(
  record: Record<string, number>,
  key: string,
  maxKeys: number,
  amount = 1,
) {
  const clean = (key || "").trim();
  if (!clean) return;
  if (
    Object.prototype.hasOwnProperty.call(record, clean) ||
    Object.keys(record).length < maxKeys
  ) {
    record[clean] = (record[clean] || 0) + amount;
  }
}

function normalizeStore(raw: unknown): TelemetryData {
  if (!raw || typeof raw !== "object") return createEmptyStore();
  const obj = raw as Record<string, unknown>;
  const base = createEmptyStore();

  const sessions = Array.isArray(obj.sessions)
    ? (obj.sessions as VisitorSession[]).slice(0, MAX_RECENT_SESSIONS)
    : [];

  const errors = Array.isArray(obj.errors)
    ? (obj.errors as FailureEventEntry[]).slice(0, MAX_RECENT_ERRORS)
    : [];

  const daily =
    obj.daily && typeof obj.daily === "object" && !Array.isArray(obj.daily)
      ? (obj.daily as Record<string, DailyBucket>)
      : {};

  const deviceRaw = (obj.deviceCounts || {}) as Record<string, number>;
  const allTimeVisitorHashes = Array.isArray(obj.allTimeVisitorHashes)
    ? (obj.allTimeVisitorHashes as string[]).slice(0, MAX_ALL_TIME_HASHES)
    : [];

  const totalVisits =
    typeof obj.totalVisits === "number" && Number.isFinite(obj.totalVisits)
      ? obj.totalVisits
      : sessions.length;

  const totalUniqueVisitors =
    typeof obj.totalUniqueVisitors === "number" &&
    Number.isFinite(obj.totalUniqueVisitors)
      ? obj.totalUniqueVisitors
      : allTimeVisitorHashes.length;

  return {
    ...base,
    totalVisits,
    totalUniqueVisitors,
    allTimeVisitorHashes,
    totalSearches:
      typeof obj.totalSearches === "number" && Number.isFinite(obj.totalSearches)
        ? obj.totalSearches
        : 0,
    totalBotHits:
      typeof obj.totalBotHits === "number" && Number.isFinite(obj.totalBotHits)
        ? obj.totalBotHits
        : 0,
    sessions,
    errors,
    daily,
    deviceCounts: {
      mobile: Number(deviceRaw.mobile) || 0,
      desktop: Number(deviceRaw.desktop) || 0,
      tablet: Number(deviceRaw.tablet) || 0,
    },
    browserCounts:
      obj.browserCounts && typeof obj.browserCounts === "object"
        ? (obj.browserCounts as Record<string, number>)
        : {},
    osCounts:
      obj.osCounts && typeof obj.osCounts === "object"
        ? (obj.osCounts as Record<string, number>)
        : {},
    resolutionCounts:
      obj.resolutionCounts && typeof obj.resolutionCounts === "object"
        ? (obj.resolutionCounts as Record<string, number>)
        : {},
    pageCounts:
      obj.pageCounts && typeof obj.pageCounts === "object"
        ? (obj.pageCounts as Record<string, number>)
        : {},
    sourceCounts:
      obj.sourceCounts && typeof obj.sourceCounts === "object"
        ? (obj.sourceCounts as Record<string, number>)
        : {},
    campaignCounts:
      obj.campaignCounts && typeof obj.campaignCounts === "object"
        ? (obj.campaignCounts as Record<string, number>)
        : {},
    cityCounts:
      obj.cityCounts && typeof obj.cityCounts === "object"
        ? (obj.cityCounts as Record<string, number>)
        : {},
    searches:
      obj.searches && typeof obj.searches === "object"
        ? (obj.searches as Record<string, SearchStatEntry>)
        : {},
    actions: {
      ...createEmptyActions(),
      ...(obj.actions && typeof obj.actions === "object"
        ? (obj.actions as Partial<ActionCounts>)
        : {}),
    },
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
  };
}

function ensureDataDir() {
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // ignore read-only FS on Vercel
  }
}

function readLocalTelemetry(): TelemetryData | null {
  try {
    if (!existsSync(TELEMETRY_FILE)) return null;
    const raw = readFileSync(TELEMETRY_FILE, "utf8");
    return normalizeStore(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalTelemetry(data: TelemetryData) {
  try {
    ensureDataDir();
    writeFileSync(TELEMETRY_FILE, JSON.stringify(data), "utf8");
  } catch {
    // ignore read-only FS on Vercel
  }
}

async function loadTelemetryStore(forceFresh = false): Promise<TelemetryData> {
  if (!forceFresh && cachedStore && Date.now() - cachedAt < CACHE_FRESH_MS) {
    return cachedStore;
  }

  if (isR2Enabled()) {
    try {
      const remote = await readJsonFromR2<unknown>(R2_TELEMETRY_KEY);
      if (remote) {
        const normalized = normalizeStore(remote);
        cachedStore = normalized;
        cachedAt = Date.now();
        return normalized;
      }
    } catch {
      // fall through to local/memory
    }
  }

  const local = readLocalTelemetry();
  if (local) {
    cachedStore = local;
    cachedAt = Date.now();
    return local;
  }

  if (!cachedStore) {
    cachedStore = createEmptyStore();
    cachedAt = Date.now();
  }
  return cachedStore;
}

async function persistTelemetryStore(data: TelemetryData): Promise<void> {
  data.updatedAt = new Date().toISOString();
  cachedStore = data;
  cachedAt = Date.now();

  writeLocalTelemetry(data);

  if (isR2Enabled()) {
    try {
      await writeJsonToR2(R2_TELEMETRY_KEY, data);
    } catch (err) {
      console.warn("R2 telemetry write failed:", err);
    }
  }
}

function pruneOldDailyBuckets(store: TelemetryData) {
  const keys = Object.keys(store.daily).sort();
  if (keys.length > MAX_DAILY_BUCKETS) {
    const toDelete = keys.slice(0, keys.length - MAX_DAILY_BUCKETS);
    for (const k of toDelete) {
      delete store.daily[k];
    }
  }

  // Strip raw uniqueHashes on buckets older than 95 days to keep JSON small
  const cutoff = getDateKeyDaysAgo(UNIQUE_HASH_RETENTION_DAYS);
  for (const [k, bucket] of Object.entries(store.daily)) {
    if (k < cutoff && bucket.uniqueHashes) {
      delete bucket.uniqueHashes;
    }
  }
}

export function normalizeTrafficSource(
  referrer?: string,
  utmSource?: string,
): string {
  const utm = (utmSource || "").trim().toLowerCase();
  if (utm) {
    if (utm.includes("fb") || utm.includes("facebook")) return "Facebook";
    if (utm.includes("ig") || utm.includes("insta")) return "Instagram";
    if (utm.includes("tiktok") || utm.includes("tt")) return "TikTok";
    if (utm.includes("google")) return "Google";
    if (utm.includes("telegram") || utm.includes("tg")) return "Telegram";
    if (utm.includes("youtube") || utm.includes("yt")) return "YouTube";
    return utmSource!.trim().slice(0, 40);
  }

  const ref = (referrer || "").trim();
  if (!ref || ref.toLowerCase() === "direct") return "პირდაპირი (Direct)";
  try {
    const host = new URL(ref).hostname.toLowerCase().replace(/^www\./, "");
    if (host.includes("piu.ge") || host === "localhost" || host === "127.0.0.1") {
      return "პირდაპირი (Direct)";
    }
    if (host.includes("facebook.com") || host.includes("fb.com") || host.includes("fb.me")) {
      return "Facebook";
    }
    if (host.includes("instagram.com") || host.includes("instagr.am")) {
      return "Instagram";
    }
    if (host.includes("tiktok.com")) return "TikTok";
    if (host.includes("google.")) return "Google";
    if (host.includes("t.me") || host.includes("telegram.")) return "Telegram";
    if (host.includes("youtube.com") || host.includes("youtu.be")) return "YouTube";
    if (host.includes("bing.com")) return "Bing";
    if (host.includes("yandex.")) return "Yandex";
    return host.slice(0, 40);
  } catch {
    return "პირდაპირი (Direct)";
  }
}

export async function recordVisitorSession(
  session: Omit<VisitorSession, "id" | "createdAt" | "isNewVisitor">,
  options?: { isStepProgress?: boolean },
): Promise<VisitorSession> {
  return withLock(async () => {
    const store = await loadTelemetryStore();
    const now = new Date();
    const nowIso = now.toISOString();
    const { dateKey, hourKey } = getGeorgiaDateParts(now);
    const isStepProgress = Boolean(options?.isStepProgress);

    const visitorSeed = session.visitorId?.trim() || session.ip || "anon";
    const vHash = shortHash(visitorSeed);

    // Check all-time unique visitor
    const isAllTimeNew = !store.allTimeVisitorHashes.includes(vHash);
    if (isAllTimeNew && !isStepProgress) {
      store.totalUniqueVisitors += 1;
      store.allTimeVisitorHashes.push(vHash);
      if (store.allTimeVisitorHashes.length > MAX_ALL_TIME_HASHES) {
        store.allTimeVisitorHashes = store.allTimeVisitorHashes.slice(
          store.allTimeVisitorHashes.length - MAX_ALL_TIME_HASHES,
        );
      }
    }

    const newSession: VisitorSession = {
      ...session,
      id: `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      visitorId: vHash,
      isNewVisitor: !isStepProgress && isAllTimeNew,
      createdAt: nowIso,
    };

    // 1. Update rolling last 500 sessions (includes step progress so admin sees exact drop-off step)
    store.sessions.unshift(newSession);
    if (store.sessions.length > MAX_RECENT_SESSIONS) {
      store.sessions = store.sessions.slice(0, MAX_RECENT_SESSIONS);
    }

    // 2. Update daily rollup bucket
    if (!store.daily[dateKey]) {
      store.daily[dateKey] = createEmptyBucket(dateKey);
    }
    const bucket = store.daily[dateKey];

    // Always track pageCounts so `/gancxadeba?etapi=1-tipi` -> `4-kontaqti` forms a clean drop-off funnel
    incCapped(bucket.pageCounts, session.page || "/", 150);
    incCapped(store.pageCounts, session.page || "/", 250);

    if (!isStepProgress) {
      bucket.visits += 1;
      bucket.hourly[hourKey] = (bucket.hourly[hourKey] || 0) + 1;

      if (!bucket.uniqueHashes) bucket.uniqueHashes = [];
      if (!bucket.uniqueHashes.includes(vHash)) {
        bucket.uniqueCount += 1;
        if (bucket.uniqueHashes.length < MAX_UNIQUE_HASHES_PER_DAY) {
          bucket.uniqueHashes.push(vHash);
        }
      }

      const sourceLabel = session.source || "პირდაპირი (Direct)";
      const cityLabel = session.city
        ? session.country
          ? `${session.city}, ${session.country}`
          : session.city
        : session.country || "";

      // Increment daily aggregates
      if (session.deviceType === "mobile") bucket.deviceCounts.mobile += 1;
      else if (session.deviceType === "tablet") bucket.deviceCounts.tablet += 1;
      else bucket.deviceCounts.desktop += 1;

      incCapped(bucket.browserCounts, session.browser || "სხვა", 30);
      incCapped(bucket.osCounts, session.os || "სხვა", 30);
      incCapped(bucket.resolutionCounts, session.screenResolution || "უცნობი", 80);
      incCapped(bucket.sourceCounts, sourceLabel, 60);
      if (session.utmCampaign) {
        incCapped(bucket.campaignCounts, session.utmCampaign, 60);
      }
      if (cityLabel) {
        incCapped(bucket.cityCounts, cityLabel, 80);
      }

      // 3. Increment all-time aggregates
      store.totalVisits += 1;
      if (session.deviceType === "mobile") store.deviceCounts.mobile += 1;
      else if (session.deviceType === "tablet") store.deviceCounts.tablet += 1;
      else store.deviceCounts.desktop += 1;

      incCapped(store.browserCounts, session.browser || "სხვა", 40);
      incCapped(store.osCounts, session.os || "სხვა", 40);
      incCapped(store.resolutionCounts, session.screenResolution || "უცნობი", 120);
      incCapped(store.sourceCounts, sourceLabel, 100);
      if (session.utmCampaign) {
        incCapped(store.campaignCounts, session.utmCampaign, 100);
      }
      if (cityLabel) {
        incCapped(store.cityCounts, cityLabel, 120);
      }

      // Track listing detail views automatically in funnel
      if (session.page.startsWith("/gancxadeba/") && session.page.length > 12) {
        if (!bucket.actions) bucket.actions = createEmptyActions();
        bucket.actions.listing_view = (bucket.actions.listing_view || 0) + 1;
        store.actions.listing_view = (store.actions.listing_view || 0) + 1;
      }
    }

    pruneOldDailyBuckets(store);
    await persistTelemetryStore(store);
    return newSession;
  });
}

export async function recordBotHit(): Promise<void> {
  await withLock(async () => {
    const store = await loadTelemetryStore();
    const { dateKey } = getGeorgiaDateParts(new Date());
    store.totalBotHits += 1;
    if (!store.daily[dateKey]) {
      store.daily[dateKey] = createEmptyBucket(dateKey);
    }
    store.daily[dateKey].botHits = (store.daily[dateKey].botHits || 0) + 1;
    await persistTelemetryStore(store);
  });
}

export async function recordActionEvent(event: ActionEventName): Promise<void> {
  await withLock(async () => {
    const store = await loadTelemetryStore();
    const { dateKey } = getGeorgiaDateParts(new Date());
    if (!store.daily[dateKey]) {
      store.daily[dateKey] = createEmptyBucket(dateKey);
    }
    const bucket = store.daily[dateKey];
    if (!bucket.actions) bucket.actions = createEmptyActions();
    bucket.actions[event] = (bucket.actions[event] || 0) + 1;
    store.actions[event] = (store.actions[event] || 0) + 1;
    await persistTelemetryStore(store);
  });
}

export async function recordSearchQuery(params: {
  query: string;
  totalResults: number;
}): Promise<void> {
  const clean = params.query.trim().toLowerCase().slice(0, 80);
  if (clean.length < 2) return;

  await withLock(async () => {
    const store = await loadTelemetryStore();
    const now = new Date();
    const nowIso = now.toISOString();
    const { dateKey } = getGeorgiaDateParts(now);

    store.totalSearches += 1;

    if (!store.daily[dateKey]) {
      store.daily[dateKey] = createEmptyBucket(dateKey);
    }
    const bucket = store.daily[dateKey];

    const bumpSearch = (
      map: Record<string, SearchStatEntry>,
      maxKeys: number,
    ) => {
      if (Object.prototype.hasOwnProperty.call(map, clean)) {
        map[clean].count += 1;
        map[clean].lastResults = params.totalResults;
        map[clean].lastSearchedAt = nowIso;
      } else if (Object.keys(map).length < maxKeys) {
        map[clean] = {
          query: clean,
          count: 1,
          lastResults: params.totalResults,
          lastSearchedAt: nowIso,
        };
      }
    };

    bumpSearch(bucket.searches, 120);
    bumpSearch(store.searches, 250);

    await persistTelemetryStore(store);
  });
}

export async function recordFailureEvent(params: {
  context: FailureContext;
  message: string;
  status?: number;
  page?: string;
  ip: string;
  city?: string;
  country?: string;
  deviceType?: "mobile" | "desktop" | "tablet";
  browser?: string;
  os?: string;
  userId?: string;
  userEmail?: string;
}): Promise<void> {
  const cleanMessage = (params.message || "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, 180);
  if (!cleanMessage) return;

  await withLock(async () => {
    const store = await loadTelemetryStore();
    const entry: FailureEventEntry = {
      id: `err-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      context: params.context,
      message: cleanMessage,
      status:
        typeof params.status === "number" && Number.isFinite(params.status)
          ? Math.trunc(params.status)
          : undefined,
      page: (params.page || "/").trim().slice(0, 120) || "/",
      ip: (params.ip || "unknown").trim().slice(0, 64),
      city: params.city,
      country: params.country,
      deviceType: params.deviceType || "desktop",
      browser: (params.browser || "სხვა").slice(0, 40),
      os: (params.os || "სხვა").slice(0, 40),
      userId: params.userId,
      userEmail: params.userEmail,
    };

    store.errors.unshift(entry);
    if (store.errors.length > MAX_RECENT_ERRORS) {
      store.errors.length = MAX_RECENT_ERRORS;
    }

    await persistTelemetryStore(store);
  });
}

function aggregateBuckets(buckets: DailyBucket[]): {
  visits: number;
  uniqueVisitors: number;
  deviceCounts: { mobile: number; desktop: number; tablet: number };
  browserCounts: Record<string, number>;
  osCounts: Record<string, number>;
  resolutionCounts: Record<string, number>;
  pageCounts: Record<string, number>;
  sourceCounts: Record<string, number>;
  campaignCounts: Record<string, number>;
  cityCounts: Record<string, number>;
  searches: Record<string, SearchStatEntry>;
  searchesCount: number;
  actions: ActionCounts;
  botHits: number;
} {
  let visits = 0;
  let fallbackUniqueSum = 0;
  const dedupHashes = new Set<string>();
  const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 };
  const browserCounts: Record<string, number> = {};
  const osCounts: Record<string, number> = {};
  const resolutionCounts: Record<string, number> = {};
  const pageCounts: Record<string, number> = {};
  const sourceCounts: Record<string, number> = {};
  const campaignCounts: Record<string, number> = {};
  const cityCounts: Record<string, number> = {};
  const searches: Record<string, SearchStatEntry> = {};
  const actions = createEmptyActions();
  let searchesCount = 0;
  let botHits = 0;

  const mergeCounts = (
    target: Record<string, number>,
    src?: Record<string, number>,
  ) => {
    if (!src) return;
    for (const [k, v] of Object.entries(src)) {
      target[k] = (target[k] || 0) + (Number(v) || 0);
    }
  };

  for (const b of buckets) {
    visits += b.visits || 0;
    if (Array.isArray(b.uniqueHashes) && b.uniqueHashes.length > 0) {
      for (const h of b.uniqueHashes) dedupHashes.add(h);
    } else {
      fallbackUniqueSum += b.uniqueCount || 0;
    }

    deviceCounts.mobile += b.deviceCounts?.mobile || 0;
    deviceCounts.desktop += b.deviceCounts?.desktop || 0;
    deviceCounts.tablet += b.deviceCounts?.tablet || 0;

    mergeCounts(browserCounts, b.browserCounts);
    mergeCounts(osCounts, b.osCounts);
    mergeCounts(resolutionCounts, b.resolutionCounts);
    mergeCounts(pageCounts, b.pageCounts);
    mergeCounts(sourceCounts, b.sourceCounts);
    mergeCounts(campaignCounts, b.campaignCounts);
    mergeCounts(cityCounts, b.cityCounts);

    botHits += b.botHits || 0;
    if (b.actions) {
      actions.listing_view += b.actions.listing_view || 0;
      actions.call_click += b.actions.call_click || 0;
      actions.share_click += b.actions.share_click || 0;
      actions.poster_open += b.actions.poster_open || 0;
      actions.route_click += b.actions.route_click || 0;
    }

    if (b.searches) {
      for (const [q, entry] of Object.entries(b.searches)) {
        searchesCount += entry.count || 0;
        if (!searches[q]) {
          searches[q] = { ...entry };
        } else {
          searches[q].count += entry.count || 0;
          if (entry.lastSearchedAt > searches[q].lastSearchedAt) {
            searches[q].lastResults = entry.lastResults;
            searches[q].lastSearchedAt = entry.lastSearchedAt;
          }
        }
      }
    }
  }

  return {
    visits,
    uniqueVisitors: dedupHashes.size + fallbackUniqueSum,
    deviceCounts,
    browserCounts,
    osCounts,
    resolutionCounts,
    pageCounts,
    sourceCounts,
    campaignCounts,
    cityCounts,
    searches,
    searchesCount,
    actions,
    botHits,
  };
}

function getQuickStats(
  store: TelemetryData,
  days: number | null,
): { visits: number; unique: number } {
  if (days === null) {
    return {
      visits: store.totalVisits,
      unique: store.totalUniqueVisitors,
    };
  }
  const startKey = getDateKeyDaysAgo(days - 1);
  const matched = Object.values(store.daily).filter((b) => b.date >= startKey);
  const agg = aggregateBuckets(matched);
  return { visits: agg.visits, unique: agg.uniqueVisitors };
}

function topEntries(
  map: Record<string, number>,
  limit: number,
): Array<{ key: string; count: number }> {
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, count]) => ({ key, count }));
}

export async function getTelemetrySummary(range: AnalyticsRange = "7d") {
  const store = await loadTelemetryStore(true);
  const todayKey = getGeorgiaDateParts().dateKey;

  const daysForRange =
    range === "today"
      ? 1
      : range === "7d"
      ? 7
      : range === "30d"
      ? 30
      : range === "90d"
      ? 90
      : null;

  let visits = store.totalVisits;
  let uniqueVisitors = store.totalUniqueVisitors;
  let deviceCounts = store.deviceCounts;
  let browserCounts = store.browserCounts;
  let osCounts = store.osCounts;
  let resolutionCounts = store.resolutionCounts;
  let pageCounts = store.pageCounts;
  let sourceCounts = store.sourceCounts;
  let campaignCounts = store.campaignCounts;
  let cityCounts = store.cityCounts;
  let searchesMap = store.searches;
  let searchesCount = store.totalSearches;
  let actions = store.actions;
  let botHits = store.totalBotHits;

  if (daysForRange !== null) {
    const startKey = getDateKeyDaysAgo(daysForRange - 1);
    const matchedBuckets = Object.values(store.daily).filter(
      (b) => b.date >= startKey,
    );
    const agg = aggregateBuckets(matchedBuckets);
    visits = agg.visits;
    uniqueVisitors = agg.uniqueVisitors;
    deviceCounts = agg.deviceCounts;
    browserCounts = agg.browserCounts;
    osCounts = agg.osCounts;
    resolutionCounts = agg.resolutionCounts;
    pageCounts = agg.pageCounts;
    sourceCounts = agg.sourceCounts;
    campaignCounts = agg.campaignCounts;
    cityCounts = agg.cityCounts;
    searchesMap = agg.searches;
    searchesCount = agg.searchesCount;
    actions = agg.actions;
    botHits = agg.botHits;
  }

  // Timeline (hourly for "today", daily for 7d/30d/90d/all)
  const timeline: Array<{ label: string; visits: number; unique: number }> = [];
  if (range === "today") {
    const todayBucket = store.daily[todayKey];
    for (let h = 0; h < 24; h++) {
      const hh = String(h).padStart(2, "0");
      timeline.push({
        label: `${hh}:00`,
        visits: todayBucket?.hourly?.[hh] || 0,
        unique: 0,
      });
    }
  } else {
    const spanDays =
      range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : 30;
    for (let d = spanDays - 1; d >= 0; d--) {
      const key = getDateKeyDaysAgo(d);
      const b = store.daily[key];
      timeline.push({
        label: key.slice(5), // MM-DD
        visits: b?.visits || 0,
        unique: b?.uniqueCount || 0,
      });
    }
  }

  // Active online visitors in last 5 minutes (unique by visitorId)
  const fiveMinAgo = Date.now() - 5 * 60 * 1000;
  const onlineSet = new Set<string>();
  let reportedCount = 0;
  let protectedCount = 0;
  let batterySum = 0;
  let chargingCount = 0;

  for (const s of store.sessions) {
    const ts = new Date(s.createdAt).getTime();
    if (Number.isFinite(ts) && ts >= fiveMinAgo) {
      onlineSet.add(s.visitorId || s.ip);
    }
    if (s.batteryLevel !== null && typeof s.batteryLevel === "number") {
      reportedCount += 1;
      batterySum += s.batteryLevel;
      if (s.batteryCharging) chargingCount += 1;
    } else {
      protectedCount += 1;
    }
  }

  const avgLevel = reportedCount > 0 ? Math.round(batterySum / reportedCount) : 0;

  const topSearches = Object.values(searchesMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  return {
    range,
    storageMode: isR2Enabled() ? ("r2" as const) : ("local" as const),
    updatedAt: store.updatedAt || null,
    totalVisits: visits,
    uniqueVisitors,
    activeNow5m: onlineSet.size,
    searchesCount,
    actions,
    botHits,
    quickPeriods: {
      today: getQuickStats(store, 1),
      d7: getQuickStats(store, 7),
      d30: getQuickStats(store, 30),
      d90: getQuickStats(store, 90),
      all: getQuickStats(store, null),
    },
    timeline,
    deviceCounts,
    topResolutions: topEntries(resolutionCounts, 8).map(({ key, count }) => ({
      resolution: key,
      count,
    })),
    topBrowsers: topEntries(browserCounts, 6).map(({ key, count }) => ({
      browser: key,
      count,
    })),
    topOs: topEntries(osCounts, 6).map(({ key, count }) => ({
      os: key,
      count,
    })),
    topPages: topEntries(pageCounts, 10).map(({ key, count }) => ({
      page: key,
      count,
    })),
    topSources: topEntries(sourceCounts, 10).map(({ key, count }) => ({
      source: key,
      count,
    })),
    topCampaigns: topEntries(campaignCounts, 8).map(({ key, count }) => ({
      campaign: key,
      count,
    })),
    topCities: topEntries(cityCounts, 10).map(({ key, count }) => ({
      city: key,
      count,
    })),
    topSearches,
    batteryStats: {
      reportedCount,
      protectedCount,
      avgLevel,
      chargingCount,
    },
    recentSessions: store.sessions.slice(0, MAX_RECENT_SESSIONS),
    recentErrors: store.errors.slice(0, MAX_RECENT_ERRORS),
  };
}
