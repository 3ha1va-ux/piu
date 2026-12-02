import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { petListings } from "@/data/listings-data";
import type { PetListing, ListingTone, AnimalType } from "@/data/listings-types";
import { isAuthenticatedServer } from "@/lib/adminAuth";
import { deleteMediaObjectByUrl } from "@/lib/mediaStorage";
import { supabaseAdmin } from "@/lib/supabase";
import {
  readUserListings,
  deleteUserListing,
  updateUserListing,
  getListingViews,
} from "@/lib/userListingsStore";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(100, Math.max(10, parseInt(searchParams.get("limit") || "25", 10)));
  const source = searchParams.get("source") || "all"; // all | user | demo
  const q = (searchParams.get("q") || "").toLowerCase().trim();
  const tone = searchParams.get("tone") as ListingTone | null;
  const animal = searchParams.get("animal") as AnimalType | null;
  const sort = searchParams.get("sort") || "newest"; // newest | oldest | views_desc | views_asc | reward

  const userItems = await readUserListings();
  const demoItems = petListings;

  type EnrichedListing = PetListing & { isUserSubmitted: boolean; views: number };

  const enrich = (item: PetListing, isUserSubmitted: boolean): EnrichedListing => ({
    ...item,
    isUserSubmitted,
    views: getListingViews(item.id) || item.views || 0,
  });

  let combined: EnrichedListing[] = [];

  if (source === "user") {
    combined = userItems.map((item) => enrich(item, true));
  } else if (source === "demo") {
    combined = demoItems.map((item) => enrich(item, false));
  } else {
    // User items first, then demo items
    combined = [
      ...userItems.map((item) => enrich(item, true)),
      ...demoItems.map((item) => enrich(item, false)),
    ];
  }

  // Filter
  if (tone) {
    combined = combined.filter((item) => item.tone === tone);
  }
  if (animal) {
    combined = combined.filter((item) => item.animal === animal);
  }
  if (q) {
    combined = combined.filter((item) => {
      const matchName = item.name?.toLowerCase().includes(q);
      const matchPlace = item.place?.toLowerCase().includes(q);
      const matchId = item.id.toLowerCase().includes(q);
      const matchPhone = item.contactPhone?.toLowerCase().includes(q);
      const matchBreed = item.breed?.toLowerCase().includes(q);
      return matchName || matchPlace || matchId || matchPhone || matchBreed;
    });
  }

  // Sorting
  if (sort === "views_desc") {
    combined.sort((a, b) => (b.views || 0) - (a.views || 0));
  } else if (sort === "views_asc") {
    combined.sort((a, b) => (a.views || 0) - (b.views || 0));
  } else if (sort === "oldest") {
    combined.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
  } else if (sort === "reward") {
    combined.sort((a, b) => (b.reward ? 1 : 0) - (a.reward ? 1 : 0));
  } else {
    // Default newest
    combined.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }

  const total = combined.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const startIndex = (page - 1) * limit;
  const items = combined.slice(startIndex, startIndex + limit);

  return NextResponse.json({
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
    counts: {
      totalAll: userItems.length + demoItems.length,
      userCount: userItems.length,
      demoCount: demoItems.length,
    },
  });
}

export async function DELETE(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const { id } = await request.json();
    if (!id) {
      return NextResponse.json({ error: "ID მითითებული არ არის" }, { status: 400 });
    }

    // Check if it's a demo listing
    if (!id.startsWith("u-")) {
      const isDemo = petListings.some((item) => item.id === id);
      if (isDemo) {
        return NextResponse.json(
          { error: "დემო მონაცემების წაშლა დაბლოკილია" },
          { status: 400 }
        );
      }
    }

    // Fetch associated media URLs before deletion so we don't leak files in R2
    let mediaUrls: string[] = [];
    try {
      const { data: existing } = await supabaseAdmin
        .from("listings")
        .select("photo_urls, photo_icon_url, video_url")
        .eq("id", id)
        .single();
      if (existing) {
        const set = new Set<string>();
        if (Array.isArray(existing.photo_urls)) {
          for (const u of existing.photo_urls) {
            if (typeof u === "string" && u) set.add(u);
          }
        }
        if (typeof existing.photo_icon_url === "string" && existing.photo_icon_url) {
          set.add(existing.photo_icon_url);
        }
        if (typeof existing.video_url === "string" && existing.video_url) {
          set.add(existing.video_url);
        }
        mediaUrls = Array.from(set);
      }
    } catch {
      // continue with deletion even if lookup fails
    }

    const success = await deleteUserListing(id);
    if (!success) {
      return NextResponse.json(
        { error: "განცხადება ვერ მოიძებნა ან უკვე წაშლილია" },
        { status: 404 }
      );
    }

    if (mediaUrls.length > 0) {
      await Promise.allSettled(mediaUrls.map((u) => deleteMediaObjectByUrl(u)));
    }
    revalidatePath(`/gancxadeba/${encodeURIComponent(id)}`);

    return NextResponse.json({ ok: true, message: "განცხადება წაიშალა" });
  } catch {
    return NextResponse.json(
      { error: "შეცდომა განცხადების წაშლისას" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { id, updates } = body ?? {};
    if (!id || !updates) {
      return NextResponse.json(
        { error: "ID და ცვლილებები სავალდებულოა" },
        { status: 400 }
      );
    }

    if (!id.startsWith("u-")) {
      return NextResponse.json(
        { error: "დემო მონაცემების რედაქტირება დაბლოკილია" },
        { status: 400 }
      );
    }

    const updated = await updateUserListing(id, updates);
    if (!updated) {
      return NextResponse.json(
        { error: "განცხადება ვერ მოიძებნა" },
        { status: 404 }
      );
    }

    revalidatePath(`/gancxadeba/${encodeURIComponent(id)}`);

    return NextResponse.json({ ok: true, listing: updated });
  } catch {
    return NextResponse.json(
      { error: "შეცდომა განცხადების რედაქტირებისას" },
      { status: 500 }
    );
  }
}
