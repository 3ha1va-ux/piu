import { NextResponse } from "next/server";
import {
  incrementListingViews,
  loadListingViewsMap,
} from "@/lib/userListingsStore";

export const runtime = "nodejs";

const BOT_UA_REGEX =
  /googlebot|bingbot|yandex|baiduspider|duckduckbot|slurp|facebookexternalhit|facebot|twitterbot|linkedinbot|whatsapp|telegrambot|discordbot|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|perplexitybot|headlesschrome|lighthouse|puppeteer|playwright|applebot|crawler|spider|curl\/|wget\/|python-requests/i;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const { id } = body || {};

    if (
      !id ||
      typeof id !== "string" ||
      id.length > 120 ||
      !/^[a-zA-Z0-9_-]+$/.test(id)
    ) {
      return NextResponse.json({ error: "Invalid listing id" }, { status: 400 });
    }

    const ua = request.headers.get("user-agent") || "";
    if (BOT_UA_REGEX.test(ua)) {
      const viewsMap = await loadListingViewsMap();
      return NextResponse.json({ ok: true, views: Number(viewsMap[id]) || 0, bot: true });
    }

    const views = await incrementListingViews(id);
    return NextResponse.json({ ok: true, views });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
