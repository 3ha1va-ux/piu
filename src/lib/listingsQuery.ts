import "server-only";

import { petListings } from "@/data/listings-data";
import type {
  AnimalType,
  ListingTone,
  ListingsQueryResult,
  MapBBox,
  PetListing,
} from "@/data/listings-types";
import { getAdminConfig } from "@/lib/adminConfigStore";
import { withDemoPhotosList } from "@/lib/demoPhotos";
import { readUserListings } from "@/lib/userListingsStore";

function inBBox(item: PetListing, bbox: MapBBox): boolean {
  return (
    item.lng >= bbox.west &&
    item.lng <= bbox.east &&
    item.lat >= bbox.south &&
    item.lat <= bbox.north
  );
}

function matchesFilters(
  item: PetListing,
  tones: ListingTone[],
  animals: AnimalType[],
  bbox: MapBBox,
): boolean {
  if (tones.length > 0 && !tones.includes(item.tone)) return false;
  if (animals.length > 0 && !animals.includes(item.animal)) return false;
  return inBBox(item, bbox);
}

export async function queryListings(params: {
  bbox: MapBBox;
  zoom: number;
  tones: ListingTone[];
  animals: AnimalType[];
  minFreshTs?: number;
}): Promise<ListingsQueryResult> {
  const { bbox, tones, animals, minFreshTs } = params;

  const [userListings, adminConfig] = await Promise.all([
    readUserListings(minFreshTs),
    getAdminConfig(minFreshTs ?? false),
  ]);

  const userMatched = userListings.filter(
    (item) =>
      item.status !== "hidden" && matchesFilters(item, tones, animals, bbox),
  );

  let demoMatched: PetListing[] = [];
  if (!adminConfig.hideDemoListings) {
    const hiddenSet =
      adminConfig.hiddenDemoIds.length > 0
        ? new Set(adminConfig.hiddenDemoIds)
        : null;
    demoMatched = petListings.filter(
      (item) =>
        (!hiddenSet || !hiddenSet.has(item.id)) &&
        matchesFilters(item, tones, animals, bbox),
    );
  }

  const seenIds = new Set<string>();
  const matched: PetListing[] = [];
  for (const item of [...userMatched, ...withDemoPhotosList(demoMatched)]) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    matched.push(item);
  }
  const totalMatched = matched.length;
  return {
    totalMatched,
    mode: "points",
    items: matched,
    clusters: [],
  };
}
