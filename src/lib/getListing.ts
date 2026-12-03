import "server-only";

import { cache } from "react";
import { petListings } from "@/data/listings-data";
import type { PetListing } from "@/data/listings-types";
import { withDemoPhotos } from "@/lib/demoPhotos";
import { readUserListings, isDemoListingId } from "@/lib/userListingsStore";
import {
  supabaseAdmin,
  dbRowToPetListing,
  type DbListingRow,
} from "@/lib/supabase";

/**
 * Memoized per-request so generateMetadata() + ListingDetailPage() only perform
 * a single lookup. Falls back to direct Supabase row lookup for user listings
 * so resolved/adopted listings show their celebration banner instead of 404,
 * and brand-new listings work immediately on any serverless container.
 */
export const getListingById = cache(
  async (id: string): Promise<PetListing | null> => {
    const users = await readUserListings();
    let listing: PetListing | null =
      users.find((item) => item.id === id) ??
      petListings.find((item) => item.id === id) ??
      null;

    if (!listing && !isDemoListingId(id)) {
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

    return listing ? withDemoPhotos(listing) : null;
  },
);
