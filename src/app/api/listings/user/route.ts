import { after, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin, dbRowToPetListing, type DbListingRow } from "@/lib/supabase";
import {
  deleteUserListing,
  loadListingViewsMap,
  updateUserListing,
} from "@/lib/userListingsStore";
import { deleteMediaObjectByUrl } from "@/lib/mediaStorage";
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
import {
  MAX_PHOTO_UPLOAD_BYTES,
  processAdditionalListingPhotos,
} from "@/lib/processListingPhotos";
import type { PetListing, PetSex, TriState } from "@/data/listings-types";

export const runtime = "nodejs";

const VALID_SEX: PetSex[] = ["მამალი", "მდედრი", "უცნობი"];
const VALID_TRI: TriState[] = ["კი", "არა", "უცნობი"];

function isSex(v: string): v is PetSex {
  return VALID_SEX.includes(v as PetSex);
}

function isTri(v: string): v is TriState {
  return VALID_TRI.includes(v as TriState);
}

async function getAuthenticatedUser(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;
  return user;
}

/**
 * GET /api/listings/user
 * Returns all listings belonging to the currently authenticated user.
 */
export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  const clientIp = extractClientIp(request);
  const adminConfig = await getAdminConfig();
  if (isIpBlocked(clientIp, adminConfig) || isEmailBlocked(user.email, adminConfig)) {
    return NextResponse.json(
      { error: "თქვენი წვდომა შეზღუდულია ადმინისტრაციის მიერ." },
      { status: 403 },
    );
  }

  try {
    const [{ data, error }, viewsMap] = await Promise.all([
      supabaseAdmin
        .from("listings")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      loadListingViewsMap(),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const listings = Array.isArray(data)
      ? (data as DbListingRow[]).map((row) => {
          const mapped = dbRowToPetListing(row);
          return {
            ...mapped,
            views: Math.max(mapped.views || 0, Number(viewsMap[mapped.id]) || 0),
          };
        })
      : [];

    return NextResponse.json({ listings });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * PATCH /api/listings/user
 * Supports both JSON (quick status/date/text updates) and multipart/form-data
 * (full edit including photos, location, pet details, and R2 cleanup of removed media).
 */
export async function PATCH(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  const clientIp = extractClientIp(request);
  const adminConfig = await getAdminConfig();
  if (isIpBlocked(clientIp, adminConfig) || isEmailBlocked(user.email, adminConfig)) {
    return NextResponse.json(
      { error: "თქვენი წვდომა შეზღუდულია ადმინისტრაციის მიერ." },
      { status: 403 },
    );
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    const isMultipart = contentType.includes("multipart/form-data");

    let id = "";
    let status: string | undefined;
    let name: string | undefined;
    let description: string | undefined;
    let reward: string | undefined;
    let contactPhone: string | undefined;
    let contactName: string | undefined;
    let contactSocial: string | undefined;
    let place: string | undefined;
    let lat: number | undefined;
    let lng: number | undefined;
    let breed: string | undefined;
    let color: string | undefined;
    let age: string | undefined;
    let sex: string | undefined;
    let hasCollar: string | undefined;
    let hasChip: string | undefined;
    let eventDate: string | undefined;
    let refreshDate = false;

    let photoEditRequested = false;
    let keptPhotoUrls: string[] = [];
    let newPhotoFiles: File[] = [];
    let requestedMainPhotoIndex: number | undefined;
    let removeVideo = false;

    if (isMultipart) {
      const form = await request.formData();
      id = String(form.get("id") ?? "").trim();

      const readOpt = (key: string): string | undefined =>
        form.has(key) ? String(form.get(key) ?? "") : undefined;

      status = readOpt("status");
      name = readOpt("name");
      description = readOpt("description");
      reward = readOpt("reward");
      contactPhone = readOpt("contactPhone");
      contactName = readOpt("contactName");
      contactSocial = readOpt("contactSocial");
      place = readOpt("place");
      breed = readOpt("breed");
      color = readOpt("color");
      age = readOpt("age");
      sex = readOpt("sex");
      hasCollar = readOpt("hasCollar");
      hasChip = readOpt("hasChip");
      eventDate = readOpt("eventDate");
      refreshDate = form.get("refreshDate") === "true";
      removeVideo = form.get("removeVideo") === "true";

      if (form.has("lat") && form.has("lng")) {
        lat = Number(form.get("lat"));
        lng = Number(form.get("lng"));
      }

      if (form.has("keptPhotoUrls")) {
        photoEditRequested = true;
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
      }

      const rawFiles = form.getAll("newPhotos");
      newPhotoFiles = rawFiles.filter(
        (v): v is File =>
          v instanceof File && v.size > 0 && v.size <= MAX_PHOTO_UPLOAD_BYTES,
      );
      if (newPhotoFiles.length > 0) {
        photoEditRequested = true;
      }

      if (form.has("mainPhotoIndex")) {
        requestedMainPhotoIndex = Number(form.get("mainPhotoIndex"));
      }
    } else {
      const body = await request.json().catch(() => null);
      if (body && typeof body === "object") {
        id = typeof body.id === "string" ? body.id.trim() : "";
        status = body.status;
        name = body.name;
        description = body.description;
        reward = body.reward;
        contactPhone = body.contactPhone;
        contactName = body.contactName;
        contactSocial = body.contactSocial;
        place = body.place;
        if (body.lat !== undefined && body.lng !== undefined) {
          lat = Number(body.lat);
          lng = Number(body.lng);
        }
        breed = body.breed;
        color = body.color;
        age = body.age;
        sex = body.sex;
        hasCollar = body.hasCollar;
        hasChip = body.hasChip;
        eventDate = body.eventDate;
        refreshDate = Boolean(body.refreshDate);
        removeVideo = Boolean(body.removeVideo);
      }
    }

    if (!id) {
      return NextResponse.json(
        { error: "განცხადების ID სავალდებულოა" },
        { status: 400 },
      );
    }

    // 1. Fetch existing listing to confirm ownership & track media for R2 cleanup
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

    if (row.user_id !== user.id) {
      return NextResponse.json(
        { error: "თქვენ არ გაქვთ ამ განცხადების შეცვლის უფლება" },
        { status: 403 },
      );
    }

    // 2. Validate fields
    const validStatuses = ["active", "resolved", "adopted", "archived"];
    if (status !== undefined && !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: "არასწორი სტატუსი" },
        { status: 400 },
      );
    }

    if (contactPhone !== undefined) {
      const cleanPhone = String(contactPhone).trim();
      if (cleanPhone.replace(/\D/g, "").length < 9) {
        return NextResponse.json(
          { error: "მიუთითეთ სწორი ტელეფონის ნომერი" },
          { status: 400 },
        );
      }
    }

    if (name !== undefined && row.tone === "gift" && !String(name).trim()) {
      return NextResponse.json(
        { error: "მიუთითეთ ცხოველის სახელი" },
        { status: 400 },
      );
    }

    if (lat !== undefined && lng !== undefined) {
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
    }

    const ALLOWED_STATUSES = new Set(["active", "resolved", "adopted"]);
    if (status !== undefined && !ALLOWED_STATUSES.has(String(status))) {
      return NextResponse.json(
        { error: "არასწორი სტატუსი" },
        { status: 400 },
      );
    }

    // Prevent bypassing the max-3-active-listings cap by reactivating archived listings
    const willActivate =
      row.status !== "active" && (status === "active" || refreshDate);
    if (willActivate) {
      try {
        const { count } = await supabaseAdmin
          .from("listings")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("status", "active");
        if (count !== null && count >= 3) {
          return NextResponse.json(
            {
              error:
                "ერთ მომხმარებელს შეუძლია მაქსიმუმ 3 აქტიური განცხადების განთავსება.",
            },
            { status: 429 },
          );
        }
      } catch {
        // ignore transient count error
      }
    }

    // 3. Build update payload
    const nowIso = new Date().toISOString();
    const updates: Record<string, unknown> = {};
    const cacheUpdates: Partial<PetListing> = {};
    const urlsToDeleteFromR2: string[] = [];

    if (status !== undefined) {
      updates.status = status;
      cacheUpdates.status = String(status);
    }
    if (name !== undefined) {
      const cleanName = String(name).trim().slice(0, 80) || "უცნობი";
      updates.name = cleanName;
      cacheUpdates.name = cleanName;
    }
    if (description !== undefined) {
      const cleanDesc = String(description).trim().slice(0, 2000);
      updates.description = cleanDesc || null;
      cacheUpdates.description = cleanDesc || undefined;
    }
    if (reward !== undefined) {
      const cleanReward = row.tone === "lost" ? String(reward).trim().slice(0, 80) : "";
      updates.reward = cleanReward || null;
      cacheUpdates.reward = cleanReward || undefined;
    }
    if (contactPhone !== undefined) {
      const cleanPhone = String(contactPhone).trim().slice(0, 40);
      updates.contact_phone = cleanPhone;
      cacheUpdates.contactPhone = cleanPhone;
    }
    if (contactName !== undefined) {
      const cleanContactName = String(contactName).trim().slice(0, 60);
      updates.contact_name = cleanContactName || null;
      cacheUpdates.contactName = cleanContactName || undefined;
    }
    if (contactSocial !== undefined) {
      const cleanSocial = String(contactSocial).trim().slice(0, 120);
      updates.contact_social = cleanSocial || null;
      cacheUpdates.contactSocial = cleanSocial || undefined;
    }
    if (place !== undefined) {
      const cleanPlace = String(place).trim().slice(0, 140);
      if (!cleanPlace) {
        return NextResponse.json(
          { error: "მიუთითეთ ადგილი / ქალაქი" },
          { status: 400 },
        );
      }
      updates.place = cleanPlace;
      cacheUpdates.place = cleanPlace;
    }
    if (lat !== undefined && lng !== undefined) {
      updates.lat = lat;
      updates.lng = lng;
      cacheUpdates.lat = lat;
      cacheUpdates.lng = lng;
    }
    if (breed !== undefined) {
      const cleanBreed = String(breed).trim().slice(0, 80);
      updates.breed = cleanBreed || null;
      cacheUpdates.breed = cleanBreed || undefined;
    }
    if (color !== undefined) {
      const cleanColor = String(color).trim().slice(0, 80);
      updates.color = cleanColor || null;
      cacheUpdates.color = cleanColor || undefined;
    }
    if (age !== undefined) {
      const cleanAge = String(age).trim().slice(0, 40);
      updates.age = cleanAge || null;
      cacheUpdates.age = cleanAge || undefined;
    }
    if (sex !== undefined) {
      const cleanSex = isSex(sex.trim()) ? sex.trim() : "უცნობი";
      updates.sex = cleanSex;
      cacheUpdates.sex = cleanSex as PetSex;
    }
    if (hasCollar !== undefined) {
      const cleanCollar = isTri(hasCollar.trim()) ? hasCollar.trim() : "უცნობი";
      updates.has_collar = cleanCollar;
      cacheUpdates.hasCollar = cleanCollar as TriState;
    }
    if (hasChip !== undefined) {
      const cleanChip = isTri(hasChip.trim()) ? hasChip.trim() : "უცნობი";
      updates.has_chip = cleanChip;
      cacheUpdates.hasChip = cleanChip as TriState;
    }
    if (eventDate !== undefined) {
      const cleanEventDate = String(eventDate).trim().slice(0, 20);
      updates.event_date = cleanEventDate || null;
      cacheUpdates.eventDate = cleanEventDate || undefined;
    }

    // 4. Photo Management (max 3 photos total, min 1 photo required)
    if (photoEditRequested) {
      const existingUrls = Array.isArray(row.photo_urls) ? row.photo_urls : [];
      const existingSet = new Set(existingUrls);
      // Only allow keeping URLs that actually belonged to this listing
      const validKept = keptPhotoUrls.filter((u) => existingSet.has(u)).slice(0, 3);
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

      const finalMainIdx = Math.min(
        Math.max(
          0,
          Number.isFinite(requestedMainPhotoIndex)
            ? Number(requestedMainPhotoIndex)
            : row.main_photo_index ?? 0,
        ),
        finalPhotoUrls.length - 1,
      );

      // Determine cover icon URL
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

      // Queue any removed photos for R2 deletion
      const finalSet = new Set(finalPhotoUrls);
      for (const oldUrl of existingUrls) {
        if (!finalSet.has(oldUrl)) {
          urlsToDeleteFromR2.push(oldUrl);
        }
      }

      updates.photo_urls = finalPhotoUrls;
      updates.main_photo_index = finalMainIdx;
      updates.photo_icon_url = nextIconUrl;
      cacheUpdates.photoUrls = finalPhotoUrls;
      cacheUpdates.mainPhotoIndex = finalMainIdx;
      cacheUpdates.photoIconUrl = nextIconUrl;
    }

    // 5. Optional Video Removal
    if (removeVideo && row.video_url) {
      urlsToDeleteFromR2.push(row.video_url);
      updates.video_url = null;
      cacheUpdates.videoUrl = undefined;
    }

    if (refreshDate) {
      updates.created_at = nowIso;
      updates.status = "active";
      cacheUpdates.createdAt = nowIso;
      cacheUpdates.status = "active";
    }
    updates.updated_at = nowIso;

    const { data: updatedRow, error: updateError } = await supabaseAdmin
      .from("listings")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    // Clean up removed media objects from Cloudflare R2 asynchronously
    if (urlsToDeleteFromR2.length > 0) {
      await Promise.allSettled(
        urlsToDeleteFromR2.map((u) => deleteMediaObjectByUrl(u)),
      );
    }

    // Keep cache / local sync in step
    await updateUserListing(id, cacheUpdates);
    try {
      revalidatePath("/");
      revalidatePath("/dzieba");
      revalidatePath(`/gancxadeba/${encodeURIComponent(id)}`);
    } catch {
      // ignore
    }

    const listing = updatedRow
      ? dbRowToPetListing(updatedRow as DbListingRow)
      : undefined;

    const ua = request.headers.get("user-agent") || "";
    const parsedUa = parseUaSimple(ua);
    const geo = extractGeoFromRequest(request);
    after(async () => {
      try {
        await recordUserTelemetryEvent({
          userId: user.id,
          ip: clientIp,
          city: geo.city,
          country: geo.country,
          action: "edit_listing",
          page: "/profile",
          deviceType: parsedUa.deviceType,
          os: parsedUa.os,
          browser: parsedUa.browser,
          userAgent: ua,
          details: `რედაქტირება (${id})`,
        });
      } catch {
        // non-blocking
      }
    });

    return NextResponse.json({
      ok: true,
      message: "განცხადება წარმატებით განახლდა",
      listing,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * DELETE /api/listings/user
 * Safely delete listing & clean up all associated Cloudflare R2 media objects.
 */
export async function DELETE(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  const clientIp = extractClientIp(request);
  const adminConfig = await getAdminConfig();
  if (isIpBlocked(clientIp, adminConfig) || isEmailBlocked(user.email, adminConfig)) {
    return NextResponse.json(
      { error: "თქვენი წვდომა შეზღუდულია ადმინისტრაციის მიერ." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const { id } = body || {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { error: "განცხადების ID სავალდებულოა" },
        { status: 400 },
      );
    }

    // 1. Verify ownership & fetch media URLs for R2 cleanup
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("listings")
      .select("id, user_id, photo_urls, photo_icon_url, video_url")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json(
        { error: "განცხადება ვერ მოიძებნა" },
        { status: 404 },
      );
    }

    if (existing.user_id !== user.id) {
      return NextResponse.json(
        { error: "თქვენ არ გაქვთ ამ განცხადების წაშლის უფლება" },
        { status: 403 },
      );
    }

    // 2. Delete from Supabase
    const { error: deleteError } = await supabaseAdmin
      .from("listings")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    // 3. Clean up all associated media from Cloudflare R2
    const mediaUrls = new Set<string>();
    if (Array.isArray(existing.photo_urls)) {
      for (const u of existing.photo_urls) {
        if (typeof u === "string" && u) mediaUrls.add(u);
      }
    }
    if (typeof existing.photo_icon_url === "string" && existing.photo_icon_url) {
      mediaUrls.add(existing.photo_icon_url);
    }
    if (typeof existing.video_url === "string" && existing.video_url) {
      mediaUrls.add(existing.video_url);
    }
    if (mediaUrls.size > 0) {
      await Promise.allSettled(
        Array.from(mediaUrls).map((u) => deleteMediaObjectByUrl(u)),
      );
    }

    // 4. Sync memory / file cache
    await deleteUserListing(id);
    try {
      revalidatePath("/");
      revalidatePath("/dzieba");
      revalidatePath(`/gancxadeba/${encodeURIComponent(id)}`);
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      message: "განცხადება წარმატებით წაიშალა",
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
