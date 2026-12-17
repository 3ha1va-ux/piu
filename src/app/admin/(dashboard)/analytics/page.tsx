"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type AnalyticsRange = "today" | "7d" | "30d" | "90d" | "all";

interface AnalyticsData {
  summary: {
    totalListings: number;
    userListingsCount: number;
    demoListingsCount: number;
    withPhotos: number;
    withReward: number;
    withChip: number;
    withCollar: number;
  };
  byTone: { lost: number; found: number; gift: number };
  byAnimal: { ძაღლი: number; კატა: number; სხვა: number };
  bySex: { მამალი: number; მდედრი: number; უცნობი: number };
  topPlaces: Array<{ name: string; count: number }>;
  timeline: Array<{ date: string; count: number }>;
}

interface TelemetrySession {
  id: string;
  visitorId?: string;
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
  userId?: string;
  userEmail?: string;
  createdAt: string;
}

interface SearchStatEntry {
  query: string;
  count: number;
  lastResults: number;
  lastSearchedAt: string;
}

interface FailureEventRow {
  id: string;
  at: string;
  context:
    | "listing_submit"
    | "photo_process"
    | "video_upload"
    | "auth_google"
    | "auth_email"
    | "auth_callback"
    | "listing_edit";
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
}

interface QuickPeriod {
  visits: number;
  unique: number;
}

interface TelemetrySummary {
  range: AnalyticsRange;
  storageMode: "r2" | "local";
  updatedAt: string | null;
  totalVisits: number;
  uniqueVisitors: number;
  activeNow5m: number;
  searchesCount: number;
  botHits?: number;
  actions?: {
    listing_view: number;
    call_click: number;
    share_click: number;
    poster_open: number;
    route_click: number;
  };
  quickPeriods: {
    today: QuickPeriod;
    d7: QuickPeriod;
    d30: QuickPeriod;
    d90: QuickPeriod;
    all: QuickPeriod;
  };
  timeline: Array<{ label: string; visits: number; unique: number }>;
  deviceCounts: { mobile: number; desktop: number; tablet: number };
  topResolutions: Array<{ resolution: string; count: number }>;
  topBrowsers: Array<{ browser: string; count: number }>;
  topOs: Array<{ os: string; count: number }>;
  topPages: Array<{ page: string; count: number }>;
  topSources: Array<{ source: string; count: number }>;
  topCampaigns: Array<{ campaign: string; count: number }>;
  topCities: Array<{ city: string; count: number }>;
  topSearches: SearchStatEntry[];
  batteryStats: {
    reportedCount: number;
    protectedCount: number;
    avgLevel: number;
    chargingCount: number;
  };
  conversions?: {
    newUsers: number;
    totalUsers: number;
    newListings: number;
    totalUserListings: number;
  };
  recentSessions: TelemetrySession[];
  recentErrors?: FailureEventRow[];
}

function errorContextMeta(context: FailureEventRow["context"]): {
  label: string;
  cls: string;
} {
  switch (context) {
    case "listing_submit":
      return { label: "განცხადება", cls: "bg-red-100 text-red-800" };
    case "photo_process":
      return { label: "ფოტო", cls: "bg-amber-100 text-amber-900" };
    case "video_upload":
      return { label: "ვიდეო", cls: "bg-purple-100 text-purple-900" };
    case "auth_email":
      return { label: "ელფოსტა", cls: "bg-rose-100 text-rose-800" };
    case "auth_google":
      return { label: "Google", cls: "bg-blue-100 text-blue-800" };
    case "auth_callback":
      return { label: "ავტორიზაცია", cls: "bg-orange-100 text-orange-900" };
    case "listing_edit":
      return { label: "რედაქტირება", cls: "bg-amber-100 text-amber-900" };
  }
}

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "today", label: "დღეს" },
  { value: "7d", label: "7 დღე" },
  { value: "30d", label: "30 დღე" },
  { value: "90d", label: "90 დღე" },
  { value: "all", label: "სულ" },
];

function formatSessionTime(dateString: string): { relative: string; exact: string } {
  try {
    const d = new Date(dateString);
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    let relative = "";
    if (diff < 10) relative = "ახლახანს";
    else if (diff < 60) relative = `${diff} წმ წინ`;
    else if (diff < 3600) relative = `${Math.floor(diff / 60)} წთ წინ`;
    else if (diff < 86400) relative = `${Math.floor(diff / 3600)} სთ წინ`;
    else relative = `${Math.floor(diff / 86400)} დღის წინ`;

    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return { relative, exact: `${dd}.${mm} ${hh}:${min}` };
  } catch {
    return { relative: dateString, exact: "" };
  }
}

export default function AdminAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<"telemetry" | "listings">("telemetry");
  const [range, setRange] = useState<AnalyticsRange>("7d");
  const [reloadKey, setReloadKey] = useState(0);

  const [data, setData] = useState<AnalyticsData | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetrySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Visitor journal filters & pagination
  const [sessionSearch, setSessionSearch] = useState("");
  const [deviceFilter, setDeviceFilter] = useState<"all" | "mobile" | "desktop" | "tablet">("all");
  const [sessionPage, setSessionPage] = useState(1);
  const SESSIONS_PER_PAGE = 50;

  useEffect(() => {
    let ignore = false;
    Promise.all([
      fetch("/api/admin/analytics"),
      fetch(`/api/admin/telemetry?range=${encodeURIComponent(range)}`),
    ])
      .then(async ([listingsRes, telemetryRes]) => {
        if (!listingsRes.ok) {
          throw new Error("განცხადებების სტატისტიკა ვერ ჩაიტვირთა");
        }
        const listingsJson = (await listingsRes.json()) as AnalyticsData;
        const telemetryJson = telemetryRes.ok
          ? ((await telemetryRes.json()) as { summary?: TelemetrySummary })
          : null;

        if (!ignore) {
          setData(listingsJson);
          setTelemetry(telemetryJson?.summary || null);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "შეცდომა");
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [range, reloadKey]);

  const handleRangeChange = (next: AnalyticsRange) => {
    if (next === range) return;
    setLoading(true);
    setRange(next);
  };

  const handleRefresh = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const filteredSessions = useMemo(() => {
    const list = telemetry?.recentSessions || [];
    const q = sessionSearch.trim().toLowerCase();
    return list.filter((s) => {
      if (deviceFilter !== "all" && s.deviceType !== deviceFilter) return false;
      if (!q) return true;
      return (
        s.ip.toLowerCase().includes(q) ||
        (s.city || "").toLowerCase().includes(q) ||
        (s.source || "").toLowerCase().includes(q) ||
        (s.utmCampaign || "").toLowerCase().includes(q) ||
        (s.userEmail || "").toLowerCase().includes(q) ||
        s.page.toLowerCase().includes(q) ||
        s.browser.toLowerCase().includes(q) ||
        s.os.toLowerCase().includes(q)
      );
    });
  }, [telemetry?.recentSessions, sessionSearch, deviceFilter]);

  const handleExportCsv = () => {
    if (!filteredSessions.length) return;
    const esc = (v: unknown) =>
      `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Time",
      "IP",
      "City",
      "Country",
      "Type",
      "Source",
      "Campaign",
      "Device",
      "Screen",
      "Browser",
      "OS",
      "Page",
      "UserEmail",
    ];
    const rows = filteredSessions.map((s) =>
      [
        s.createdAt,
        s.ip,
        s.city || "",
        s.country || "",
        s.isNewVisitor ? "New" : "Returning",
        s.source || "Direct",
        s.utmCampaign || "",
        s.deviceType,
        s.screenResolution,
        s.browser,
        s.os,
        s.page,
        s.userEmail || "",
      ]
        .map(esc)
        .join(","),
    );
    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `piu-visitors-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalSessionPages = Math.max(
    1,
    Math.ceil(filteredSessions.length / SESSIONS_PER_PAGE),
  );
  const safeSessionPage = Math.min(sessionPage, totalSessionPages);
  const pagedSessions = filteredSessions.slice(
    (safeSessionPage - 1) * SESSIONS_PER_PAGE,
    safeSessionPage * SESSIONS_PER_PAGE,
  );

  const totalListings = data?.summary.totalListings || 1;
  const totalVisits = telemetry?.totalVisits || 0;
  const uniqueVisitors = telemetry?.uniqueVisitors || 0;
  const totalDevices =
    (telemetry?.deviceCounts.mobile || 0) +
      (telemetry?.deviceCounts.desktop || 0) +
      (telemetry?.deviceCounts.tablet || 0) || 1;
  const mobilePct = Math.round(
    ((telemetry?.deviceCounts.mobile || 0) / totalDevices) * 100,
  );
  const desktopPct = Math.round(
    ((telemetry?.deviceCounts.desktop || 0) / totalDevices) * 100,
  );

  const chartMax = Math.max(
    1,
    ...(telemetry?.timeline || []).map((t) => t.visits),
  );

  const rangeLabel =
    RANGE_OPTIONS.find((o) => o.value === range)?.label || "7 დღე";

  const quickCards: Array<{
    key: AnalyticsRange;
    label: string;
    stat?: QuickPeriod;
  }> = [
    { key: "today", label: "დღეს", stat: telemetry?.quickPeriods?.today },
    { key: "7d", label: "ბოლო 7 დღე", stat: telemetry?.quickPeriods?.d7 },
    { key: "30d", label: "ბოლო 30 დღე", stat: telemetry?.quickPeriods?.d30 },
    { key: "90d", label: "ბოლო 90 დღე", stat: telemetry?.quickPeriods?.d90 },
    { key: "all", label: "სულ ჯამში", stat: telemetry?.quickPeriods?.all },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] font-display">
              ანალიტიკა და ვიზიტორები
            </h1>
            {telemetry && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  telemetry.storageMode === "r2"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    telemetry.storageMode === "r2"
                      ? "bg-emerald-600"
                      : "bg-amber-600"
                  }`}
                />
                {telemetry.storageMode === "r2"
                  ? "Cloudflare R2 (მუდმივი)"
                  : "ლოკალური საცავი"}
              </span>
            )}
          </div>
          <p className="text-sm text-[var(--ink-soft)] mt-0.5">
            უნიკალური ვიზიტორები, სარეკლამო წყაროები, ძებნები, ქალაქები და ბოლო 500 სესია
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="self-start sm:self-auto px-3.5 py-2 text-sm font-medium bg-white border border-[var(--mist)] rounded-xl hover:bg-[var(--mist)]/30 text-[var(--ink)] transition flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <svg
            className={`w-4 h-4 ${loading ? "animate-spin text-[var(--moss)]" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          <span>განახლება</span>
        </button>
      </div>

      {/* Top Tabs + Period Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1.5 bg-white rounded-2xl border border-[var(--mist)]/70 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab("telemetry")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === "telemetry"
                ? "bg-[var(--moss)] text-white shadow-xs"
                : "text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)]"
            }`}
          >
            <span>📊</span>
            <span>ვიზიტორები და რეკლამა</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("listings")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === "listings"
                ? "bg-[var(--moss)] text-white shadow-xs"
                : "text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)]"
            }`}
          >
            <span>🐾</span>
            <span>განცხადებები ({data?.summary.totalListings || 0})</span>
          </button>
        </div>

        {activeTab === "telemetry" && (
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white rounded-xl border border-[var(--mist)]/70 w-fit">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleRangeChange(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  range === opt.value
                    ? "bg-[var(--moss)] text-white shadow-2xs"
                    : "text-[var(--ink-soft)] hover:bg-[var(--paper)] hover:text-[var(--ink)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* TAB 1: VISITOR ANALYTICS */}
      {activeTab === "telemetry" && (
        <div className="space-y-6">
          {/* 5-Period Quick Overview Strip (Today / 7d / 30d / 90d / All) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {quickCards.map((card) => {
              const selected = range === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => handleRangeChange(card.key)}
                  className={`text-left rounded-2xl p-3.5 sm:p-4 border transition cursor-pointer ${
                    selected
                      ? "bg-[var(--moss)] text-white border-[var(--moss)] shadow-sm"
                      : "bg-white text-[var(--ink)] border-[var(--mist)]/80 hover:border-[var(--moss)]/40"
                  }`}
                >
                  <p
                    className={`text-[11px] font-semibold uppercase tracking-wide ${
                      selected ? "text-emerald-100" : "text-[var(--ink-soft)]"
                    }`}
                  >
                    {card.label}
                  </p>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-display tabular-nums">
                      {(card.stat?.unique ?? 0).toLocaleString("ka-GE")}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        selected ? "text-emerald-100" : "text-[var(--ink-soft)]"
                      }`}
                    >
                      უნიკ.
                    </span>
                  </div>
                  <p
                    className={`mt-0.5 text-[11px] tabular-nums ${
                      selected ? "text-emerald-100/90" : "text-[var(--ink-soft)]"
                    }`}
                  >
                    {(card.stat?.visits ?? 0).toLocaleString("ka-GE")} ნახვა
                  </p>
                </button>
              );
            })}
          </div>

          {/* 4 Main KPI Cards for Selected Period */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Unique Visitors + Online Now */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  უნიკალური ({rangeLabel})
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  {telemetry?.activeNow5m || 0} ახლა
                </span>
              </div>
              <div className="text-3xl font-bold font-display text-[var(--ink)] mt-2 tabular-nums">
                {uniqueVisitors.toLocaleString("ka-GE")}
              </div>
              <p className="text-xs text-[var(--ink-soft)] mt-1">
                სულ {totalVisits.toLocaleString("ka-GE")} ნახვა
                {(telemetry?.botHits || 0) > 0
                  ? ` · 🤖 ${telemetry?.botHits} ბოტი`
                  : ""}
              </p>
            </div>

            {/* Conversions: New Registrations & Listings */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  კონვერსია ({rangeLabel})
                </span>
                <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 text-sm">
                  🎯
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <div>
                  <span className="text-2xl font-bold font-display text-[var(--moss)] tabular-nums">
                    +{telemetry?.conversions?.newUsers ?? 0}
                  </span>
                  <span className="ml-1 text-xs text-[var(--ink-soft)]">
                    მომხმ.
                  </span>
                </div>
                <span className="text-[var(--mist)]">|</span>
                <div>
                  <span className="text-2xl font-bold font-display text-[var(--ink)] tabular-nums">
                    +{telemetry?.conversions?.newListings ?? 0}
                  </span>
                  <span className="ml-1 text-xs text-[var(--ink-soft)]">
                    განცხ.
                  </span>
                </div>
              </div>
              <p className="text-xs text-[var(--ink-soft)] mt-1">
                სულ: {telemetry?.conversions?.totalUsers ?? 0} რეგ. ·{" "}
                {telemetry?.conversions?.totalUserListings ?? 0} განცხადება
              </p>
            </div>

            {/* Mobile vs Desktop */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  მოწყობილობები
                </span>
                <span className="p-2 rounded-xl bg-blue-50 text-blue-700 text-sm">
                  📱
                </span>
              </div>
              <div className="text-2xl font-bold font-display text-[var(--ink)] mt-2 flex items-baseline gap-2">
                <span>{totalVisits > 0 ? `${mobilePct}%` : "—"}</span>
                <span className="text-xs font-normal text-[var(--ink-soft)]">
                  მობილური
                </span>
                <span className="text-sm font-semibold text-[var(--ink-soft)]">•</span>
                <span>{totalVisits > 0 ? `${desktopPct}%` : "—"}</span>
                <span className="text-xs font-normal text-[var(--ink-soft)]">PC</span>
              </div>
              <div className="w-full bg-gray-100 h-2 rounded-full mt-2.5 overflow-hidden flex">
                <div
                  style={{ width: `${totalVisits > 0 ? mobilePct : 0}%` }}
                  className="bg-[var(--moss)] h-full"
                />
                <div
                  style={{ width: `${totalVisits > 0 ? desktopPct : 0}%` }}
                  className="bg-blue-500 h-full"
                />
              </div>
            </div>

            {/* Searches + Top Browser/OS */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  ძებნები ({rangeLabel})
                </span>
                <span className="p-2 rounded-xl bg-amber-50 text-amber-700 text-sm">
                  🔍
                </span>
              </div>
              <div className="text-3xl font-bold font-display text-[var(--ink)] mt-2 tabular-nums">
                {(telemetry?.searchesCount || 0).toLocaleString("ka-GE")}
              </div>
              <p className="text-xs text-[var(--ink-soft)] mt-1 truncate">
                {telemetry?.topBrowsers?.[0]?.browser || "—"} /{" "}
                {telemetry?.topOs?.[0]?.os || "—"}
                {telemetry?.batteryStats.reportedCount
                  ? ` · 🔋 ${telemetry.batteryStats.avgLevel}%`
                  : ""}
              </p>
            </div>
          </div>

          {/* Conversion Funnel Card */}
          <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display font-bold text-base text-[var(--ink)]">
                  კონვერსიის ძაბრი და მოქმედებები ({rangeLabel})
                </h3>
                <p className="text-xs text-[var(--ink-soft)]">
                  როგორ იქცევიან რეალური ვიზიტორები საიტზე შემოსვლის შემდეგ
                </p>
              </div>
              <span className="text-[11px] font-medium text-[var(--ink-soft)] bg-[var(--paper)] px-2.5 py-1 rounded-lg">
                🤖 საძიებო ბოტები (SEO): {(telemetry?.botHits || 0).toLocaleString("ka-GE")}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                {
                  icon: "👥",
                  label: "უნიკ. ვიზიტორი",
                  value: uniqueVisitors,
                  tone: "bg-emerald-50 border-emerald-200 text-emerald-950",
                },
                {
                  icon: "👁️",
                  label: "განცხადების ნახვა",
                  value: telemetry?.actions?.listing_view || 0,
                  tone: "bg-[var(--paper)]/70 border-[var(--mist)] text-[var(--ink)]",
                },
                {
                  icon: "📞",
                  label: "დარეკვა",
                  value: telemetry?.actions?.call_click || 0,
                  tone: "bg-blue-50 border-blue-200 text-blue-950",
                },
                {
                  icon: "📤",
                  label: "გაზიარება",
                  value: telemetry?.actions?.share_click || 0,
                  tone: "bg-purple-50 border-purple-200 text-purple-950",
                },
                {
                  icon: "🖨️",
                  label: "A4 პოსტერი",
                  value: telemetry?.actions?.poster_open || 0,
                  tone: "bg-amber-50 border-amber-200 text-amber-950",
                },
                {
                  icon: "🗺️",
                  label: "Maps მარშრუტი",
                  value: telemetry?.actions?.route_click || 0,
                  tone: "bg-teal-50 border-teal-200 text-teal-950",
                },
              ].map((step) => {
                const rate =
                  uniqueVisitors > 0 && step.label !== "უნიკ. ვიზიტორი"
                    ? `${Math.min(100, Math.round((step.value / uniqueVisitors) * 100))}%`
                    : null;
                return (
                  <div
                    key={step.label}
                    className={`rounded-xl border p-3 ${step.tone}`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span>{step.icon}</span>
                      {rate && (
                        <span className="text-[10px] font-bold opacity-75 tabular-nums">
                          {rate}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xl font-bold font-display tabular-nums">
                      {step.value.toLocaleString("ka-GE")}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium opacity-80 truncate">
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Traffic Timeline Bar Chart */}
          <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display font-bold text-base text-[var(--ink)]">
                  {range === "today"
                    ? "დღევანდელი ტრაფიკი საათების მიხედვით (თბილისის დროით)"
                    : `ტრაფიკის დინამიკა — ${rangeLabel}`}
                </h3>
                <p className="text-xs text-[var(--ink-soft)]">
                  მუქი მწვანე: გვერდის ნახვები · ღია ზოლი (hover): უნიკალური ვიზიტორები
                </p>
              </div>
              <span className="text-xs font-semibold text-[var(--moss)] bg-[var(--paper)] px-2.5 py-1 rounded-lg tabular-nums">
                პიკი: {chartMax} ნახვა
              </span>
            </div>

            <div className="h-44 flex items-end gap-1 sm:gap-1.5 pt-4 overflow-x-auto pb-1">
              {(telemetry?.timeline || []).map((pt) => {
                const heightPct =
                  pt.visits > 0 ? Math.max(6, Math.round((pt.visits / chartMax) * 100)) : 2;
                return (
                  <div
                    key={pt.label}
                    className="group relative flex-1 min-w-[10px] h-full flex flex-col justify-end items-center"
                    title={`${pt.label}: ${pt.visits} ნახვა${pt.unique ? ` (${pt.unique} უნიკ.)` : ""}`}
                  >
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        pt.visits > 0
                          ? "bg-[var(--moss)]/85 group-hover:bg-[var(--moss)]"
                          : "bg-[var(--mist)]/60"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-[10px] font-mono text-[var(--ink-soft)]">
              <span>{telemetry?.timeline?.[0]?.label || ""}</span>
              <span>
                {telemetry?.timeline?.[
                  Math.floor((telemetry?.timeline?.length || 0) / 2)
                ]?.label || ""}
              </span>
              <span>
                {telemetry?.timeline?.[
                  (telemetry?.timeline?.length || 1) - 1
                ]?.label || ""}
              </span>
            </div>
          </div>

          {/* Ad Sources + GeoIP Cities + Top Searches */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Traffic Sources / Ads */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3 flex items-center gap-2">
                <span>📣</span>
                <span>ტრაფიკის წყაროები & რეკლამა</span>
              </h3>
              <div className="space-y-2.5">
                {telemetry?.topSources && telemetry.topSources.length > 0 ? (
                  telemetry.topSources.map((src) => {
                    const pct =
                      totalVisits > 0
                        ? Math.max(1, Math.round((src.count / totalVisits) * 100))
                        : 0;
                    return (
                      <div key={src.source}>
                        <div className="flex justify-between text-xs font-medium mb-1">
                          <span className="text-[var(--ink)] font-semibold truncate max-w-[180px]">
                            {src.source}
                          </span>
                          <span className="text-[var(--ink-soft)] tabular-nums">
                            {src.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full bg-[var(--paper)] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-blue-600 h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-[var(--ink-soft)]">
                    წყაროები დაგროვდება პირველივე ვიზიტებიდან (Facebook, Instagram, TikTok, Google, Direct).
                  </p>
                )}
              </div>

              {telemetry?.topCampaigns && telemetry.topCampaigns.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[var(--mist)]/70">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-soft)] mb-2">
                    UTM კამპანიები
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {telemetry.topCampaigns.map((c) => (
                      <span
                        key={c.campaign}
                        className="rounded-lg bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-semibold text-blue-900"
                      >
                        {c.campaign} ({c.count})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* GeoIP Cities */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3 flex items-center gap-2">
                <span>🌍</span>
                <span>ქალაქები და რეგიონები</span>
              </h3>
              <div className="space-y-2.5">
                {telemetry?.topCities && telemetry.topCities.length > 0 ? (
                  telemetry.topCities.map((c) => {
                    const pct =
                      totalVisits > 0
                        ? Math.max(1, Math.round((c.count / totalVisits) * 100))
                        : 0;
                    return (
                      <div key={c.city}>
                        <div className="flex justify-between text-xs font-medium mb-1">
                          <span className="text-[var(--ink)] truncate max-w-[180px]">
                            {c.city}
                          </span>
                          <span className="text-[var(--ink-soft)] tabular-nums">
                            {c.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full bg-[var(--paper)] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-emerald-600 h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-[var(--ink-soft)]">
                    ქალაქები ავტომატურად იწერება Vercel/Cloudflare GeoIP-ით (ლაივ საიტზე).
                  </p>
                )}
              </div>
            </div>

            {/* Top Search Queries */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3 flex items-center gap-2">
                <span>🔍</span>
                <span>რას ეძებენ საიტზე (Top ძებნები)</span>
              </h3>
              {telemetry?.topSearches && telemetry.topSearches.length > 0 ? (
                <div className="divide-y divide-[var(--mist)]/60">
                  {telemetry.topSearches.slice(0, 10).map((s) => (
                    <div
                      key={s.query}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-[var(--ink)] truncate">
                        „{s.query}“
                      </span>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            s.lastResults > 0
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {s.lastResults} შედეგი
                        </span>
                        <span className="font-bold text-[var(--moss)]">
                          ×{s.count}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-soft)]">
                  როგორც კი ვიზიტორები ძებნის ველს გამოიყენებენ, აქ გამოჩნდება ყველაზე ხშირი საძიებო სიტყვები და შედეგების რაოდენობა.
                </p>
              )}
            </div>
          </div>

          {/* Technical Breakdown Grids: Top Pages + OS + Screen Resolutions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Top Pages */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3 flex items-center gap-2">
                <span>📄</span>
                <span>პოპულარული გვერდები</span>
              </h3>
              <div className="space-y-2.5">
                {telemetry?.topPages && telemetry.topPages.length > 0 ? (
                  telemetry.topPages.map((p) => {
                    const pct =
                      totalVisits > 0
                        ? Math.max(1, Math.round((p.count / totalVisits) * 100))
                        : 0;
                    return (
                      <div key={p.page}>
                        <div className="flex justify-between text-xs font-medium mb-1 gap-2">
                          <span className="font-mono text-[var(--ink)] truncate">
                            {p.page}
                          </span>
                          <span className="shrink-0 text-[var(--ink-soft)] tabular-nums">
                            {p.count}
                          </span>
                        </div>
                        <div className="w-full bg-[var(--paper)] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-emerald-600 h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-[var(--ink-soft)]">მონაცემები ჯერ არ არის</p>
                )}
              </div>
            </div>

            {/* OS & Browsers */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3 flex items-center gap-2">
                <span>📱</span>
                <span>OS და ბრაუზერები</span>
              </h3>
              <div className="space-y-2.5">
                {telemetry?.topOs && telemetry.topOs.length > 0 ? (
                  telemetry.topOs.map((o) => {
                    const pct =
                      totalVisits > 0
                        ? Math.max(1, Math.round((o.count / totalVisits) * 100))
                        : 0;
                    return (
                      <div key={o.os}>
                        <div className="flex justify-between text-xs font-medium mb-1">
                          <span className="text-[var(--ink)]">{o.os}</span>
                          <span className="text-[var(--ink-soft)] tabular-nums">
                            {o.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full bg-[var(--paper)] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-blue-600 h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-[var(--ink-soft)]">მონაცემები ჯერ არ არის</p>
                )}
              </div>
              {telemetry?.topBrowsers && telemetry.topBrowsers.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[var(--mist)]/60 flex flex-wrap gap-1.5">
                  {telemetry.topBrowsers.map((b) => (
                    <span
                      key={b.browser}
                      className="rounded-lg bg-[var(--paper)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)]"
                    >
                      {b.browser}: <strong>{b.count}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Screen Resolutions */}
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3 flex items-center gap-2">
                <span>🖥️</span>
                <span>ეკრანის გაფართოებები</span>
              </h3>
              <div className="space-y-2.5">
                {telemetry?.topResolutions && telemetry.topResolutions.length > 0 ? (
                  telemetry.topResolutions.map((r) => {
                    const pct =
                      totalVisits > 0
                        ? Math.max(1, Math.round((r.count / totalVisits) * 100))
                        : 0;
                    return (
                      <div key={r.resolution}>
                        <div className="flex justify-between text-xs font-medium mb-1">
                          <span className="font-mono text-[var(--ink)]">
                            {r.resolution}
                          </span>
                          <span className="text-[var(--ink-soft)] tabular-nums">
                            {r.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full bg-[var(--paper)] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[var(--moss)] h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-[var(--ink-soft)]">მონაცემები ჯერ არ არის</p>
                )}
              </div>
            </div>
          </div>

          {/* Failed Attempts & Error Log (last 100) */}
          <div className="bg-white rounded-2xl border border-[var(--mist)]/70 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[var(--mist)]/70 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-[var(--ink)] flex items-center gap-2">
                  <span>⚠️</span>
                  <span>ჩავარდნილი მცდელობები და შეცდომები</span>
                </h3>
                <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                  ავტომატურად იწერება ატვირთვის, ფოტო/ვიდეოს და ავტორიზაციის ჩავარდნილი მცდელობები (ბოლო 100)
                </p>
              </div>
              <span
                className={`text-xs font-bold px-3 py-1 rounded-xl tabular-nums ${
                  (telemetry?.recentErrors?.length || 0) > 0
                    ? "bg-red-50 text-red-800 border border-red-200"
                    : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                }`}
              >
                {(telemetry?.recentErrors?.length || 0) > 0
                  ? `${telemetry?.recentErrors?.length} ჩანაწერი`
                  : "0 შეცდომა ✓"}
              </span>
            </div>

            {telemetry?.recentErrors && telemetry.recentErrors.length > 0 ? (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--paper)]/60 text-[var(--ink-soft)] border-b border-[var(--mist)] sticky top-0">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">დრო</th>
                      <th className="py-2.5 px-4 font-medium">ეტაპი</th>
                      <th className="py-2.5 px-4 font-medium">მომხმარებელი / IP</th>
                      <th className="py-2.5 px-4 font-medium">მოწყობილობა</th>
                      <th className="py-2.5 px-4 font-medium">მიზეზი</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--mist)]/60">
                    {telemetry.recentErrors.slice(0, 40).map((errRow) => {
                      const tParts = formatSessionTime(errRow.at);
                      const meta = errorContextMeta(errRow.context);
                      return (
                        <tr key={errRow.id} className="hover:bg-red-50/30 transition">
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="font-medium text-[var(--ink)]">{tParts.relative}</div>
                            <div className="text-[10px] font-mono text-[var(--ink-soft)]">
                              {tParts.exact}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}
                            >
                              {meta.label}
                              {errRow.status ? ` · ${errRow.status}` : ""}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            {errRow.userId && errRow.userEmail ? (
                              <Link
                                href={`/admin/users/${encodeURIComponent(errRow.userId)}`}
                                className="block font-semibold text-[var(--moss)] hover:underline truncate max-w-[180px]"
                              >
                                👤 {errRow.userEmail}
                              </Link>
                            ) : errRow.userEmail ? (
                              <div className="font-semibold text-[var(--ink)] truncate max-w-[180px]">
                                {errRow.userEmail}
                              </div>
                            ) : null}
                            <div className="font-mono text-[11px] text-[var(--ink-soft)]">
                              {errRow.ip}
                              {errRow.city ? ` (${errRow.city})` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-[var(--ink-soft)]">
                            <div>
                              {errRow.deviceType === "mobile"
                                ? "📱"
                                : errRow.deviceType === "tablet"
                                ? "📟"
                                : "💻"}{" "}
                              {errRow.browser}
                            </div>
                            <div className="text-[10px]">{errRow.os}</div>
                          </td>
                          <td className="py-2.5 px-4 text-red-900 font-medium max-w-md break-words">
                            {errRow.message}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-5 py-6 text-xs text-[var(--ink-soft)]">
                ჩავარდნილი მცდელობები ჯერ არ დაფიქსირებულა — როგორც კი ვინმეს ფოტო, ვიდეო, გამოქვეყნება ან ავტორიზაცია ჩაუვარდება, ზუსტი მიზეზი აქ და მომხმარებლის დოსიეში გამოჩნდება.
              </div>
            )}
          </div>

          {/* Persistent Last 500 Visitors Journal */}
          <div className="bg-white rounded-2xl border border-[var(--mist)]/70 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[var(--mist)]/70 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-[var(--ink)] flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>ბოლო 500 ვიზიტორის მუდმივი ჟურნალი</span>
                </h3>
                <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                  ინახება მუდმივად (ბოლო 500 სესია) — IP, ქალაქი, სარეკლამო წყარო, მოწყობილობა და გვერდი
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={sessionSearch}
                  onChange={(e) => {
                    setSessionSearch(e.target.value);
                    setSessionPage(1);
                  }}
                  placeholder="ძებნა IP, ქალაქი, წყარო, მეილი..."
                  className="h-9 w-56 rounded-xl border border-[var(--mist)] bg-[var(--paper)]/40 px-3 text-xs outline-none focus:border-[var(--moss)] focus:bg-white"
                />
                <select
                  value={deviceFilter}
                  onChange={(e) => {
                    setDeviceFilter(
                      e.target.value as "all" | "mobile" | "desktop" | "tablet",
                    );
                    setSessionPage(1);
                  }}
                  className="h-9 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-xs outline-none focus:border-[var(--moss)]"
                >
                  <option value="all">ყველა მოწყობილობა</option>
                  <option value="mobile">მობილური</option>
                  <option value="desktop">კომპიუტერი</option>
                  <option value="tablet">პლანშეტი</option>
                </select>
                <span className="text-xs font-semibold text-[var(--ink-soft)] bg-[var(--paper)] px-3 py-1.5 rounded-xl tabular-nums">
                  {filteredSessions.length} / {telemetry?.recentSessions.length || 0}
                </span>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredSessions.length === 0}
                  className="h-9 rounded-xl border border-[var(--mist)] bg-white px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)] transition disabled:opacity-40 cursor-pointer"
                >
                  ⬇ CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[var(--paper)]/60 text-[var(--ink-soft)] text-xs border-b border-[var(--mist)]">
                  <tr>
                    <th className="py-3 px-4 font-medium">IP & ქალაქი</th>
                    <th className="py-3 px-4 font-medium">ვიზიტორი / წყარო</th>
                    <th className="py-3 px-4 font-medium">მოწყობილობა & ეკრანი</th>
                    <th className="py-3 px-4 font-medium">ბრაუზერი & OS</th>
                    <th className="py-3 px-4 font-medium">გვერდი</th>
                    <th className="py-3 px-4 font-medium text-right">დრო</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mist)]/60">
                  {pagedSessions.length > 0 ? (
                    pagedSessions.map((s) => {
                      const tParts = formatSessionTime(s.createdAt);
                      return (
                        <tr
                          key={s.id}
                          className="hover:bg-[var(--paper)]/40 transition"
                        >
                          {/* IP & City */}
                          <td className="py-2.5 px-4">
                            <div className="font-mono text-xs font-semibold text-[var(--ink)]">
                              {s.ip}
                            </div>
                            <div className="text-[11px] text-[var(--ink-soft)]">
                              {s.city
                                ? `${s.city}${s.country ? `, ${s.country}` : ""}`
                                : s.country || s.language.toUpperCase()}
                            </div>
                          </td>

                          {/* Visitor Type + Source + Auth User */}
                          <td className="py-2.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  s.isNewVisitor
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-neutral-100 text-neutral-600"
                                }`}
                              >
                                {s.isNewVisitor ? "ახალი" : "დაბრ."}
                              </span>
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                {s.source || "Direct"}
                              </span>
                            </div>
                            {s.userId && s.userEmail ? (
                              <Link
                                href={`/admin/users/${encodeURIComponent(s.userId)}`}
                                className="mt-1 block truncate max-w-[180px] text-[11px] font-semibold text-[var(--moss)] hover:underline"
                              >
                                👤 {s.userEmail}
                              </Link>
                            ) : s.utmCampaign ? (
                              <div className="mt-0.5 text-[10px] text-[var(--ink-soft)] truncate max-w-[170px]">
                                კამპ: {s.utmCampaign}
                              </div>
                            ) : null}
                          </td>

                          {/* Device & Resolution */}
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs">
                                {s.deviceType === "mobile"
                                  ? "📱"
                                  : s.deviceType === "tablet"
                                  ? "📟"
                                  : "💻"}
                              </span>
                              <span className="font-medium text-xs text-[var(--ink)]">
                                {s.deviceType === "mobile"
                                  ? "მობილური"
                                  : s.deviceType === "tablet"
                                  ? "პლანშეტი"
                                  : "PC"}
                              </span>
                              {s.batteryLevel !== null && (
                                <span className="text-[10px] font-mono text-emerald-700">
                                  🔋{s.batteryLevel}%{s.batteryCharging ? "⚡" : ""}
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--ink-soft)]">
                              {s.screenResolution}
                            </div>
                          </td>

                          {/* Browser & OS */}
                          <td className="py-2.5 px-4">
                            <div className="text-xs font-medium text-[var(--ink)]">
                              {s.browser}
                            </div>
                            <div className="text-[11px] text-[var(--ink-soft)]">
                              {s.os}
                            </div>
                          </td>

                          {/* Page */}
                          <td className="py-2.5 px-4">
                            <div className="font-mono text-xs text-[var(--moss)] truncate max-w-[200px]">
                              {s.page}
                            </div>
                          </td>

                          {/* Time */}
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="text-xs font-medium text-[var(--ink)]">
                              {tParts.relative}
                            </div>
                            <div className="text-[10px] font-mono text-[var(--ink-soft)]">
                              {tParts.exact}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-12 text-center text-xs text-[var(--ink-soft)]"
                      >
                        ვიზიტორთა ჩანაწერები არ მოიძებნა
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {totalSessionPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--mist)]/70 px-4 py-3 text-xs">
                <span className="text-[var(--ink-soft)] tabular-nums">
                  გვერდი {safeSessionPage} / {totalSessionPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeSessionPage <= 1}
                    onClick={() => setSessionPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-[var(--mist)] bg-white px-3 py-1 font-semibold text-[var(--ink)] hover:bg-[var(--paper)] disabled:opacity-40 cursor-pointer"
                  >
                    ← წინა
                  </button>
                  <button
                    type="button"
                    disabled={safeSessionPage >= totalSessionPages}
                    onClick={() =>
                      setSessionPage((p) => Math.min(totalSessionPages, p + 1))
                    }
                    className="rounded-lg border border-[var(--mist)] bg-white px-3 py-1 font-semibold text-[var(--ink)] hover:bg-[var(--paper)] disabled:opacity-40 cursor-pointer"
                  >
                    შემდეგი →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LISTINGS DEMOGRAPHICS STATS */}
      {activeTab === "listings" && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  სულ განცხადება
                </span>
                <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 text-sm">
                  🐾
                </span>
              </div>
              <div className="text-3xl font-bold font-display text-[var(--ink)] mt-2">
                {data.summary.totalListings.toLocaleString("ka-GE")}
              </div>
              <p className="text-xs text-[var(--ink-soft)] mt-1">
                {data.summary.userListingsCount} მომხმარებლის,{" "}
                {data.summary.demoListingsCount} დემო
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  დაკარგული
                </span>
                <span className="p-2 rounded-xl bg-amber-50 text-amber-700 text-sm">
                  📍
                </span>
              </div>
              <div className="text-3xl font-bold font-display text-amber-800 mt-2">
                {data.byTone.lost}
              </div>
              <p className="text-xs text-[var(--ink-soft)] mt-1">
                {Math.round((data.byTone.lost / totalListings) * 100)}% ყველა განცხადებიდან
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  ნაპოვნი
                </span>
                <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 text-sm">
                  🎉
                </span>
              </div>
              <div className="text-3xl font-bold font-display text-emerald-800 mt-2">
                {data.byTone.found}
              </div>
              <p className="text-xs text-[var(--ink-soft)] mt-1">
                {Math.round((data.byTone.found / totalListings) * 100)}% ყველა განცხადებიდან
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--ink-soft)] uppercase tracking-wider">
                  ჩუქდება
                </span>
                <span className="p-2 rounded-xl bg-blue-50 text-blue-700 text-sm">
                  🎁
                </span>
              </div>
              <div className="text-3xl font-bold font-display text-blue-800 mt-2">
                {data.byTone.gift}
              </div>
              <p className="text-xs text-[var(--ink-soft)] mt-1">
                {Math.round((data.byTone.gift / totalListings) * 100)}% ყველა განცხადებიდან
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3">
                ცხოველის ტიპი
              </h3>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span>ძაღლი ({data.byAnimal.ძაღლი})</span>
                    <span>{Math.round((data.byAnimal.ძაღლი / totalListings) * 100)}%</span>
                  </div>
                  <div className="w-full bg-[var(--paper)] h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-[var(--moss)] h-full rounded-full"
                      style={{
                        width: `${(data.byAnimal.ძაღლი / totalListings) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span>კატა ({data.byAnimal.კატა})</span>
                    <span>{Math.round((data.byAnimal.კატა / totalListings) * 100)}%</span>
                  </div>
                  <div className="w-full bg-[var(--paper)] h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-600 h-full rounded-full"
                      style={{
                        width: `${(data.byAnimal.კატა / totalListings) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-[var(--mist)]/70 shadow-xs">
              <h3 className="font-display font-bold text-base text-[var(--ink)] mb-3">
                ტოპ ლოკაციები
              </h3>
              <div className="space-y-2">
                {data.topPlaces.slice(0, 8).map((p) => (
                  <div
                    key={p.name}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="text-[var(--ink)] font-medium">📍 {p.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--paper)] font-semibold text-[var(--ink-soft)]">
                      {p.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
