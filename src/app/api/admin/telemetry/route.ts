import { NextResponse } from "next/server";
import { isAuthenticatedServer } from "@/lib/adminAuth";
import { isSystemConfigEmail } from "@/lib/adminConfigStore";
import { supabaseAdmin } from "@/lib/supabase";
import {
  getGeorgiaDateParts,
  getTelemetrySummary,
  type AnalyticsRange,
} from "@/lib/telemetryStore";

export const runtime = "nodejs";

const VALID_RANGES = new Set<AnalyticsRange>(["today", "7d", "30d", "90d", "all"]);

function getCutoffMs(range: AnalyticsRange): number | null {
  if (range === "all") return null;
  const now = new Date();
  if (range === "today") {
    const { dateKey } = getGeorgiaDateParts(now);
    // Midnight Georgia time (UTC+4) in UTC ms
    return new Date(`${dateKey}T00:00:00+04:00`).getTime();
  }
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return Date.now() - days * 24 * 60 * 60 * 1000;
}

export async function GET(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawRange = (searchParams.get("range") || "7d") as AnalyticsRange;
    const range: AnalyticsRange = VALID_RANGES.has(rawRange) ? rawRange : "7d";

    const [summary, usersRes, listingsRes] = await Promise.all([
      getTelemetrySummary(range),
      supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }).catch(() => ({
        data: { users: [] },
      })),
      supabaseAdmin
        .from("listings")
        .select("id, created_at, status")
        .then((r) => r, () => ({ data: [] })),
    ]);

    const cutoffMs = getCutoffMs(range);
    const realUsers = (usersRes.data?.users || []).filter(
      (u) => !isSystemConfigEmail(u.email),
    );
    const newUsersInRange =
      cutoffMs === null
        ? realUsers.length
        : realUsers.filter((u) => {
            const ts = new Date(u.created_at).getTime();
            return Number.isFinite(ts) && ts >= cutoffMs;
          }).length;

    const listingRows = Array.isArray(listingsRes.data) ? listingsRes.data : [];
    const newListingsInRange =
      cutoffMs === null
        ? listingRows.length
        : listingRows.filter((l: { created_at?: string }) => {
            if (!l.created_at) return false;
            const ts = new Date(l.created_at).getTime();
            return Number.isFinite(ts) && ts >= cutoffMs;
          }).length;

    return NextResponse.json({
      ok: true,
      summary: {
        ...summary,
        conversions: {
          newUsers: newUsersInRange,
          totalUsers: realUsers.length,
          newListings: newListingsInRange,
          totalUserListings: listingRows.length,
        },
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
