import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { petListings } from "@/data/listings-data";
import type { PetListing, ListingTone, AnimalType } from "@/data/listings-types";
import { isAuthenticatedServer } from "@/lib/adminAuth";
import {
  getAdminConfig,
  isDemoListingHidden,
  updateAdminConfig,
} from "@/lib/adminConfigStore";
import { deleteMediaObjectByUrl } from "@/lib/mediaStorage";
import { TONE_LABELS } from "@/lib/markerStyles";
import {
  MAX_PHOTO_UPLOAD_BYTES,
  processAdditionalListingPhotos,
} from "@/lib/processListingPhotos";
import {
  supabaseAdmin,
  dbRowToPetListing,
  type DbListingRow,
} from "@/lib/supabase";
import {
  readUserListings,
  deleteUserListing,
  updateUserListing,
  getListingViews,
  isDemoListingId,
  invalidateUserListingsCache,
} from "@/lib/userListingsStore";

export const runtime = "nodejs";

type AdminListingItem = PetListing & {
  isUserSubmitted: boolean;
  isHidden: boolean;
  userId?: string | null;
  views: number;
};

async function fetchAllUserListingsFromDb(): Promise<
  Array<PetListing & { userId?: string | null }>
> {
  try {
    const { data, error } = await supabaseAdmin
      .from("listings")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && Array.isArray(data)) {
      return (data as DbListingRow[]).map((row) => ({
        ...dbRowToPetListing(row),
        userId: row.user_id,
      }));
    }
  } catch (err) {
    console.warn("Admin DB fetch fallback:", err);
  }
  return (await readUserListings()).map((item) => ({ ...item, userId: null }));
}

function revalidatePublicRoutes(ids?: string[]) {
  try {
    revalidatePath("/");
    revalidatePath("/dzieba");
    revalidatePath("/sitemap.xml");
    if (ids) {
      for (const id of ids.slice(0, 50)) {
        revalidatePath(`/gancxadeba/${encodeURIComponent(id)}`);
      }
    }
  } catch {
    // ignore revalidation errors in edge cases
  }
}

export async function GET(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(
    100,
    Math.max(10, parseInt(searchParams.get("limit") || "25", 10)),
  );
  const source = searchParams.get("source") || "all"; // all | user | demo
  const visibility = searchParams.get("visibility") || "all"; // all | visible | hidden | resolved
  const userIdFilter = (searchParams.get("userId") || "").trim();
  const q = (searchParams.get("q") || "").toLowerCase().trim();
  const tone = searchParams.get("tone") as ListingTone | null;
  const animal = searchParams.get("animal") as AnimalType | null;
  const sort = searchParams.get("sort") || "newest";

  const [userItems, adminConfig] = await Promise.all([
    fetchAllUserListingsFromDb(),
    getAdminConfig(true),
  ]);
  const demoItems = petListings;

  const enrichUser = (
    item: PetListing & { userId?: string | null },
  ): AdminListingItem => ({
    ...item,
    isUserSubmitted: true,
    isHidden: item.status === "hidden",
    userId: item.userId ?? null,
    views: item.views || getListingViews(item.id) || 0,
  });

  const enrichDemo = (item: PetListing): AdminListingItem => ({
    ...item,
    isUserSubmitted: false,
    isHidden: isDemoListingHidden(item.id, adminConfig),
    userId: null,
    views: getListingViews(item.id) || item.views || 0,
  });

  const allEnrichedUsers = userItems.map(enrichUser);
  const allEnrichedDemos = demoItems.map(enrichDemo);

  let combined: AdminListingItem[] = [];
  if (source === "user" || userIdFilter) {
    combined = allEnrichedUsers;
  } else if (source === "demo") {
    combined = allEnrichedDemos;
  } else {
    combined = [...allEnrichedUsers, ...allEnrichedDemos];
  }

  if (userIdFilter) {
    combined = combined.filter((item) => item.userId === userIdFilter);
  }
  if (visibility === "hidden") {
    combined = combined.filter((item) => item.isHidden);
  } else if (visibility === "visible") {
    combined = combined.filter(
      (item) =>
        !item.isHidden &&
        item.status !== "resolved" &&
        item.status !== "adopted",
    );
  } else if (visibility === "resolved") {
    combined = combined.filter(
      (item) => item.status === "resolved" || item.status === "adopted",
    );
  }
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

  if (sort === "views_desc") {
    combined.sort((a, b) => (b.views || 0) - (a.views || 0));
  } else if (sort === "views_asc") {
    combined.sort((a, b) => (a.views || 0) - (b.views || 0));
  } else if (sort === "oldest") {
    combined.sort(
      (a, b) =>
        new Date(a.createdAt || 0).getTime() -
        new Date(b.createdAt || 0).getTime(),
    );
  } else if (sort === "reward") {
    combined.sort((a, b) => (b.reward ? 1 : 0) - (a.reward ? 1 : 0));
  } else {
    combined.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    );
  }

  const total = combined.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const startIndex = (page - 1) * limit;
  const items = combined.slice(startIndex, startIndex + limit);

  const hiddenUserCount = allEnrichedUsers.filter((i) => i.isHidden).length;
  const hiddenDemoCount = adminConfig.hideDemoListings
    ? demoItems.length
    : adminConfig.hiddenDemoIds.length;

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
      hiddenCount: hiddenUserCount + hiddenDemoCount,
      hiddenUserCount,
      hiddenDemoCount,
    },
    hideDemoListings: adminConfig.hideDemoListings,
  });
}

/**
 * POST /api/admin/listings — Bulk actions:
 * - action: "hide" | "unhide" | "resolve" | "delete"
 * - scope?: "selected" | "all" | "all_demo" | "all_user"
 * - ids?: string[]
 */
export async function POST(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?: "hide" | "unhide" | "resolve" | "delete";
      scope?: "selected" | "all" | "all_demo" | "all_user";
      ids?: string[];
    };

    const action = body?.action;
    const scope = body?.scope || "selected";
    const ids = Array.isArray(body?.ids)
      ? body.ids.filter((x): x is string => typeof x === "string" && x.length > 0)
      : [];

    if (!action || !["hide", "unhide", "resolve", "delete"].includes(action)) {
      return NextResponse.json({ error: "არასწორი მოქმედება" }, { status: 400 });
    }

    // 1. Scope: ALL DEMO listings (1-click instant toggle)
    if (scope === "all_demo") {
      if (action !== "hide" && action !== "unhide") {
        return NextResponse.json(
          { error: "დემო განცხადებებზე დასაშვებია მხოლოდ დამალვა/გამოჩენა" },
          { status: 400 },
        );
      }
      const hide = action === "hide";
      await updateAdminConfig(
        (cfg) => ({
          ...cfg,
          hideDemoListings: hide,
          hiddenDemoIds: hide ? cfg.hiddenDemoIds : [],
        }),
        {
          action: hide ? "დემო განცხადებების დამალვა" : "დემო განცხადებების გამოჩენა",
          details: hide
            ? `დაიმალა ყველა (${petListings.length}) დემო განცხადება`
            : `გამოჩნდა ყველა (${petListings.length}) დემო განცხადება`,
        },
      );
      revalidatePublicRoutes();
      return NextResponse.json({
        ok: true,
        message: hide
          ? `ყველა (${petListings.length}) დემო განცხადება დაიმალა საიტიდან`
          : `ყველა (${petListings.length}) დემო განცხადება ისევ გამოჩნდა`,
      });
    }

    // 2. Scope: ALL listings on site (both demo + user)
    if (scope === "all" && (action === "hide" || action === "unhide")) {
      const hide = action === "hide";
      const nextStatus = hide ? "hidden" : "active";
      const targetFilter = hide ? "active" : "hidden";

      await supabaseAdmin
        .from("listings")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("status", targetFilter);

      await updateAdminConfig(
        (cfg) => ({
          ...cfg,
          hideDemoListings: hide,
          hiddenDemoIds: hide ? cfg.hiddenDemoIds : [],
        }),
        {
          action: hide ? "ყველა განცხადების დამალვა" : "ყველა განცხადების გამოჩენა",
          details: hide
            ? "დაიმალა ყველა დემო და მომხმარებლის აქტიური განცხადება"
            : "აღდგა ყველა დამალული დემო და მომხმარებლის განცხადება",
        },
      );

      invalidateUserListingsCache();
      revalidatePublicRoutes();
      return NextResponse.json({
        ok: true,
        message: hide
          ? "ყველა განცხადება დაიმალა საიტიდან"
          : "ყველა დამალული განცხადება ისევ გამოჩნდა",
      });
    }

    // 3. Scope: ALL USER listings
    if (scope === "all_user" && (action === "hide" || action === "unhide")) {
      const hide = action === "hide";
      const nextStatus = hide ? "hidden" : "active";
      const targetFilter = hide ? "active" : "hidden";

      await supabaseAdmin
        .from("listings")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("status", targetFilter);

      await updateAdminConfig((cfg) => cfg, {
        action: hide
          ? "მომხმარებლების განცხადებების დამალვა"
          : "მომხმარებლების განცხადებების გამოჩენა",
        details: hide
          ? "დაიმალა მომხმარებლების ყველა აქტიური განცხადება"
          : "გამოჩნდა მომხმარებლების ყველა დამალული განცხადება",
      });

      invalidateUserListingsCache();
      revalidatePublicRoutes();
      return NextResponse.json({
        ok: true,
        message: hide
          ? "მომხმარებლების განცხადებები დაიმალა"
          : "მომხმარებლების დამალული განცხადებები გამოჩნდა",
      });
    }

    // 4. Scope: SELECTED specific IDs
    if (ids.length === 0) {
      return NextResponse.json(
        { error: "აირჩიეთ მინიმუმ ერთი განცხადება" },
        { status: 400 },
      );
    }

    const demoIds = ids.filter((id) => isDemoListingId(id));
    const userIds = ids.filter((id) => !isDemoListingId(id));

    if (action === "hide" || action === "unhide") {
      const hide = action === "hide";

      if (userIds.length > 0) {
        await supabaseAdmin
          .from("listings")
          .update({
            status: hide ? "hidden" : "active",
            updated_at: new Date().toISOString(),
          })
          .in("id", userIds);
      }

      if (demoIds.length > 0) {
        await updateAdminConfig(
          (cfg) => {
            const set = new Set(cfg.hiddenDemoIds);
            if (hide) {
              for (const d of demoIds) set.add(d);
            } else {
              for (const d of demoIds) set.delete(d);
            }
            return {
              ...cfg,
              // If admin explicitly unhides specific demos while master hide was on, turn master hide off and keep other demos hidden?
              // Better: if unhiding specific demos when hideDemoListings is true, keep UX predictable by unhiding them only if master hide is off, or notify clearly.
              hiddenDemoIds: Array.from(set),
            };
          },
          {
            action: hide ? "მონიშნულების დამალვა" : "მონიშნულების გამოჩენა",
            details: `${ids.length} განცხადება (${userIds.length} მომხმარებლის, ${demoIds.length} დემო)`,
          },
        );
      } else {
        await updateAdminConfig((cfg) => cfg, {
          action: hide ? "მონიშნულების დამალვა" : "მონიშნულების გამოჩენა",
          details: `${userIds.length} მომხმარებლის განცხადება`,
        });
      }

      invalidateUserListingsCache();
      revalidatePublicRoutes(ids);
      return NextResponse.json({
        ok: true,
        affected: ids.length,
        message: hide
          ? `${ids.length} განცხადება დაიმალა`
          : `${ids.length} განცხადება გამოჩნდა`,
      });
    }

    if (action === "resolve") {
      if (userIds.length === 0) {
        return NextResponse.json(
          { error: "დემო განცხადებებს სტატუსი არ ეცვლება — აირჩიეთ მომხმარებლის განცხადება" },
          { status: 400 },
        );
      }
      await supabaseAdmin
        .from("listings")
        .update({ status: "resolved", updated_at: new Date().toISOString() })
        .in("id", userIds);

      await updateAdminConfig((cfg) => cfg, {
        action: "დასრულებულად მონიშვნა",
        details: `${userIds.length} განცხადება მოინიშნა დასრულებულად`,
      });
      invalidateUserListingsCache();
      revalidatePublicRoutes(userIds);
      return NextResponse.json({
        ok: true,
        affected: userIds.length,
        message: `${userIds.length} განცხადება მოინიშნა დასრულებულად`,
      });
    }

    if (action === "delete") {
      if (userIds.length === 0) {
        return NextResponse.json(
          { error: "დემო განცხადებები არ იშლება — მათ დასამალად გამოიყენეთ „დამალვა“" },
          { status: 400 },
        );
      }

      // Fetch media URLs for R2 cleanup before deleting
      const mediaUrls = new Set<string>();
      const { data: rows } = await supabaseAdmin
        .from("listings")
        .select("id, photo_urls, photo_icon_url, video_url")
        .in("id", userIds);

      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (Array.isArray(r.photo_urls)) {
            for (const u of r.photo_urls) {
              if (typeof u === "string" && u) mediaUrls.add(u);
            }
          }
          if (typeof r.photo_icon_url === "string" && r.photo_icon_url) {
            mediaUrls.add(r.photo_icon_url);
          }
          if (typeof r.video_url === "string" && r.video_url) {
            mediaUrls.add(r.video_url);
          }
        }
      }

      await supabaseAdmin.from("listings").delete().in("id", userIds);

      if (mediaUrls.size > 0) {
        await Promise.allSettled(
          Array.from(mediaUrls).map((u) => deleteMediaObjectByUrl(u)),
        );
      }

      await updateAdminConfig((cfg) => cfg, {
        action: "მასობრივი წაშლა",
        details: `წაიშალა ${userIds.length} განცხადება და ${mediaUrls.size} მედია ფაილი`,
      });

      invalidateUserListingsCache();
      revalidatePublicRoutes(userIds);
      return NextResponse.json({
        ok: true,
        affected: userIds.length,
        message: `${userIds.length} განცხადება სამუდამოდ წაიშალა`,
      });
    }

    return NextResponse.json({ error: "უცნობი მოქმედება" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "შეცდომა ოპერაციისას";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const { id } = await request.json();
    if (!id) {
      return NextResponse.json(
        { error: "ID მითითებული არ არის" },
        { status: 400 },
      );
    }

    if (isDemoListingId(id)) {
      return NextResponse.json(
        { error: "დემო მონაცემების წაშლა დაბლოკილია — გამოიყენეთ „დამალვა“" },
        { status: 400 },
      );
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
        if (
          typeof existing.photo_icon_url === "string" &&
          existing.photo_icon_url
        ) {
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
        { status: 404 },
      );
    }

    if (mediaUrls.length > 0) {
      await Promise.allSettled(
        mediaUrls.map((u) => deleteMediaObjectByUrl(u)),
      );
    }

    await updateAdminConfig((cfg) => cfg, {
      action: "განცხადების წაშლა",
      details: `წაიშალა განცხადება (${id})`,
    });

    invalidateUserListingsCache();
    revalidatePublicRoutes([id]);

    return NextResponse.json({ ok: true, message: "განცხადება წაიშალა" });
  } catch {
    return NextResponse.json(
      { error: "შეცდომა განცხადების წაშლისას" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    const isMultipart = contentType.includes("multipart/form-data");

    if (!isMultipart) {
      const body = await request.json();
      const { id, updates } = body ?? {};
      if (!id || !updates) {
        return NextResponse.json(
          { error: "ID და ცვლილებები სავალდებულოა" },
          { status: 400 },
        );
      }

      if (isDemoListingId(id)) {
        return NextResponse.json(
          { error: "დემო მონაცემების რედაქტირება დაბლოკილია" },
          { status: 400 },
        );
      }

      const updated = await updateUserListing(id, updates);
      if (!updated) {
        return NextResponse.json(
          { error: "განცხადება ვერ მოიძებნა" },
          { status: 404 },
        );
      }

      await updateAdminConfig((cfg) => cfg, {
        action: "განცხადების რედაქტირება",
        details: `განახლდა განცხადება (${id})`,
      });

      invalidateUserListingsCache();
      revalidatePublicRoutes([id]);
      return NextResponse.json({ ok: true, listing: updated });
    }

    // Full multipart/form-data edit (all fields + photos 1–3 + video removal + map location)
    const form = await request.formData();
    const id = String(form.get("id") ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "ID სავალდებულოა" }, { status: 400 });
    }
    if (isDemoListingId(id)) {
      return NextResponse.json(
        { error: "დემო მონაცემების რედაქტირება დაბლოკილია" },
        { status: 400 },
      );
    }

    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("listings")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json(
        { error: "განცხადება ვერ მოიძებნა" },
        { status: 404 },
      );
    }

    const row = existing as DbListingRow;
    const readOpt = (key: string): string | undefined =>
      form.has(key) ? String(form.get(key) ?? "") : undefined;

    const updates: Record<string, unknown> = {};
    const urlsToDeleteFromR2: string[] = [];

    const tone = readOpt("tone")?.trim();
    if (tone && ["lost", "found", "gift"].includes(tone)) {
      updates.tone = tone;
      updates.kind = TONE_LABELS[tone as ListingTone];
    }
    const animal = readOpt("animal")?.trim();
    if (animal && ["ძაღლი", "კატა"].includes(animal)) {
      updates.animal = animal;
    }
    const status = readOpt("status")?.trim();
    if (status && ["active", "hidden", "resolved", "adopted"].includes(status)) {
      updates.status = status;
    }

    const name = readOpt("name");
    if (name !== undefined) {
      updates.name = name.trim().slice(0, 80) || "უცნობი";
    }
    const description = readOpt("description");
    if (description !== undefined) {
      updates.description = description.trim().slice(0, 2000) || null;
    }
    const reward = readOpt("reward");
    if (reward !== undefined) {
      const effectiveTone = (updates.tone as string) || row.tone;
      updates.reward =
        effectiveTone === "lost" ? reward.trim().slice(0, 80) || null : null;
    }
    const contactPhone = readOpt("contactPhone");
    if (contactPhone !== undefined) {
      const cleanPhone = contactPhone.trim().slice(0, 40);
      if (cleanPhone.replace(/\D/g, "").length < 9) {
        return NextResponse.json(
          { error: "მიუთითეთ სწორი ტელეფონის ნომერი" },
          { status: 400 },
        );
      }
      updates.contact_phone = cleanPhone;
    }
    const contactName = readOpt("contactName");
    if (contactName !== undefined) {
      updates.contact_name = contactName.trim().slice(0, 60) || null;
    }
    const contactSocial = readOpt("contactSocial");
    if (contactSocial !== undefined) {
      updates.contact_social = contactSocial.trim().slice(0, 120) || null;
    }
    const place = readOpt("place");
    if (place !== undefined) {
      const cleanPlace = place.trim().slice(0, 140);
      if (!cleanPlace) {
        return NextResponse.json(
          { error: "მიუთითეთ ადგილი / ქალაქი" },
          { status: 400 },
        );
      }
      updates.place = cleanPlace;
    }
    if (form.has("lat") && form.has("lng")) {
      const lat = Number(form.get("lat"));
      const lng = Number(form.get("lng"));
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < 40.6 ||
        lat > 43.9 ||
        lng < 39.2 ||
        lng > 47.2
      ) {
        return NextResponse.json(
          { error: "მონიშნეთ ადგილი საქართველოს ფარგლებში" },
          { status: 400 },
        );
      }
      updates.lat = lat;
      updates.lng = lng;
    }
    const breed = readOpt("breed");
    if (breed !== undefined) updates.breed = breed.trim().slice(0, 80) || null;
    const color = readOpt("color");
    if (color !== undefined) updates.color = color.trim().slice(0, 80) || null;
    const age = readOpt("age");
    if (age !== undefined) updates.age = age.trim().slice(0, 40) || null;
    const sex = readOpt("sex")?.trim();
    if (sex && ["მამალი", "მდედრი", "უცნობი"].includes(sex)) updates.sex = sex;
    const hasCollar = readOpt("hasCollar")?.trim();
    if (hasCollar && ["კი", "არა", "უცნობი"].includes(hasCollar)) {
      updates.has_collar = hasCollar;
    }
    const hasChip = readOpt("hasChip")?.trim();
    if (hasChip && ["კი", "არა", "უცნობი"].includes(hasChip)) {
      updates.has_chip = hasChip;
    }
    const eventDate = readOpt("eventDate");
    if (eventDate !== undefined) {
      updates.event_date = eventDate.trim().slice(0, 20) || null;
    }

    // Photo management (1–3 photos)
    const newPhotoFiles = form
      .getAll("newPhotos")
      .filter(
        (v): v is File =>
          v instanceof File &&
          v.size > 0 &&
          v.size <= MAX_PHOTO_UPLOAD_BYTES &&
          v.type.startsWith("image/"),
      );

    if (form.has("keptPhotoUrls") || newPhotoFiles.length > 0) {
      let keptPhotoUrls: string[] = [];
      try {
        const parsed = JSON.parse(String(form.get("keptPhotoUrls") ?? "[]"));
        if (Array.isArray(parsed)) {
          keptPhotoUrls = parsed.filter(
            (u): u is string => typeof u === "string" && u.trim().length > 0,
          );
        }
      } catch {
        keptPhotoUrls = [];
      }

      const existingUrls = Array.isArray(row.photo_urls) ? row.photo_urls : [];
      const existingSet = new Set(existingUrls);
      const validKept = keptPhotoUrls
        .filter((u) => existingSet.has(u))
        .slice(0, 3);
      const remainingSlots = Math.max(0, 3 - validKept.length);
      const filesToUpload = newPhotoFiles.slice(0, remainingSlots);

      if (validKept.length + filesToUpload.length === 0) {
        return NextResponse.json(
          { error: "განცხადებას მინიმუმ 1 ფოტო უნდა ჰქონდეს" },
          { status: 400 },
        );
      }

      const uploaded =
        filesToUpload.length > 0
          ? await processAdditionalListingPhotos(id, filesToUpload)
          : [];

      const finalPhotoUrls = [
        ...validKept,
        ...uploaded.map((u) => u.url),
      ].slice(0, 3);

      const reqMain = form.has("mainPhotoIndex")
        ? Number(form.get("mainPhotoIndex"))
        : row.main_photo_index ?? 0;
      const finalMainIdx = Math.min(
        Math.max(0, Number.isFinite(reqMain) ? reqMain : 0),
        finalPhotoUrls.length - 1,
      );

      const prevMainUrl = existingUrls[row.main_photo_index ?? 0];
      const nextMainUrl = finalPhotoUrls[finalMainIdx];
      let nextIconUrl = row.photo_icon_url || nextMainUrl;
      if (nextMainUrl !== prevMainUrl) {
        const uploadedMatch = uploaded.find((u) => u.url === nextMainUrl);
        nextIconUrl = uploadedMatch ? uploadedMatch.iconUrl : nextMainUrl;
        if (
          row.photo_icon_url &&
          row.photo_icon_url !== nextIconUrl &&
          !finalPhotoUrls.includes(row.photo_icon_url)
        ) {
          urlsToDeleteFromR2.push(row.photo_icon_url);
        }
      }

      const finalSet = new Set(finalPhotoUrls);
      for (const oldUrl of existingUrls) {
        if (!finalSet.has(oldUrl)) urlsToDeleteFromR2.push(oldUrl);
      }

      updates.photo_urls = finalPhotoUrls;
      updates.main_photo_index = finalMainIdx;
      updates.photo_icon_url = nextIconUrl;
    }

    if (form.get("removeVideo") === "true" && row.video_url) {
      urlsToDeleteFromR2.push(row.video_url);
      updates.video_url = null;
    }

    updates.updated_at = new Date().toISOString();

    const { data: updatedRow, error: updateError } = await supabaseAdmin
      .from("listings")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (updateError || !updatedRow) {
      return NextResponse.json(
        { error: updateError?.message || "რედაქტირება ვერ მოხერხდა" },
        { status: 500 },
      );
    }

    if (urlsToDeleteFromR2.length > 0) {
      await Promise.allSettled(
        urlsToDeleteFromR2.map((u) => deleteMediaObjectByUrl(u)),
      );
    }

    await updateAdminConfig((cfg) => cfg, {
      action: "განცხადების სრული რედაქტირება",
      details: `განახლდა განცხადება (${id})`,
    });

    invalidateUserListingsCache();
    revalidatePublicRoutes([id]);

    return NextResponse.json({
      ok: true,
      listing: dbRowToPetListing(updatedRow as DbListingRow),
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "შეცდომა განცხადების რედაქტირებისას";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
