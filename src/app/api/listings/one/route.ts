import { NextResponse } from "next/server";
import { getListingById } from "@/lib/getListing";
import { parseFreshTimestamp } from "@/lib/listingsFreshness";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const minFreshTs = parseFreshTimestamp(searchParams.get("_t"));
  const listing = await getListingById(id, minFreshTs);

  if (!listing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(
    { listing },
    {
      headers: {
        "Cache-Control": minFreshTs
          ? "private, no-store"
          : "public, s-maxage=30, stale-while-revalidate=120",
      },
    },
  );
}
