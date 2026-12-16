import "server-only";

import { cache } from "react";
import { petListings } from "@/data/listings-data";
import type { PetListing } from "@/data/listings-types";
import { getAdminConfig, isDemoListingHidden } from "@/lib/adminConfigStore";
import { withDemoPhotos } from "@/lib/demoPhotos";
import { readUserListings, isDemoListingId } from "@/lib/userListingsStore";
import {
  supabaseAdmin,
  dbRowToPetListing,
  type DbListingRow,
} from "@/lib/supabase";

/**
 * Memoized per-request so generateMetadata() + ListingDetailPage() only perform
 * a single lookup. Respects admin visibility controls (hidden demo & hidden
 * user listings return null/404 publicly), while resolved/adopted listings
 * continue showing their celebration banner.
 */
export const getListingById = cache(
  async (id: string, minFreshTs?: number): Promise<PetListing | null> => {
    const [users, adminConfig] = await Promise.all([
      readUserListings(minFreshTs),
      getAdminConfig(minFreshTs ?? false),
    ]);

    if (isDemoListingId(id)) {
      if (isDemoListingHidden(id, adminConfig)) return null;
      const demo = petListings.find((item) => item.id === id) ?? null;
      return demo ? withDemoPhotos(demo) : null;
    }

    let listing: PetListing | null =
      users.find((item) => item.id === id) ?? null;

    if (!listing) {
      try {
        const { data, error } = await supabaseAdmin
          .from("listings")
          .select("*")
          .eq("id", id)
          .single();
        if (!error && data) {
          listing = dbRowToPetListing(data as DbListingRow);
        }
      } catch {
        // ignore transient lookup failure
      }
    }

    if (!listing || listing.status === "hidden") return null;
    // Never inject fake demo fields/rewards onto real user listings
    return listing;
  },
);
