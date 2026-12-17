"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type {
  AnimalType,
  ListingTone,
  ListingsQueryResult,
  MapBBox,
  PetListing,
  ServerCluster,
} from "@/data/listings-types";
import SearchConsole, {
  type PlaceSuggestion,
} from "@/components/SearchConsole";
import VirtualListingList from "@/components/VirtualListingList";
import FavoritesDrawer from "@/components/FavoritesDrawer";
import { ANIMAL_COLORS, TONE_COLORS } from "@/lib/markerStyles";
import { useFavorites } from "@/lib/favorites";
import type {
  FocusTarget,
  PlaceTarget,
  ViewportPayload,
} from "@/components/PetMap";
import { useUserAuth } from "@/lib/userAuthContext";
import { useI18n } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { getListingsFreshToken } from "@/lib/listingsFreshness";

const FOCUS_STORAGE_KEY = "ipove-map-focus";

/** Hard reset to default map view, filters, and selection. */
function resetToHome() {
  try {
    sessionStorage.removeItem(FOCUS_STORAGE_KEY);
    sessionStorage.removeItem("piu-map-camera");
  } catch {
    /* ignore */
  }
  const onHome =
    window.location.pathname === "/" &&
    window.location.search === "" &&
    window.location.hash === "";
  // Same URL does not reload by itself — force a full refresh.
  if (onHome) {
    window.location.reload();
    return;
  }
  window.location.href = "/";
}

const PetMap = dynamic(() => import("@/components/PetMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#d8e6df] text-moss">
      <p className="animate-pulse text-sm font-medium">რუკა იტვირთება…</p>
    </div>
  ),
});

const TONE_OPTIONS: { value: ListingTone; label: string }[] = [
  { value: "lost", label: "დაკარგული" },
  { value: "gift", label: "ჩუქდება" },
  { value: "found", label: "ნაპოვნი" },
];

const ANIMAL_OPTIONS: { value: AnimalType; label: string }[] = [
  { value: "ძაღლი", label: "ძაღლი" },
  { value: "კატა", label: "კატა" },
];

function toggleInList<T>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

function listingsUrl(
  bbox: MapBBox,
  zoom: number,
  tones: ListingTone[],
  animals: AnimalType[],
  freshToken: string | null,
): string {
  // Quantize bbox outward + zoom to half-steps so visitors on different screen
  // sizes share the same Vercel Edge CDN cache keys (99%+ cache hit rate).
  const step = zoom <= 9 ? 0.5 : zoom <= 12 ? 0.1 : 0.02;
  const snapDown = (v: number) => Number((Math.floor(v / step) * step).toFixed(4));
  const snapUp = (v: number) => Number((Math.ceil(v / step) * step).toFixed(4));
  const snappedZoom = Math.round(zoom * 2) / 2;

  const params = new URLSearchParams({
    west: String(snapDown(bbox.west)),
    south: String(snapDown(bbox.south)),
    east: String(snapUp(bbox.east)),
    north: String(snapUp(bbox.north)),
    zoom: String(snappedZoom),
    tones: [...tones].sort().join(","),
    animals: [...animals].sort().join(","),
  });
  if (freshToken) {
    params.set("_t", freshToken);
  }
  return `/api/listings?${params.toString()}`;
}

function FilterCheck({ on, color }: { on: boolean; color: string }) {
  return (
    <span
      className={`flex h-[1.15rem] w-[1.15rem] shrink-0 items-center justify-center rounded-[6px] border-2 transition ${
        on ? "border-transparent text-white" : "border-moss/25 bg-white"
      }`}
      style={on ? { backgroundColor: color } : undefined}
      aria-hidden
    >
      {on ? (
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
          <path
            d="M2.5 6.2 L5 8.7 L9.5 3.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
    </span>
  );
}

function getUserInitials(name?: string, email?: string): string {
  const source = (name || "").trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = [...parts[0]!][0] || "";
      const second = [...parts[1]!][0] || "";
      return `${first}${second}`.toUpperCase();
    }
    return ([...source][0] || "U").toUpperCase();
  }
  const emailChar = [...(email || "").trim()][0];
  return (emailChar || "U").toUpperCase();
}

function FilterFields({
  toneFilters,
  animalFilters,
  onTone,
  onAnimal,
  dense = false,
}: {
  toneFilters: ListingTone[];
  animalFilters: AnimalType[];
  onTone: (value: ListingTone) => void;
  onAnimal: (value: AnimalType) => void;
  dense?: boolean;
}) {
  const { t, toneLabel, animalLabel } = useI18n();

  return (
    <div className={dense ? "space-y-4" : "space-y-3"}>
      <fieldset>
        <legend className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
          {t.map.statusLabel}
        </legend>
        <ul className={`mt-1.5 ${dense ? "grid grid-cols-1 gap-2" : "flex flex-col gap-1"}`}>
          {TONE_OPTIONS.map(({ value }) => {
            const checked = toneFilters.includes(value);
            const color = TONE_COLORS[value].pin;
            return (
              <li key={value}>
                <button
                  type="button"
                  onClick={() => onTone(value)}
                  aria-pressed={checked}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[13.5px] font-medium transition cursor-pointer ${
                    checked
                      ? "bg-mist/85 text-ink"
                      : "text-ink-soft hover:bg-paper hover:text-ink"
                  } ${dense ? "border border-moss/10 bg-paper/70 py-3 text-[15px]" : ""}`}
                >
                  <FilterCheck on={checked} color={color} />
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                    aria-hidden
                  />
                  {toneLabel(value)}
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <fieldset>
        <legend className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
          {t.map.animalLabel}
        </legend>
        <ul className="mt-1.5 grid grid-cols-2 gap-1.5">
          {ANIMAL_OPTIONS.map(({ value }) => {
            const checked = animalFilters.includes(value);
            const color = ANIMAL_COLORS[value];
            return (
              <li key={value}>
                <button
                  type="button"
                  onClick={() => onAnimal(value)}
                  aria-pressed={checked}
                  className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13.5px] font-medium transition cursor-pointer ${
                    checked
                      ? "bg-mist/85 text-ink"
                      : "text-ink-soft hover:bg-paper hover:text-ink"
                  } ${dense ? "border border-moss/10 bg-paper/70 py-3 text-[15px]" : ""}`}
                >
                  <FilterCheck on={checked} color={color} />
                  <span
                    className="inline-block h-2 w-2 shrink-0"
                    style={
                      value === "ძაღლი"
                        ? {
                            backgroundColor: color,
                            borderRadius: "999px",
                          }
                        : {
                            width: 0,
                            height: 0,
                            borderLeft: "4.5px solid transparent",
                            borderRight: "4.5px solid transparent",
                            borderTop: `8px solid ${color}`,
                            backgroundColor: "transparent",
                          }
                    }
                    aria-hidden
                  />
                  {animalLabel(value)}
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>
    </div>
  );
}

function NavIcon({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-6 w-6 items-center justify-center" aria-hidden>
      {children}
    </span>
  );
}

export default function MapExperience() {
  const { user, openAuthModal, logout } = useUserAuth();
  const { t, locale } = useI18n();
  const { count: favCount } = useFavorites();
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const favLabel =
    locale === "en" ? "Favorites" : locale === "ru" ? "Избранное" : "ფავორიტი";
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const showAvatarImage = Boolean(
    user?.avatarUrl && failedAvatarUrl !== user.avatarUrl,
  );
  const [toneFilters, setToneFilters] = useState<ListingTone[]>([]);
  const [animalFilters, setAnimalFilters] = useState<AnimalType[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [placeTarget, setPlaceTarget] = useState<PlaceTarget | null>(null);
  const [pinnedListing, setPinnedListing] = useState<PetListing | null>(null);
  const [panToPinned, setPanToPinned] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const desktopMenuRef = useRef<HTMLDivElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [focusReady, setFocusReady] = useState(false);
  const [items, setItems] = useState<PetListing[]>([]);
  const [clusters, setClusters] = useState<ServerCluster[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [loading, setLoading] = useState(false);

  const lastViewportRef = useRef<ViewportPayload | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const lastFreshTokenRef = useRef<string | null>(null);
  const itemsRef = useRef<PetListing[]>([]);
  const clustersRef = useRef<ServerCluster[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchGenRef = useRef(0);

  const focusIdRef = useRef<string | null>(null);
  const focusListingRef = useRef<PetListing | null>(null);
  const focusPendingRef = useRef(false);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    clustersRef.current = clusters;
  }, [clusters]);

  const filtersRestricted = toneFilters.length > 0 || animalFilters.length > 0;

  const applyFocusListing = useCallback(
    (listing: PetListing, options?: { pan?: boolean }) => {
      const pan = options?.pan ?? true;
      focusIdRef.current = listing.id;
      focusListingRef.current = listing;
      focusPendingRef.current = pan;
      try {
        sessionStorage.setItem(FOCUS_STORAGE_KEY, listing.id);
      } catch {
        /* ignore */
      }
      setActiveId(listing.id);
      setPinnedListing(listing);
      setPanToPinned(pan);
      setFocusTarget({ id: listing.id, lat: listing.lat, lng: listing.lng });
      if (pan) {
        setClusters([]);
      }
      // Keep selected listing at the top of the sidebar so it never "vanishes"
      setItems((prev) => [
        listing,
        ...prev.filter((item) => item.id !== listing.id),
      ]);
    },
    [],
  );

  const handleSelect = useCallback(
    (id: string | null, listing?: PetListing | null) => {
      if (!id) {
        setActiveId(null);
        setPinnedListing(null);
        setPanToPinned(false);
        setFocusTarget(null);
        focusIdRef.current = null;
        focusListingRef.current = null;
        focusPendingRef.current = false;
        try {
          sessionStorage.removeItem(FOCUS_STORAGE_KEY);
        } catch {
          /* ignore */
        }
        return;
      }

      const resolved =
        listing ??
        itemsRef.current.find((item) => item.id === id) ??
        (pinnedListing?.id === id ? pinnedListing : null) ??
        focusListingRef.current;

      if (resolved) {
        applyFocusListing(resolved, { pan: false });
        return;
      }

      setActiveId(id);
    },
    [applyFocusListing, pinnedListing],
  );

  useEffect(() => {
    const focusId = new URLSearchParams(window.location.search).get("focus");
    if (!focusId) {
      // Defer so we don't sync-setState in the effect body (React 19 lint).
      const t = window.setTimeout(() => setFocusReady(true), 0);
      return () => window.clearTimeout(t);
    }

    focusIdRef.current = focusId;
    let cancelled = false;

    void (async () => {
      try {
        const freshToken = getListingsFreshToken();
        const oneUrl = freshToken
          ? `/api/listings/one?id=${encodeURIComponent(focusId)}&_t=${encodeURIComponent(freshToken)}`
          : `/api/listings/one?id=${encodeURIComponent(focusId)}`;
        const res = await fetch(oneUrl, {
          cache: freshToken ? "no-store" : "default",
        });
        if (!res.ok || cancelled) {
          if (!cancelled) setFocusReady(true);
          return;
        }
        const data = (await res.json()) as { listing: PetListing };
        if (cancelled) return;
        applyFocusListing(data.listing);
        setFocusReady(true);
      } catch {
        if (!cancelled) setFocusReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyFocusListing]);

  useEffect(() => {
    if (!activeId) return;
    try {
      sessionStorage.setItem(FOCUS_STORAGE_KEY, activeId);
    } catch {
      /* ignore */
    }
  }, [activeId]);

  const applyResult = useCallback((data: ListingsQueryResult) => {
    const prevItems = itemsRef.current;
    const prevClusters = clustersRef.current;
    const focusListing = focusListingRef.current;

    // Keep selected pin in points mode while still animating to it.
    if (focusListing && focusPendingRef.current && data.mode === "grid") {
      setClusters([]);
      setTotalMatched(data.totalMatched);
      setItems((prev) =>
        prev.some((item) => item.id === focusListing.id)
          ? prev
          : [focusListing, ...prev],
      );
      return;
    }

    // Deduplicate server items defensively so identical IDs never double-render
    const seenIds = new Set<string>();
    let nextItems: PetListing[] = [];
    for (const item of data.items) {
      if (!item?.id || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      nextItems.push(item);
    }
    const dedupedServerCount = seenIds.size;

    // Keep the selected listing visible at the top of the sidebar list.
    if (focusListing) {
      nextItems = [
        focusListing,
        ...nextItems.filter((item) => item.id !== focusListing.id),
      ];
    }

    if (data.mode === "points" && focusPendingRef.current) {
      focusPendingRef.current = false;
    }

    const sameItems =
      prevItems.length === nextItems.length &&
      prevItems.every((item, i) => {
        const next = nextItems[i];
        return (
          next !== undefined &&
          item.id === next.id &&
          item.name === next.name &&
          item.place === next.place &&
          item.lat === next.lat &&
          item.lng === next.lng &&
          item.tone === next.tone &&
          item.animal === next.animal &&
          item.photoIconUrl === next.photoIconUrl &&
          item.mainPhotoIndex === next.mainPhotoIndex &&
          item.photoUrls?.[0] === next.photoUrls?.[0] &&
          (item.views ?? 0) === (next.views ?? 0)
        );
      });
    const sameClusters =
      prevClusters.length === data.clusters.length &&
      prevClusters.every(
        (c, i) =>
          c.id === data.clusters[i]?.id &&
          c.count === data.clusters[i]?.count,
      );

    if (!sameItems) setItems(nextItems);
    if (!sameClusters) setClusters(data.clusters);
    setTotalMatched(
      data.mode === "points" ? dedupedServerCount : data.totalMatched,
    );
  }, []);

  const fetchForViewport = useCallback(
    async (
      payload: ViewportPayload,
      tones: ListingTone[],
      animals: AnimalType[],
      force = false,
    ) => {
      const freshToken = getListingsFreshToken();
      const key = [
        payload.zoom.toFixed(2),
        payload.bbox.west.toFixed(4),
        payload.bbox.south.toFixed(4),
        payload.bbox.east.toFixed(4),
        payload.bbox.north.toFixed(4),
        tones.join(","),
        animals.join(","),
        freshToken ?? "",
      ].join("|");

      if (!force && lastFetchedKeyRef.current === key) return;
      lastFetchedKeyRef.current = key;
      lastFreshTokenRef.current = freshToken;

      const gen = ++fetchGenRef.current;
      setLoading(true);
      try {
        const res = await fetch(
          listingsUrl(payload.bbox, payload.zoom, tones, animals, freshToken),
          { cache: freshToken ? "no-store" : "default" },
        );
        if (!res.ok) return;
        const data = (await res.json()) as ListingsQueryResult;
        if (gen !== fetchGenRef.current) return;
        applyResult(data);
      } catch {
        /* ignore */
      } finally {
        if (gen === fetchGenRef.current) setLoading(false);
      }
    },
    [applyResult],
  );

  const onViewportChange = useCallback(
    (payload: ViewportPayload) => {
      lastViewportRef.current = payload;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void fetchForViewport(payload, toneFilters, animalFilters);
      }, 220);
    },
    [fetchForViewport, toneFilters, animalFilters],
  );

  useEffect(() => {
    const vp = lastViewportRef.current;
    if (!vp) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    lastFetchedKeyRef.current = null;
    void fetchForViewport(vp, toneFilters, animalFilters, true);
  }, [toneFilters, animalFilters, fetchForViewport]);

  // If the user creates/edits/deletes/hides a listing in another tab (e.g.
  // /profile or /admin) and returns to the map tab, refresh immediately.
  useEffect(() => {
    const refreshIfDirty = () => {
      if (document.visibilityState !== "visible") return;
      const vp = lastViewportRef.current;
      if (!vp) return;
      const freshToken = getListingsFreshToken();
      if (freshToken && freshToken !== lastFreshTokenRef.current) {
        lastFetchedKeyRef.current = null;
        void fetchForViewport(vp, toneFilters, animalFilters, true);
      }
    };
    document.addEventListener("visibilitychange", refreshIfDirty);
    window.addEventListener("storage", refreshIfDirty);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfDirty);
      window.removeEventListener("storage", refreshIfDirty);
    };
  }, [toneFilters, animalFilters, fetchForViewport]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  useEffect(() => {
    if (!filtersOpen && !mobileMenuOpen && !desktopMenuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setFiltersOpen(false);
        setMobileMenuOpen(false);
        setDesktopMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filtersOpen, mobileMenuOpen, desktopMenuOpen]);

  useEffect(() => {
    if (!filtersOpen && !mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [filtersOpen, mobileMenuOpen]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        desktopMenuRef.current &&
        !desktopMenuRef.current.contains(e.target as Node)
      ) {
        setDesktopMenuOpen(false);
      }
    }
    if (desktopMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [desktopMenuOpen]);

  function selectListing(listing: PetListing) {
    applyFocusListing(listing);
  }

  function selectPlace(place: PlaceSuggestion) {
    handleSelect(null);
    setPlaceTarget({
      id: `${place.source}-${place.lat.toFixed(5)}-${place.lng.toFixed(5)}-${Date.now()}`,
      lat: place.lat,
      lng: place.lng,
      zoom: place.zoom,
      bbox: place.bbox,
    });
  }

  function onTone(value: ListingTone) {
    setToneFilters((prev) => toggleInList(prev, value));
    handleSelect(null);
  }

  function onAnimal(value: AnimalType) {
    setAnimalFilters((prev) => toggleInList(prev, value));
    handleSelect(null);
  }

  return (
    <section className="ipove-map-shell relative isolate h-[100dvh] w-full overflow-hidden md:h-[100svh] md:min-h-[640px]">
      <div className="absolute inset-0 z-0">
        {focusReady ? (
          <PetMap
            listings={items}
            clusters={clusters}
            activeId={activeId}
            pinnedListing={pinnedListing}
            panToPinned={panToPinned}
            focusTarget={focusTarget}
            placeTarget={placeTarget}
            onSelect={handleSelect}
            onViewportChange={onViewportChange}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#d8e6df] text-moss">
            <p className="animate-pulse text-sm font-medium">რუკა იტვირთება…</p>
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute inset-0 z-10">
        {/* Top chrome — unified floating control bar */}
        <header
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] transition-[padding] duration-300 md:px-6 md:pt-4 ${
            sidebarOpen ? "md:pl-[21rem]" : "md:pl-6"
          }`}
        >
          <div className="pointer-events-auto relative flex items-center gap-2 md:justify-end">
            {/* Mobile Brand — traditional Home / Refresh button */}
            <button
              type="button"
              onClick={resetToHome}
              className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-ink/10 bg-white/95 px-2.5 font-[family-name:var(--font-display)] text-[15px] font-bold tracking-tight text-ink shadow-[0_6px_24px_rgba(20,32,28,0.12)] backdrop-blur-md transition hover:bg-white active:scale-[0.97] cursor-pointer md:hidden"
              aria-label="piu.ge — მთავარი გვერდის განახლება"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt=""
                className="h-5 w-5 shrink-0 object-contain"
              />
              <span>piu.ge</span>
            </button>

            {/* Sleek Search Capsule (42px height) */}
            <div className="min-w-0 flex-1 md:flex-none">
              <SearchConsole
                variant="map"
                onSelectListing={selectListing}
                onSelectPlace={selectPlace}
              />
            </div>

            {/* Mobile Hamburger Menu Button (top-right, standard web/app pattern) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-ink/10 bg-white/95 text-ink shadow-[0_6px_24px_rgba(20,32,28,0.12)] backdrop-blur-md transition hover:bg-white hover:text-moss active:scale-[0.97] cursor-pointer md:hidden"
              aria-label={t.nav.menu}
              aria-expanded={mobileMenuOpen}
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.1} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Desktop Saved Favorites Button (42px height) */}
            <button
              type="button"
              onClick={() => setFavoritesOpen(true)}
              aria-label={favLabel}
              title={favLabel}
              className="relative hidden h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-ink/10 bg-white/95 text-ink-soft shadow-[0_6px_24px_rgba(20,32,28,0.12)] backdrop-blur-md transition hover:border-rose-200 hover:bg-white hover:text-rose-500 cursor-pointer md:inline-flex"
            >
              <svg
                className="h-5 w-5"
                fill={favCount > 0 ? "currentColor" : "none"}
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
              {favCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                  {favCount}
                </span>
              ) : null}
            </button>

            {/* Primary CTA Button (42px height) */}
            <Link
              href="/gancxadeba"
              className="hidden h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-moss px-4 text-[13px] font-semibold text-white shadow-[0_6px_22px_rgba(31,74,58,0.28)] transition hover:bg-leaf active:scale-[0.99] md:inline-flex"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
              </svg>
              <span>{t.nav.addShort}</span>
            </Link>

            {/* Unified User Account & Navigation Capsule (42px height) */}
            <div className="relative hidden md:block" ref={desktopMenuRef}>
              {user ? (
                <button
                  type="button"
                  onClick={() => setDesktopMenuOpen((v) => !v)}
                  className="inline-flex h-[42px] shrink-0 items-center gap-2 rounded-xl border border-ink/10 bg-white/95 pl-2 pr-2.5 text-[13px] font-semibold text-ink shadow-[0_6px_24px_rgba(20,32,28,0.12)] backdrop-blur-md transition hover:border-moss/25 hover:bg-white cursor-pointer"
                  aria-label={t.nav.profile}
                  aria-expanded={desktopMenuOpen}
                >
                  {showAvatarImage && user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setFailedAvatarUrl(user.avatarUrl || null)}
                      className="h-6 w-6 rounded-full object-cover ring-1 ring-ink/10"
                    />
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-moss text-[10px] font-bold tracking-tight text-white">
                      {getUserInitials(user.name, user.email)}
                    </span>
                  )}
                  <span className="max-w-[110px] truncate">
                    {user.name || user.email.split("@")[0]}
                  </span>
                  <svg
                    className={`h-3.5 w-3.5 text-ink-soft transition-transform duration-150 ${
                      desktopMenuOpen ? "rotate-180" : ""
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-ink/10 bg-white/95 px-3.5 text-[13px] font-semibold text-ink shadow-[0_6px_24px_rgba(20,32,28,0.12)] backdrop-blur-md transition hover:border-moss/25 hover:bg-white cursor-pointer"
                >
                  <svg className="h-4 w-4 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <span>{t.nav.login}</span>
                </button>
              )}

              {desktopMenuOpen && user && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-ink/10 bg-white/98 p-2 text-xs font-medium shadow-[0_18px_44px_rgba(20,32,28,0.18)] backdrop-blur-md z-50 animate-in fade-in duration-100">
                  <div className="flex items-center gap-2.5 border-b border-mist/80 px-3 py-2.5">
                    {showAvatarImage && user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-ink/10"
                      />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-moss text-xs font-bold text-white">
                        {getUserInitials(user.name, user.email)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">
                        {user.name || t.common.user}
                      </p>
                      <p className="truncate text-[11px] text-ink-soft">
                        {user.email}
                      </p>
                    </div>
                  </div>

                  <div className="py-1 space-y-0.5">
                    <Link
                      href="/profile"
                      onClick={() => setDesktopMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink transition hover:bg-paper"
                    >
                      <svg className="h-4 w-4 text-moss shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      <span>{t.nav.profileFull}</span>
                    </Link>
                    <Link
                      href="/dzieba"
                      onClick={() => setDesktopMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink transition hover:bg-paper"
                    >
                      <svg className="h-4 w-4 text-moss shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <circle cx="11" cy="11" r="6.5" />
                        <path strokeLinecap="round" d="M20 20l-3.2-3.2" />
                      </svg>
                      <span>{t.nav.detailedSearch}</span>
                    </Link>
                    <Link
                      href="/rchevebi"
                      onClick={() => setDesktopMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink transition hover:bg-paper"
                    >
                      <svg className="h-4 w-4 text-moss shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                      </svg>
                      <span>{t.nav.adviceFull}</span>
                    </Link>
                  </div>

                  <div className="border-t border-mist/80 py-1 space-y-0.5">
                    <Link
                      href="/wesebi"
                      onClick={() => setDesktopMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink-soft transition hover:bg-paper hover:text-ink"
                    >
                      <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                      <span>{t.nav.rulesFull}</span>
                    </Link>
                    <Link
                      href="/privacy"
                      onClick={() => setDesktopMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink-soft transition hover:bg-paper hover:text-ink"
                    >
                      <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      <span>{t.nav.privacy}</span>
                    </Link>
                  </div>

                  <div className="border-t border-mist/80 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-red-600 transition hover:bg-red-50 cursor-pointer"
                    >
                      <svg className="h-4 w-4 text-red-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      <span>{t.nav.logout}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Desktop sidebar — collapsible */}
        <aside
          className={`pointer-events-auto absolute bottom-0 left-0 top-0 z-30 hidden w-[min(100%,20rem)] flex-col border-r border-moss/10 bg-white/95 shadow-[8px_0_32px_rgba(20,32,28,0.12)] backdrop-blur-md transition-transform duration-300 ease-out md:flex ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          aria-hidden={!sidebarOpen}
        >
          <div className="shrink-0 px-4 pb-3 pt-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={resetToHome}
                className="relative z-40 inline-flex items-center gap-2 font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-ink transition hover:text-moss cursor-pointer"
                aria-label="piu.ge"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt=""
                  className="h-7 w-7 shrink-0 object-contain"
                />
                <span>piu.ge</span>
              </button>
              <LanguageSwitcher compact />
            </div>
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-xl font-semibold leading-tight text-ink">
              {t.map.title}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              {t.map.subtitle}
            </p>

            <div className="mt-3">
              <FilterFields
                toneFilters={toneFilters}
                animalFilters={animalFilters}
                onTone={onTone}
                onAnimal={onAnimal}
              />
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-moss/10 pt-2.5 text-xs">
              <span className="font-medium text-ink-soft">
                {t.map.onMapPrefix} <strong className="font-semibold text-ink">{loading ? "…" : totalMatched}</strong> {t.map.listingsWord}
              </span>
              {filtersRestricted ? (
                <button
                  type="button"
                  onClick={() => {
                    setToneFilters([]);
                    setAnimalFilters([]);
                    handleSelect(null);
                  }}
                  className="font-semibold text-moss hover:underline cursor-pointer"
                >
                  {t.common.clear}
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1 border-t border-moss/10">
            <VirtualListingList
              items={items}
              activeId={activeId}
              onSelect={(id) => {
                const item =
                  items.find((listing) => listing.id === id) ??
                  (pinnedListing?.id === id ? pinnedListing : null);
                if (item) applyFocusListing(item, { pan: true });
                else handleSelect(id);
              }}
            />
          </div>

          <div className="shrink-0 border-t border-moss/10 bg-paper/50 px-3 py-2 text-[11px] font-medium text-ink-soft flex items-center justify-center gap-2.5">
            <Link href="/rchevebi" className="hover:text-moss transition">{t.nav.advice}</Link>
            <span className="text-ink-soft/40">·</span>
            <Link href="/wesebi" className="hover:text-moss transition">{t.nav.rules}</Link>
            <span className="text-ink-soft/40">·</span>
            <Link href="/privacy" className="hover:text-moss transition">{t.nav.privacy}</Link>
          </div>
        </aside>

        {/* Collapse / expand tab — same mid-left height in both states */}
        <button
          type="button"
          onClick={() => setSidebarOpen((open) => !open)}
          className={`pointer-events-auto absolute top-1/2 z-40 hidden -translate-y-1/2 items-center gap-1 border border-moss/15 bg-white/95 py-4 text-ink-soft shadow-[4px_0_20px_rgba(20,32,28,0.12)] backdrop-blur-md transition hover:bg-mist hover:text-ink md:flex ${
            sidebarOpen
              ? "left-[min(100%,20rem)] rounded-r-xl border-l-0 pl-1.5 pr-2.5"
              : "left-0 rounded-r-xl border-l-0 pl-1.5 pr-2.5"
          }`}
          aria-label={sidebarOpen ? "პანელის შეკეცვა" : "პანელის გამოშლა"}
          title={sidebarOpen ? "შეკეცვა" : "გამოშლა"}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path
              d={sidebarOpen ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {/* Mobile filter sheet */}
        {filtersOpen ? (
          <div className="pointer-events-auto absolute inset-0 z-40 md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]"
              aria-label="ფილტრების დახურვა"
              onClick={() => setFiltersOpen(false)}
            />
            <div className="absolute inset-x-0 bottom-0 max-h-[78dvh] overflow-hidden rounded-t-[1.35rem] bg-white shadow-[0_-12px_40px_rgba(20,32,28,0.18)]">
              <div className="flex justify-center pt-3">
                <span className="h-1 w-10 rounded-full bg-moss/20" />
              </div>
              <div className="flex items-center justify-between px-5 pb-2 pt-3">
                <div>
                  <p className="font-[family-name:var(--font-display)] text-lg font-semibold text-ink">
                    {t.nav.filters}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {t.map.onMapPrefix} {loading ? "…" : totalMatched} {t.map.listingsWord}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="inline-flex min-h-[40px] items-center rounded-full bg-paper px-4 py-1.5 text-sm font-semibold text-ink-soft hover:bg-mist/60 transition"
                >
                  {t.common.done}
                </button>
              </div>
              <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2">
                <FilterFields
                  toneFilters={toneFilters}
                  animalFilters={animalFilters}
                  onTone={onTone}
                  onAnimal={onAnimal}
                  dense
                />
                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setToneFilters([]);
                      setAnimalFilters([]);
                      handleSelect(null);
                    }}
                    className="flex-1 rounded-xl border border-moss/15 py-3 text-sm font-semibold text-ink-soft hover:bg-paper transition cursor-pointer"
                  >
                    {t.common.clear}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="flex-[1.4] rounded-xl bg-moss py-3 text-sm font-semibold text-white"
                  >
                    {t.map.showOnMap}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Mobile Full Navigation Sheet */}
        {mobileMenuOpen && (
          <div className="pointer-events-auto fixed inset-0 z-[100] flex items-end justify-center md:hidden">
            {/* Backdrop */}
            <button
              type="button"
              className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
              aria-label="მენიუს დახურვა"
              onClick={() => setMobileMenuOpen(false)}
            />

            {/* Sheet Content */}
            <div
              className="relative z-10 max-h-[85vh] w-full rounded-t-3xl bg-white shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center pt-3 pb-1">
                <span className="h-1 w-10 rounded-full bg-moss/20" />
              </div>
              <div className="flex items-center justify-between px-5 pb-3 pt-2 border-b border-[var(--mist)]/70">
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo.png"
                    alt=""
                    className="h-6 w-6 shrink-0 object-contain"
                  />
                  <span className="font-[family-name:var(--font-display)] text-lg font-bold text-ink">piu.ge</span>
                  <LanguageSwitcher compact />
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-paper text-ink-soft hover:bg-mist transition"
                  aria-label={t.common.close}
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="overflow-y-auto p-4 space-y-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                <Link
                  href="/dzieba"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-paper/60 hover:bg-paper transition border border-mist/40 active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-moss/10 text-moss">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <circle cx="11" cy="11" r="6.5" />
                      <path strokeLinecap="round" d="M20 20l-3.2-3.2" />
                    </svg>
                  </span>
                  <div>
                    <p className="font-bold text-sm text-ink">{t.nav.detailedSearch}</p>
                    <p className="text-xs text-ink-soft">{t.nav.detailedSearchSub}</p>
                  </div>
                </Link>

                <Link
                  href="/rchevebi"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-paper/60 hover:bg-paper transition border border-mist/40 active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-moss/10 text-moss">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                  </span>
                  <div>
                    <p className="font-bold text-sm text-ink">{t.nav.adviceFull}</p>
                    <p className="text-xs text-ink-soft">{t.nav.adviceSub}</p>
                  </div>
                </Link>

                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-paper/60 hover:bg-paper transition border border-mist/40 active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-moss/10 text-moss">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </span>
                  <div>
                    <p className="font-bold text-sm text-ink">{t.nav.profileFull}</p>
                    <p className="text-xs text-ink-soft">{t.nav.profileSub}</p>
                  </div>
                </Link>

                <Link
                  href="/wesebi"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-paper/60 hover:bg-paper transition border border-mist/40 active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-moss/10 text-moss">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </span>
                  <div>
                    <p className="font-bold text-sm text-ink">{t.nav.rulesFull}</p>
                    <p className="text-xs text-ink-soft">{t.nav.rulesSub}</p>
                  </div>
                </Link>

                <Link
                  href="/privacy"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-paper/60 hover:bg-paper transition border border-mist/40 active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-moss/10 text-moss">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </span>
                  <div>
                    <p className="font-bold text-sm text-ink">{t.nav.privacy}</p>
                    <p className="text-xs text-ink-soft">{t.nav.privacySub}</p>
                  </div>
                </Link>

                <div className="pt-2 border-t border-mist/70">
                  <Link
                    href="/gancxadeba"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-moss text-white font-semibold text-sm shadow-md active:scale-[0.99]"
                  >
                    <span>+</span>
                    <span>{t.nav.addListing}</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mobile bottom tab bar */}
        <nav
          className="ipove-mobile-tabbar pointer-events-auto absolute inset-x-0 bottom-0 z-30 md:hidden"
          aria-label="მთავარი ნავიგაცია"
        >
          <div className="mx-auto flex max-w-lg items-end justify-between gap-1 px-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-2">
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold text-ink-soft"
            >
              <NavIcon>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M4 7h16M4 12h16M4 17h16"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <circle cx="9" cy="7" r="2.2" fill="white" stroke="currentColor" strokeWidth="1.9" />
                  <circle cx="15" cy="12" r="2.2" fill="white" stroke="currentColor" strokeWidth="1.9" />
                  <circle cx="10" cy="17" r="2.2" fill="white" stroke="currentColor" strokeWidth="1.9" />
                </svg>
              </NavIcon>
              {t.nav.filter}
              {filtersRestricted ? (
                <span className="absolute right-[22%] top-1 h-2 w-2 rounded-full bg-[#e23a3a]" />
              ) : null}
            </button>

            <Link
              href="/dzieba"
              className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold text-ink-soft"
            >
              <NavIcon>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <circle
                    cx="11"
                    cy="11"
                    r="6.5"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <path
                    d="M20 20l-3.2-3.2"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </NavIcon>
              {t.nav.search}
            </Link>

            <div className="relative flex w-[4.5rem] shrink-0 justify-center">
              <Link
                href="/gancxadeba"
                className="absolute -top-7 flex h-14 w-14 items-center justify-center rounded-full bg-moss text-white shadow-[0_10px_28px_rgba(31,74,58,0.4)] ring-4 ring-white"
                aria-label={t.nav.addListing}
              >
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 5v14M5 12h14"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </Link>
              <span className="mt-8 text-[11px] font-semibold text-ink-soft">
                {t.nav.addShort}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setFiltersOpen(false);
                setMobileMenuOpen(false);
                setFavoritesOpen(true);
              }}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold active:scale-95 touch-manipulation cursor-pointer ${
                favoritesOpen || favCount > 0 ? "text-rose-500" : "text-ink-soft"
              }`}
              aria-label={favLabel}
            >
              <NavIcon>
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill={favCount > 0 ? "currentColor" : "none"}
                >
                  <path
                    d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </NavIcon>
              {favLabel}
              {favCount > 0 ? (
                <span className="absolute right-[18%] top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                  {favCount}
                </span>
              ) : null}
            </button>

            {user ? (
              <Link
                href="/profile"
                className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold text-ink-soft"
              >
                <NavIcon>
                  {showAvatarImage && user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setFailedAvatarUrl(user.avatarUrl || null)}
                      className="h-5 w-5 rounded-full object-cover ring-1 ring-ink/15"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-moss text-white flex items-center justify-center font-bold text-[9px] uppercase">
                      {getUserInitials(user.name, user.email)}
                    </div>
                  )}
                </NavIcon>
                {t.nav.profile}
              </Link>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold text-ink-soft"
              >
                <NavIcon>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </NavIcon>
                {t.nav.login}
              </button>
            )}
          </div>
        </nav>
      </div>
      <FavoritesDrawer
        open={favoritesOpen}
        onClose={() => setFavoritesOpen(false)}
      />
    </section>
  );
}
