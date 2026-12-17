import "server-only";

import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
} from "fs";
import path from "path";
import type {
  CreateListingPayload,
  ListingKind,
  ListingTone,
  PetListing,
} from "@/data/listings-types";
import { TONE_LABELS } from "@/lib/markerStyles";
import { petListings } from "@/data/listings-data";
import { generateListingSlugId } from "@/lib/listingId";
import {
  isR2Enabled,
  readJsonFromR2,
  storeMediaObject,
  writeJsonToR2,
} from "@/lib/mediaStorage";

const DEMO_ID_SET = new Set(petListings.map((item) => item.id));

export function isDemoListingId(id: string): boolean {
  return DEMO_ID_SET.has(id);
}
import {
  supabaseAdmin,
  dbRowToPetListing,
  petListingToDbRow,
  type DbListingRow,
} from "@/lib/supabase";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "user-listings.json");
const STORE_TMP = path.join(DATA_DIR, "user-listings.json.tmp");
const VIEWS_STORE_PATH = path.join(DATA_DIR, "listing-views.json");
const R2_LISTINGS_KEY = "data/user-listings.json";
const R2_VIEWS_KEY = "data/listing-views.json";

function kindFromTone(tone: ListingTone): ListingKind {
  return TONE_LABELS[tone] as ListingKind;
}

function ensureDataDir() {
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // Read-only filesystem in serverless environments (Netlify/AWS Lambda)
  }
}

function readLocalFile(): PetListing[] {
  try {
    ensureDataDir();
    if (!existsSync(STORE_PATH)) return [];
    const raw = readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as PetListing[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFile(listings: PetListing[]) {
  try {
    ensureDataDir();
    // Atomic replace avoids torn reads when two writes overlap on disk.
    writeFileSync(STORE_TMP, JSON.stringify(listings, null, 2), "utf8");
    renameSync(STORE_TMP, STORE_PATH);
  } catch {
    // Ignore writes on read-only serverless filesystem
  }
}

/** In-process mutex so concurrent creates don't clobber each other. */
let writeChain: Promise<void> = Promise.resolve();

function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const MEMORY_CACHE_TTL_MS = 30_000;
const MIN_FORCED_HYDRATE_INTERVAL_MS = 1_000;
let memoryCache: PetListing[] | null = null;
let memoryCacheFetchedAt = 0;
let lastForcedHydrateAt = 0;
let hydratePromise: Promise<PetListing[]> | null = null;
let hydrateStartedAt = 0;

function dedupeListings(listings: PetListing[]): PetListing[] {
  const seen = new Set<string>();
  const result: PetListing[] = [];
  for (const item of listings) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

async function hydrate(): Promise<PetListing[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from("listings")
      .select("*")
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      const list = dedupeListings((data as DbListingRow[]).map(dbRowToPetListing));
      memoryCache = list;
      memoryCacheFetchedAt = Date.now();
      return list;
    }
  } catch (err) {
    console.warn("Supabase fetch failed, trying local fallback:", err);
  }

  if (isR2Enabled()) {
    const remote = await readJsonFromR2<PetListing[]>(R2_LISTINGS_KEY);
    if (Array.isArray(remote)) {
      const deduped = dedupeListings(remote);
      memoryCache = deduped;
      memoryCacheFetchedAt = Date.now();
      try {
        writeLocalFile(deduped);
      } catch {
        /* ephemeral FS may be read-only on serverless */
      }
      return deduped;
    }
  }
  const local = dedupeListings(readLocalFile());
  memoryCache = local;
  memoryCacheFetchedAt = Date.now();
  return local;
}

export function invalidateUserListingsCache(): void {
  memoryCache = null;
  memoryCacheFetchedAt = 0;
}

export async function readUserListings(
  minFreshTs?: number,
): Promise<PetListing[]> {
  const now = Date.now();
  const cacheStillFresh =
    memoryCache !== null && now - memoryCacheFetchedAt < MEMORY_CACHE_TTL_MS;
  const needsFreshForMutation =
    typeof minFreshTs === "number" &&
    memoryCacheFetchedAt < minFreshTs &&
    now - lastForcedHydrateAt >= MIN_FORCED_HYDRATE_INTERVAL_MS;

  if (cacheStillFresh && !needsFreshForMutation) {
    return memoryCache!;
  }

  if (needsFreshForMutation) {
    lastForcedHydrateAt = now;
    if (hydratePromise && hydrateStartedAt < minFreshTs!) {
      hydratePromise = null;
    }
  }

  if (!hydratePromise) {
    hydrateStartedAt = Date.now();
    const pending = hydrate();
    hydratePromise = pending;
    try {
      return await pending;
    } finally {
      if (hydratePromise === pending) {
        hydratePromise = null;
      }
    }
  }

  return await hydratePromise;
}

async function persistListings(listings: PetListing[]): Promise<void> {
  const deduped = dedupeListings(listings);
  memoryCache = deduped;
  memoryCacheFetchedAt = Date.now();
  try {
    writeLocalFile(deduped);
  } catch {
    /* ignore on read-only FS */
  }
  if (isR2Enabled()) {
    await writeJsonToR2(R2_LISTINGS_KEY, deduped);
  }
}

function extensionFor(type: string, fallback: string): string {
  if (type.includes("png")) return "png";
  if (type.includes("webp")) return "webp";
  if (type.includes("gif")) return "gif";
  if (type.includes("mp4")) return "mp4";
  if (type.includes("webm")) return "webm";
  if (type.includes("quicktime")) return "mov";
  return fallback;
}

export const MAX_PHOTO_UPLOAD_BYTES = 12_000_000;

export async function saveListingPhotos(
  listingId: string,
  files: File[],
  mainPhotoIndex = 0,
) {
  const { processAndStoreListingPhotos } = await import("@/lib/processListingPhotos");
  return processAndStoreListingPhotos(listingId, files, mainPhotoIndex);
}

export async function saveListingVideo(
  listingId: string,
  file: File | null,
): Promise<string | undefined> {
  if (!file || file.size <= 0) return undefined;
  const isVideoMime = file.type.startsWith("video/");
  const isVideoExt = /\.(mp4|mov|webm|m4v|3gp)$/i.test(file.name || "");
  if (!isVideoMime && !isVideoExt) return undefined;
  if (file.size > 20_000_000) return undefined;

  const nameLower = (file.name || "").toLowerCase();
  const ext = isVideoMime
    ? extensionFor(file.type, "mp4")
    : nameLower.endsWith(".mov")
    ? "mov"
    : nameLower.endsWith(".webm")
    ? "webm"
    : "mp4";
  const contentType = isVideoMime
    ? file.type
    : ext === "mov"
    ? "video/quicktime"
    : ext === "webm"
    ? "video/webm"
    : "video/mp4";
  const key = `uploads/${listingId}-video.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const stored = await storeMediaObject({
    key,
    body: buffer,
    contentType,
  });
  return stored.url;
}

export function newListingId(params?: {
  tone?: ListingTone;
  animal?: CreateListingPayload["animal"];
  name?: string;
}): string {
  return generateListingSlugId(params);
}

export async function createUserListing(
  payload: CreateListingPayload,
  photos: {
    photoUrls: string[];
    photoIconUrl?: string;
    mainPhotoIndex?: number;
  },
  id = newListingId({
    tone: payload.tone,
    animal: payload.animal,
    name: payload.name,
  }),
  videoUrl?: string,
  userId?: string | null,
): Promise<PetListing> {
  const listing: PetListing = {
    id,
    kind: kindFromTone(payload.tone),
    animal: payload.animal,
    name:
      payload.name.trim() ||
      (payload.tone === "found" || payload.tone === "lost" ? "უცნობი" : ""),
    place: payload.place.trim(),
    tone: payload.tone,
    lat: payload.lat,
    lng: payload.lng,
    description: payload.description?.trim() || undefined,
    photoUrls: photos.photoUrls.length > 0 ? photos.photoUrls : undefined,
    photoIconUrl: photos.photoIconUrl,
    mainPhotoIndex: photos.mainPhotoIndex ?? 0,
    videoUrl,
    sex: payload.sex,
    color: payload.color?.trim() || undefined,
    breed: payload.breed?.trim() || undefined,
    age: payload.age?.trim() || undefined,
    hasCollar: payload.hasCollar,
    hasChip: payload.hasChip,
    reward: payload.reward?.trim() || undefined,
    eventDate: payload.eventDate || undefined,
    contactPhone: payload.contactPhone.trim(),
    contactName: payload.contactName?.trim() || undefined,
    contactSocial: payload.contactSocial?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  return withWriteLock(async () => {
    // 1. Persist to Supabase Postgres (must succeed — never silently fake 201!)
    const dbRow = petListingToDbRow(listing, userId);
    const { error } = await supabaseAdmin.from("listings").insert([dbRow]);
    if (error) {
      console.error("Supabase insert error:", error);
      throw new Error(`ბაზაში შენახვა ვერ მოხერხდა: ${error.message}`);
    }

    // 2. Persist to local cache / backup (dedupe because readUserListings may
    // hydrate from Supabase which already contains the newly inserted row!)
    const all = await readUserListings();
    const next = [listing, ...all.filter((item) => item.id !== listing.id)];
    await persistListings(next);
    return listing;
  });
}

export async function deleteUserListing(id: string): Promise<boolean> {
  return withWriteLock(async () => {
    let deletedInDb = false;
    try {
      const { data, error } = await supabaseAdmin
        .from("listings")
        .delete()
        .eq("id", id)
        .select("id");
      if (!error && Array.isArray(data) && data.length > 0) {
        deletedInDb = true;
      }
    } catch (err) {
      console.error("Supabase delete error:", err);
    }

    const all = await readUserListings();
    const index = all.findIndex((item) => item.id === id);
    if (index === -1) return deletedInDb;
    const next = all.filter((item) => item.id !== id);
    await persistListings(next);
    return true;
  });
}

export async function updateUserListing(
  id: string,
  updates: Partial<PetListing>,
): Promise<PetListing | null> {
  return withWriteLock(async () => {
    try {
      const dbUpdates: Record<string, unknown> = {};
      if (updates.name !== undefined) dbUpdates.name = updates.name;
      if (updates.place !== undefined) dbUpdates.place = updates.place;
      if (updates.description !== undefined) dbUpdates.description = updates.description;
      if (updates.status !== undefined) dbUpdates.status = updates.status;
      if (updates.color !== undefined) dbUpdates.color = updates.color;
      if (updates.breed !== undefined) dbUpdates.breed = updates.breed;
      if (updates.age !== undefined) dbUpdates.age = updates.age;
      if (updates.reward !== undefined) dbUpdates.reward = updates.reward;
      if (updates.contactPhone !== undefined) dbUpdates.contact_phone = updates.contactPhone;
      if (updates.contactName !== undefined) dbUpdates.contact_name = updates.contactName;
      if (updates.contactSocial !== undefined) dbUpdates.contact_social = updates.contactSocial;
      dbUpdates.updated_at = new Date().toISOString();

      await supabaseAdmin.from("listings").update(dbUpdates).eq("id", id);
    } catch (err) {
      console.error("Supabase update error:", err);
    }

    const all = await readUserListings();
    const index = all.findIndex((item) => item.id === id);
    if (index === -1) {
      // If was previously resolved and is now reactivated, fetch from Supabase
      if (updates.status === "active") {
        const { data } = await supabaseAdmin
          .from("listings")
          .select("*")
          .eq("id", id)
          .single();
        if (data) {
          const reactivated = dbRowToPetListing(data as DbListingRow);
          const next = [
            reactivated,
            ...all.filter((item) => item.id !== reactivated.id),
          ];
          await persistListings(next);
          return reactivated;
        }
      }
      return null;
    }

    const updated: PetListing = { ...all[index], ...updates };
    let next: PetListing[];
    if (updates.status && updates.status !== "active") {
      // Non-active listings (resolved/adopted) are excluded from the active map cache
      next = all.filter((item) => item.id !== id);
    } else {
      next = [...all];
      next[index] = updated;
    }

    await persistListings(next);
    return updated;
  });
}

const VIEWS_CACHE_TTL_MS = 15_000;
let inMemoryViews: Record<string, number> | null = null;
let viewsFetchedAt = 0;
let viewsWriteChain: Promise<void> = Promise.resolve();

function withViewsLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = viewsWriteChain.then(fn, fn);
  viewsWriteChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function readLocalViewsMap(): Record<string, number> {
  try {
    ensureDataDir();
    if (existsSync(VIEWS_STORE_PATH)) {
      const raw = readFileSync(VIEWS_STORE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, number>;
      }
    }
  } catch {
    // ignore read-only / missing file
  }
  return {};
}

function writeLocalViewsMap(map: Record<string, number>) {
  try {
    ensureDataDir();
    writeFileSync(VIEWS_STORE_PATH, JSON.stringify(map, null, 2), "utf8");
  } catch {
    // ignore read-only FS on serverless
  }
}

export async function loadListingViewsMap(
  forceFresh = false,
): Promise<Record<string, number>> {
  if (
    !forceFresh &&
    inMemoryViews !== null &&
    Date.now() - viewsFetchedAt < VIEWS_CACHE_TTL_MS
  ) {
    return inMemoryViews;
  }

  if (isR2Enabled()) {
    const remote = await readJsonFromR2<Record<string, number>>(R2_VIEWS_KEY);
    if (remote && typeof remote === "object" && !Array.isArray(remote)) {
      inMemoryViews = remote;
      viewsFetchedAt = Date.now();
      return remote;
    }
  }

  const local = readLocalViewsMap();
  inMemoryViews = local;
  viewsFetchedAt = Date.now();
  return local;
}

async function persistViewsMap(map: Record<string, number>): Promise<void> {
  inMemoryViews = map;
  viewsFetchedAt = Date.now();
  writeLocalViewsMap(map);
  if (isR2Enabled()) {
    await writeJsonToR2(R2_VIEWS_KEY, map);
  }
}

export async function incrementListingViews(id: string): Promise<number> {
  return withViewsLock(async () => {
    // For real Supabase user listings (any non-demo ID), verify existence first
    // so bogus/random IDs never bloat storage or trigger pointless writes.
    if (!isDemoListingId(id)) {
      try {
        const { data, error } = await supabaseAdmin
          .from("listings")
          .select("*")
          .eq("id", id)
          .maybeSingle();

        if (error || !data) {
          return 0;
        }

        const row = data as DbListingRow;
        const map = { ...(await loadListingViewsMap(true)) };
        const dbCurrent =
          typeof row.views === "number" && Number.isFinite(row.views)
            ? row.views
            : 0;
        const storedCurrent = Number(map[id]) || 0;
        const nextViews = Math.max(dbCurrent, storedCurrent) + 1;

        // Persist views column only if it exists in Supabase schema
        if ("views" in row) {
          try {
            await supabaseAdmin
              .from("listings")
              .update({ views: nextViews })
              .eq("id", id);
          } catch {
            // ignore transient views update error
          }
        }

        map[id] = nextViews;
        await persistViewsMap(map);

        if (memoryCache) {
          const idx = memoryCache.findIndex((item) => item.id === id);
          if (idx !== -1) {
            memoryCache[idx].views = nextViews;
          }
        }

        return nextViews;
      } catch {
        return 0;
      }
    }

    const map = { ...(await loadListingViewsMap(true)) };
    const current = (Number(map[id]) || 0) + 1;
    map[id] = current;
    await persistViewsMap(map);
    return current;
  });
}

export function getListingViews(id: string): number {
  const map = inMemoryViews ?? readLocalViewsMap();
  return Number(map[id]) || 0;
}

