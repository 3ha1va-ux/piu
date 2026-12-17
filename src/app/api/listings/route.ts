import { after, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type {
  AnimalType,
  CreateListingPayload,
  ListingTone,
  PetSex,
  TriState,
} from "@/data/listings-types";
import { queryListings } from "@/lib/listingsQuery";
import { parseFreshTimestamp } from "@/lib/listingsFreshness";
import {
  createUserListing,
  newListingId,
  MAX_PHOTO_UPLOAD_BYTES,
  saveListingPhotos,
  saveListingVideo,
} from "@/lib/userListingsStore";
import { supabaseAdmin } from "@/lib/supabase";
import { getR2PublicBaseUrl } from "@/lib/mediaStorage";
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

const TONES: ListingTone[] = ["lost", "gift", "found"];
const ANIMALS: AnimalType[] = ["ძაღლი", "კატა"];
const SEXES: PetSex[] = ["მამალი", "მდედრი", "უცნობი"];
const TRI: TriState[] = ["კი", "არა", "უცნობი"];

function parseList<T extends string>(raw: string | null, allowed: T[]): T[] {
  if (!raw) return [...allowed];
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as T[];
  const filtered = parts.filter((p) => allowed.includes(p));
  return filtered.length > 0 ? filtered : [...allowed];
}

function isTone(v: string): v is ListingTone {
  return TONES.includes(v as ListingTone);
}

function isAnimal(v: string): v is AnimalType {
  return ANIMALS.includes(v as AnimalType);
}

function isSex(v: string): v is PetSex {
  return SEXES.includes(v as PetSex);
}

function isTri(v: string): v is TriState {
  return TRI.includes(v as TriState);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const west = Number(searchParams.get("west"));
    const south = Number(searchParams.get("south"));
    const east = Number(searchParams.get("east"));
    const north = Number(searchParams.get("north"));
    const zoom = Number(searchParams.get("zoom") ?? "7");

    if (![west, south, east, north, zoom].every((n) => Number.isFinite(n))) {
      return NextResponse.json({ error: "Invalid bbox/zoom" }, { status: 400 });
    }

    const tones = parseList<ListingTone>(searchParams.get("tones"), TONES);
    const animals = parseList<AnimalType>(searchParams.get("animals"), ANIMALS);
    const minFreshTs = parseFreshTimestamp(searchParams.get("_t"));

    const result = await queryListings({
      bbox: { west, south, east, north },
      zoom,
      tones,
      animals,
      minFreshTs,
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": minFreshTs
          ? "private, no-store"
          : "public, s-maxage=30, stale-while-revalidate=120",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("GET /api/listings error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let authedUserId: string | undefined;
  let authedUserEmail: string | undefined;
  const clientIp = extractClientIp(request);
  const ua = request.headers.get("user-agent") || "";
  const parsedUa = parseUaSimple(ua);
  const geo = extractGeoFromRequest(request);

  const logSubmitFailure = (message: string, status: number) => {
    after(async () => {
      try {
        await recordFailureEvent({
          context: "listing_submit",
          message,
          status,
          page: "/gancxadeba",
          ip: clientIp,
          city: geo.city,
          country: geo.country,
          deviceType: parsedUa.deviceType,
          browser: parsedUa.browser,
          os: parsedUa.os,
          userId: authedUserId,
          userEmail: authedUserEmail,
        });
        if (authedUserId) {
          await recordUserTelemetryEvent({
            userId: authedUserId,
            ip: clientIp,
            city: geo.city,
            country: geo.country,
            action: "error",
            page: "/gancxadeba",
            deviceType: parsedUa.deviceType,
            os: parsedUa.os,
            browser: parsedUa.browser,
            userAgent: ua,
            details: `[listing_submit ${status}] ${message.slice(0, 160)}`,
          });
        }
      } catch {
        // non-blocking
      }
    });
  };

  try {
    const form = await request.formData();

    const toneRaw = String(form.get("tone") ?? "");
    const animalRaw = String(form.get("animal") ?? "");
    const name = String(form.get("name") ?? "").trim();
    const place = String(form.get("place") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const color = String(form.get("color") ?? "").trim();
    const breed = String(form.get("breed") ?? "").trim();
    const age = String(form.get("age") ?? "").trim();
    const reward = String(form.get("reward") ?? "").trim();
    const eventDate = String(form.get("eventDate") ?? "").trim();
    const contactPhone = String(form.get("contactPhone") ?? "").trim();
    const contactName = String(form.get("contactName") ?? "").trim();
    const contactSocial = String(form.get("contactSocial") ?? "").trim();
    const sexRaw = String(form.get("sex") ?? "").trim();
    const collarRaw = String(form.get("hasCollar") ?? "").trim();
    const chipRaw = String(form.get("hasChip") ?? "").trim();
    const lat = Number(form.get("lat"));
    const lng = Number(form.get("lng"));

    const authHeader = request.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!token) {
      return NextResponse.json(
        { error: "განცხადების განსათავსებად საჭიროა ავტორიზაცია." },
        { status: 401 },
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return NextResponse.json(
        { error: "სესია ვადაგასულია. გთხოვთ თავიდან შეხვიდეთ." },
        { status: 401 },
      );
    }

    const userId = user.id;
    authedUserId = user.id;
    authedUserEmail = user.email || undefined;

    // Enforce Admin IP / Email blocklist
    const adminConfig = await getAdminConfig();
    if (isIpBlocked(clientIp, adminConfig) || isEmailBlocked(user.email, adminConfig)) {
      return NextResponse.json(
        { error: "თქვენი წვდომა შეზღუდულია ადმინისტრაციის მიერ." },
        { status: 403 },
      );
    }

    // Anti-Spam Limit: max 3 active listings total per user
    try {
      const { count } = await supabaseAdmin
        .from("listings")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("status", "active");

      if (count !== null && count >= 3) {
        logSubmitFailure("მაქს. 3 აქტიური განცხადების ლიმიტი ამოწურულია", 429);
        return NextResponse.json(
          {
            error:
              "ერთ მომხმარებელს შეუძლია მაქსიმუმ 3 აქტიური განცხადების განთავსება. ახლის დასამატებლად დაასრულეთ ან წაშალეთ ძველი განცხადება პირად კაბინეტში.",
          },
          { status: 429 },
        );
      }
    } catch (limitErr) {
      console.warn("Active listings limit check warning:", limitErr);
    }

    if (!isTone(toneRaw)) {
      return NextResponse.json({ error: "აირჩიე სტატუსი" }, { status: 400 });
    }
    if (!isAnimal(animalRaw)) {
      return NextResponse.json({ error: "აირჩიე სახეობა" }, { status: 400 });
    }
    if (!place) {
      return NextResponse.json(
        { error: "მიუთითე ადგილი / ქალაქი" },
        { status: 400 },
      );
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json(
        { error: "მონიშნე ადგილი რუკაზე" },
        { status: 400 },
      );
    }
    if (lat < 40.6 || lat > 43.9 || lng < 39.2 || lng > 47.2) {
      return NextResponse.json(
        { error: "ადგილი უნდა იყოს საქართველოში" },
        { status: 400 },
      );
    }
    if (toneRaw === "gift" && !name) {
      return NextResponse.json(
        { error: "მიუთითე ცხოველის სახელი" },
        { status: 400 },
      );
    }
    if (toneRaw === "lost" && !eventDate) {
      return NextResponse.json(
        { error: "მიუთითე დაკარგვის თარიღი" },
        { status: 400 },
      );
    }
    if (!contactPhone || contactPhone.replace(/\D/g, "").length < 9) {
      return NextResponse.json(
        { error: "მიუთითე სწორი ტელეფონის ნომერი" },
        { status: 400 },
      );
    }

    const photos = form
      .getAll("photos")
      .filter(
        (v): v is File =>
          v instanceof File &&
          v.size > 0 &&
          v.size <= MAX_PHOTO_UPLOAD_BYTES,
      )
      .slice(0, 3);

    if (photos.length === 0) {
      logSubmitFailure("ფოტო არ იყო მიმაგრებული ან >12MB", 400);
      return NextResponse.json(
        { error: "ატვირთე მინიმუმ ერთი ფოტო (მაქს. 12MB თითო)" },
        { status: 400 },
      );
    }

    const mainPhotoIndex = Math.min(
      Math.max(0, Number(form.get("mainPhotoIndex") ?? 0) || 0),
      photos.length - 1,
    );

    const rawVideoUrl = String(form.get("videoUrl") ?? "").trim();
    const r2Base = getR2PublicBaseUrl();
    let preuploadedVideoUrl: string | null = null;
    if (rawVideoUrl) {
      const expectedPrefix = r2Base ? `${r2Base}/videos/${userId}/` : null;
      if (expectedPrefix && rawVideoUrl.startsWith(expectedPrefix)) {
        preuploadedVideoUrl = rawVideoUrl;
      } else {
        return NextResponse.json(
          { error: "ვიდეოს ბმული არავალიდურია." },
          { status: 400 },
        );
      }
    }

    const videoRaw = form.get("video");
    const video =
      !preuploadedVideoUrl && videoRaw instanceof File && videoRaw.size > 0
        ? videoRaw
        : null;
    if (video && video.size > 20_000_000) {
      return NextResponse.json(
        { error: "ვიდეო მაქსიმუმ 20MB უნდა იყოს" },
        { status: 400 },
      );
    }

    const payload: CreateListingPayload = {
      tone: toneRaw,
      animal: animalRaw,
      name: (name || "უცნობი").slice(0, 80),
      place: place.slice(0, 140),
      lat,
      lng,
      description: description ? description.slice(0, 2000) : undefined,
      color: color ? color.slice(0, 80) : undefined,
      breed: breed ? breed.slice(0, 80) : undefined,
      age: age ? age.slice(0, 40) : undefined,
      reward: reward ? reward.slice(0, 80) : undefined,
      eventDate: eventDate ? eventDate.slice(0, 20) : undefined,
      contactPhone: contactPhone.slice(0, 40),
      contactName: contactName ? contactName.slice(0, 60) : undefined,
      contactSocial: contactSocial ? contactSocial.slice(0, 120) : undefined,
      sex: isSex(sexRaw) ? sexRaw : undefined,
      hasCollar: isTri(collarRaw) ? collarRaw : undefined,
      hasChip: isTri(chipRaw) ? chipRaw : undefined,
    };

    const listingId = newListingId({
      tone: payload.tone,
      animal: payload.animal,
      name: payload.name,
    });
    const savedPhotos = await saveListingPhotos(
      listingId,
      photos,
      mainPhotoIndex,
    );
    if (!savedPhotos || savedPhotos.photoUrls.length === 0) {
      logSubmitFailure("ფოტოს სერვერული დამუშავება/ატვირთვა ვერ მოხერხდა", 400);
      return NextResponse.json(
        { error: "ფოტოს ატვირთვა ვერ მოხერხდა" },
        { status: 400 },
      );
    }
    const videoUrl =
      preuploadedVideoUrl ?? (await saveListingVideo(listingId, video));

    const listing = await createUserListing(
      payload,
      savedPhotos,
      listingId,
      videoUrl,
      userId,
    );

    // Ensure the new listing appears immediately on map, search, sitemap & detail page
    try {
      revalidatePath("/");
      revalidatePath("/dzieba");
      revalidatePath("/sitemap.xml");
      revalidatePath(`/gancxadeba/${encodeURIComponent(listing.id)}`);
    } catch {
      // ignore
    }

    // Record server-side IP, GeoIP, and UA reliably after sending response
    after(async () => {
      try {
        await recordUserTelemetryEvent({
          userId,
          ip: clientIp,
          city: geo.city,
          country: geo.country,
          action: "create_listing",
          page: "/gancxadeba",
          deviceType: parsedUa.deviceType,
          os: parsedUa.os,
          browser: parsedUa.browser,
          userAgent: ua,
          details: `${payload.name} (${listing.id})`,
        });
      } catch {
        // non-blocking
      }
    });

    return NextResponse.json({ listing }, { status: 201 });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("POST /api/listings unhandled error:", errMsg);
    logSubmitFailure(errMsg || "უცნობი სერვერის შეცდომა", 500);
    return NextResponse.json(
      { error: "განცხადების შენახვა ვერ მოხერხდა" },
      { status: 500 },
    );
  }
}
