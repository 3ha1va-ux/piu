"use client";

import { useCallback, useEffect, useState } from "react";
import type { AnimalType, ListingTone, PetListing } from "@/data/listings-types";
import { listingIconUrl } from "@/lib/listingMedia";

const STORAGE_KEY = "piu_favorites_v1";
const SYNC_EVENT = "piu-favorites-change";
const MAX_FAVORITES = 50;

export type FavoriteItem = {
  id: string;
  name: string;
  place: string;
  animal: AnimalType;
  tone: ListingTone;
  iconUrl?: string;
  status?: string;
  savedAt: number;
};

function readFavorites(): FavoriteItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is FavoriteItem =>
        Boolean(x) &&
        typeof x === "object" &&
        typeof (x as FavoriteItem).id === "string" &&
        typeof (x as FavoriteItem).name === "string",
    );
  } catch {
    return [];
  }
}

function writeFavorites(items: FavoriteItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_FAVORITES)),
    );
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  } catch {
    // ignore quota / restricted storage
  }
}

export function listingToFavorite(listing: PetListing): FavoriteItem {
  return {
    id: listing.id,
    name: listing.name || "უცნობი",
    place: listing.place || "",
    animal: listing.animal,
    tone: listing.tone,
    iconUrl: listingIconUrl(listing) || undefined,
    status: listing.status || "active",
    savedAt: Date.now(),
  };
}

export function useFavorites() {
  const [items, setItems] = useState<FavoriteItem[]>([]);

  useEffect(() => {
    const sync = () => setItems(readFavorites());
    sync();
    window.addEventListener(SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const isFavorite = useCallback(
    (id: string) => items.some((item) => item.id === id),
    [items],
  );

  const toggleFavorite = useCallback((listing: PetListing) => {
    const current = readFavorites();
    const exists = current.some((item) => item.id === listing.id);
    const next = exists
      ? current.filter((item) => item.id !== listing.id)
      : [listingToFavorite(listing), ...current].slice(0, MAX_FAVORITES);
    writeFavorites(next);
    setItems(next);
    return !exists;
  }, []);

  const removeFavorite = useCallback((id: string) => {
    const current = readFavorites();
    const next = current.filter((item) => item.id !== id);
    writeFavorites(next);
    setItems(next);
  }, []);

  const updateFavoriteStatuses = useCallback(
    (updates: Map<string, { status?: string; deleted?: boolean; name?: string; place?: string; iconUrl?: string }>) => {
      if (updates.size === 0) return;
      const current = readFavorites();
      let changed = false;
      const next: FavoriteItem[] = [];
      for (const item of current) {
        const upd = updates.get(item.id);
        if (!upd) {
          next.push(item);
          continue;
        }
        if (upd.deleted) {
          changed = true;
          continue;
        }
        const updatedItem: FavoriteItem = {
          ...item,
          status: upd.status ?? item.status,
          name: upd.name ?? item.name,
          place: upd.place ?? item.place,
          iconUrl: upd.iconUrl ?? item.iconUrl,
        };
        if (
          updatedItem.status !== item.status ||
          updatedItem.name !== item.name ||
          updatedItem.place !== item.place ||
          updatedItem.iconUrl !== item.iconUrl
        ) {
          changed = true;
        }
        next.push(updatedItem);
      }
      if (changed) {
        writeFavorites(next);
        setItems(next);
      }
    },
    [],
  );

  return {
    items,
    count: items.length,
    isFavorite,
    toggleFavorite,
    removeFavorite,
    updateFavoriteStatuses,
  };
}
