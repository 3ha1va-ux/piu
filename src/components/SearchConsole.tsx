"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type {
  AnimalType,
  ListingSort,
  ListingTone,
  PetListing,
} from "@/data/listings-types";
import { listingIconUrl } from "@/lib/listingMedia";
import { markerVisual, TONE_COLORS } from "@/lib/markerStyles";
import { useI18n } from "@/lib/i18n";
import { getListingsFreshToken } from "@/lib/listingsFreshness";

const TONE_OPTIONS: ListingTone[] = ["lost", "gift", "found"];
const ANIMAL_OPTIONS: AnimalType[] = ["ძაღლი", "კატა"];

export type PlaceSuggestion = {
  label: string;
  place: string;
  lat: number;
  lng: number;
  zoom: number;
  bbox?: [number, number, number, number];
  source: "local" | "osm";
};

type SearchConsoleProps = {
  variant?: "page" | "map";
  onSelectListing?: (listing: PetListing) => void;
  onSelectPlace?: (place: PlaceSuggestion) => void;
};

function formatDate(raw?: string): string | null {
  if (!raw) return null;
  const d = raw.slice(0, 10);
  const [y, m, day] = d.split("-");
  if (!y || !m || !day) return d;
  return `${day}.${m}.${y}`;
}

export default function SearchConsole({
  variant = "page",
  onSelectListing,
  onSelectPlace,
}: SearchConsoleProps) {
  const { t, toneLabel, animalLabel, caption } = useI18n();
  const sortOptions: { value: ListingSort; label: string }[] = [
    { value: "created_desc", label: t.search.sortCreatedDesc },
    { value: "created_asc", label: t.search.sortCreatedAsc },
    { value: "event_desc", label: t.search.sortEventDesc },
    { value: "event_asc", label: t.search.sortEventAsc },
    { value: "reward_desc", label: t.search.sortRewardDesc },
    { value: "reward_asc", label: t.search.sortRewardAsc },
  ];
  const [q, setQ] = useState("");
  const [tones, setTones] = useState<ListingTone[]>([]);
  const [animals, setAnimals] = useState<AnimalType[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<ListingSort>("created_desc");
  const [expanded, setExpanded] = useState(variant === "page");
  const [items, setItems] = useState<PetListing[]>([]);
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const isMap = variant === "map";
  const showPanel = !isMap && expanded;

  const digits = q.replace(/\D/g, "");
  const hasQuery = q.trim().length >= 2 || digits.length >= 3;
  const hasFilter =
    !isMap &&
    (tones.length > 0 ||
      animals.length > 0 ||
      Boolean(dateFrom || dateTo) ||
      sort !== "created_desc");
  const canSearch = hasQuery || hasFilter;
  const placeQuery = q.trim();
  const placesQueryActive = isMap && placeQuery.length >= 2;
  const visiblePlaces = placesQueryActive ? places : [];
  const visibleItems = canSearch ? items : [];
  const visibleTotal = canSearch ? total : 0;
  const visibleSearched = canSearch && searched;
  const showPlacesLoading = placesQueryActive && placesLoading;
  const showMapResults =
    isMap &&
    (hasQuery || placesQueryActive) &&
    (visiblePlaces.length > 0 ||
      showPlacesLoading ||
      (searched && (visibleItems.length > 0 || loading)));

  useEffect(() => {
    if (!isMap) return;
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setExpanded(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [isMap]);

  // Place / location suggestions for map (Google Maps-like)
  useEffect(() => {
    if (!isMap) return;
    if (placeDebounceRef.current) clearTimeout(placeDebounceRef.current);
    const query = q.trim();
    if (query.length < 2) return;

    const ac = new AbortController();
    placeDebounceRef.current = setTimeout(async () => {
      setPlacesLoading(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, {
          signal: ac.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { results: PlaceSuggestion[] };
        setPlaces(data.results ?? []);
      } catch {
        if (!ac.signal.aborted) setPlaces([]);
      } finally {
        if (!ac.signal.aborted) setPlacesLoading(false);
      }
    }, 220);
    return () => {
      ac.abort();
      if (placeDebounceRef.current) clearTimeout(placeDebounceRef.current);
    };
  }, [q, isMap]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const digitsInner = q.replace(/\D/g, "");
    const hasQueryInner = q.trim().length >= 2 || digitsInner.length >= 3;
    const hasFilterInner =
      !isMap &&
      (tones.length > 0 ||
        animals.length > 0 ||
        Boolean(dateFrom || dateTo) ||
        sort !== "created_desc");
    if (!hasQueryInner && !hasFilterInner) {
      debounceRef.current = setTimeout(() => {
        setItems([]);
        setTotal(0);
        setSearched(false);
      }, 0);
      return () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
      };
    }

    const ac = new AbortController();
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setSearched(true);
      try {
        const params = new URLSearchParams();
        if (hasQueryInner) params.set("q", q.trim());
        if (tones.length) params.set("tones", tones.join(","));
        if (animals.length) params.set("animals", animals.join(","));
        if (dateFrom) params.set("dateFrom", dateFrom);
        if (dateTo) params.set("dateTo", dateTo);
        params.set("sort", sort);
        const freshToken = getListingsFreshToken();
        if (freshToken) params.set("_t", freshToken);
        const res = await fetch(`/api/listings/search?${params.toString()}`, {
          signal: ac.signal,
          cache: freshToken ? "no-store" : "default",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          total: number;
          items: PetListing[];
        };
        setItems(data.items);
        setTotal(data.total);
      } catch {
        /* ignore abort / network */
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    }, 280);

    return () => {
      ac.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [q, tones, animals, dateFrom, dateTo, sort, isMap]);

  function toggleTone(tone: ListingTone) {
    setTones((prev) =>
      prev.includes(tone) ? prev.filter((t) => t !== tone) : [...prev, tone],
    );
  }

  function toggleAnimal(animal: AnimalType) {
    setAnimals((prev) =>
      prev.includes(animal)
        ? prev.filter((a) => a !== animal)
        : [...prev, animal],
    );
  }

  function handleSelect(item: PetListing) {
    onSelectListing?.(item);
    if (isMap) setExpanded(false);
  }

  function handleSelectPlace(place: PlaceSuggestion) {
    onSelectPlace?.(place);
    setQ(place.label);
    setExpanded(false);
    setPlaces([]);
  }

  const placesList =
    isMap && (visiblePlaces.length > 0 || showPlacesLoading) ? (
      <div className="mb-3">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">
          {t.search.placesHeading}
        </p>
        {showPlacesLoading && visiblePlaces.length === 0 ? (
          <p className="text-sm text-ink-soft">{t.search.searchingPlaces}</p>
        ) : null}
        <ul className="space-y-1">
          {visiblePlaces.map((place) => (
            <li key={`${place.source}-${place.lat}-${place.lng}-${place.label}`}>
              <button
                type="button"
                onClick={() => handleSelectPlace(place)}
                className="flex w-full items-start gap-3 rounded-xl border border-moss/10 bg-white px-3 py-2.5 text-left transition hover:border-moss/30 hover:bg-paper"
              >
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mist text-moss"
                  aria-hidden
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M12 21s-7-5.8-7-11a7 7 0 1 1 14 0c0 5.2-7 11-7 11z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <circle cx="12" cy="10" r="2.2" fill="currentColor" />
                  </svg>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">
                    {place.label}
                  </span>
                  <span className="block truncate text-xs text-ink-soft">
                    {place.place}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  const resultsList = (
    <>
      {placesList}
      {loading ? <p className="text-sm text-ink-soft">{t.search.searchingListings}</p> : null}
      {visibleSearched && !loading ? (
        <p className="mb-2 text-xs text-ink-soft">
          {t.search.resultsCount} {visibleTotal}
          {visibleTotal > visibleItems.length
            ? ` · ${t.search.showingCount} ${visibleItems.length}`
            : ""}
        </p>
      ) : null}

      <ul
        className={
          isMap
            ? "max-h-64 space-y-2 overflow-y-auto"
            : "grid gap-3 md:grid-cols-2"
        }
      >
        {visibleItems.map((item) => {
          const visual = markerVisual(item.animal, item.tone);
          const eventLabel = formatDate(item.eventDate);
          const createdLabel = formatDate(item.createdAt);
          const icon = listingIconUrl(item);
          const content = (
            <>
              {icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={icon}
                  alt=""
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  className="h-16 w-16 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
                  style={{ backgroundColor: visual.color }}
                >
                  {visual.label}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p
                    className="text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: visual.color }}
                  >
                    {caption(item.animal, item.tone)}
                  </p>
                  {item.reward ? (
                    <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">
                      {t.detail.reward}: {item.reward}
                    </span>
                  ) : null}
                </div>
                <p className="truncate font-[family-name:var(--font-display)] text-base font-semibold text-ink">
                  {item.name}
                </p>
                <p className="truncate text-sm text-ink-soft">{item.place}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-soft">
                  {eventLabel ? <span>{t.search.eventDate} {eventLabel}</span> : null}
                  {createdLabel ? <span>{t.search.uploadedDate} {createdLabel}</span> : null}
                  {item.contactPhone ? <span>{item.contactPhone}</span> : null}
                  {(item.views ?? 0) > 0 ? (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <svg
                        className="h-3 w-3 opacity-75"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                        />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      <span>{item.views}</span>
                    </span>
                  ) : null}
                </div>
              </div>
            </>
          );

          return (
            <li key={item.id}>
              {onSelectListing ? (
                <button
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="flex w-full gap-3 rounded-xl border border-moss/10 bg-white p-2.5 text-left transition hover:border-moss/30 hover:bg-paper cursor-pointer"
                >
                  {content}
                </button>
              ) : (
                <div className="group relative flex gap-3 rounded-xl border border-moss/10 bg-white p-2.5 transition hover:border-moss/35 hover:bg-paper/60 hover:shadow-xs cursor-pointer">
                  {content}
                  <div className="flex shrink-0 flex-col items-end gap-1 self-center">
                    <Link
                      href={`/gancxadeba/${encodeURIComponent(item.id)}`}
                      className="text-sm font-semibold text-moss group-hover:text-leaf after:absolute after:inset-0 after:content-['']"
                    >
                      {t.common.more}
                    </Link>
                    <Link
                      href={`/?focus=${encodeURIComponent(item.id)}`}
                      className="relative z-10 rounded-md px-1.5 py-0.5 text-xs font-medium text-ink-soft hover:bg-white hover:text-ink transition"
                    >
                      {t.common.map}
                    </Link>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {visibleSearched && !loading && visibleItems.length === 0 ? (
        <p className="rounded-xl bg-paper px-3 py-4 text-center text-sm text-ink-soft">
          {t.search.noResults}
        </p>
      ) : null}
    </>
  );

  if (isMap) {
    return (
      <div
        ref={rootRef}
        className="w-full md:relative md:w-[260px] lg:w-[300px]"
      >
        <div className="relative flex h-[42px] w-full items-center rounded-xl border border-ink/10 bg-white/95 shadow-[0_6px_24px_rgba(20,32,28,0.12)] backdrop-blur-md transition-all hover:border-moss/25 focus-within:border-moss focus-within:bg-white focus-within:shadow-[0_8px_28px_rgba(31,74,58,0.18)]">
          <span
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft"
            aria-hidden
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle
                cx="11"
                cy="11"
                r="7"
                stroke="currentColor"
                strokeWidth="2.1"
              />
              <path
                d="M20 20l-3.5-3.5"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setExpanded(true);
            }}
            onFocus={() => setExpanded(true)}
            placeholder={t.search.mapPlaceholder}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (places[0]) handleSelectPlace(places[0]);
            }}
            className={`h-full w-full rounded-xl bg-transparent pl-9 text-[13px] font-medium text-ink placeholder:text-ink-soft/75 outline-none ${
              q ? "pr-8" : "pr-3 md:pr-9"
            }`}
          />
          {q ? (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setPlaces([]);
                setItems([]);
                setSearched(false);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-lg text-ink-soft transition hover:bg-paper hover:text-ink"
              aria-label="გასუფთავება"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path
                  d="M18 6L6 18M6 6l12 12"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : (
            <Link
              href="/dzieba"
              title={t.nav.detailedSearch}
              aria-label={t.nav.detailedSearch}
              className="hidden md:flex absolute right-1.5 top-1/2 -translate-y-1/2 h-7 w-7 items-center justify-center rounded-lg text-ink-soft/75 transition hover:bg-paper hover:text-moss"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
                <circle cx="9" cy="7" r="2" fill="white" />
                <circle cx="15" cy="12" r="2" fill="white" />
                <circle cx="10" cy="17" r="2" fill="white" />
              </svg>
            </Link>
          )}
        </div>

        {showMapResults && expanded ? (
          <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[min(56dvh,24rem)] overflow-y-auto rounded-2xl border border-ink/10 bg-white/98 p-3 shadow-[0_18px_44px_rgba(20,32,28,0.18)] backdrop-blur-md md:left-auto md:right-0 md:w-[340px]">
            {resultsList}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className="w-full"
    >
      <div
        className={`border border-moss/10 bg-white/95 shadow-[0_16px_40px_rgba(20,32,28,0.14)] backdrop-blur-md ${
          isMap ? "rounded-2xl md:rounded-xl" : "rounded-2xl"
        }`}
      >
        <div className={isMap ? "p-2.5 md:p-3" : "p-4 sm:p-5"}>
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <span
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft"
                aria-hidden
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <circle
                    cx="11"
                    cy="11"
                    r="7"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <path
                    d="M20 20l-3.5-3.5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  if (isMap) setExpanded(true);
                }}
                onFocus={() => {
                  if (isMap) setExpanded(true);
                }}
                placeholder={
                  isMap
                    ? t.search.mapPlaceholder
                    : t.search.pagePlaceholder
                }
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || !isMap) return;
                  e.preventDefault();
                  if (places[0]) handleSelectPlace(places[0]);
                }}
                className={`w-full rounded-xl border border-moss/15 bg-white py-2.5 pl-9 text-base text-ink outline-none focus:border-moss sm:text-sm md:rounded-lg ${q ? "pr-8" : "pr-3"}`}
              />
              {q ? (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    setPlaces([]);
                    setItems([]);
                    setSearched(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-soft hover:bg-paper hover:text-ink"
                  aria-label="გასუფთავება"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              ) : null}
            </div>
            {!isMap ? (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="hidden shrink-0 rounded-lg border border-moss/15 px-2.5 py-2.5 text-xs font-semibold text-ink-soft transition hover:bg-paper md:inline-flex"
                aria-expanded={expanded}
              >
                {expanded ? t.common.close : t.nav.filter}
              </button>
            ) : null}
          </div>

          {showPanel ? (
            <div
              className={
                isMap
                  ? "mt-4 hidden space-y-4 border-t border-moss/10 pt-3 md:block"
                  : "mt-3.5 grid gap-3.5 border-t border-moss/10 pt-3.5 md:grid-cols-2 lg:grid-cols-[1.15fr_0.75fr_1.15fr_0.95fr]"
              }
            >
              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  {t.map.statusLabel}
                </legend>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {TONE_OPTIONS.map((tone) => {
                    const on = tones.includes(tone);
                    return (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => toggleTone(tone)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                          on
                            ? "bg-moss text-white"
                            : "bg-paper text-ink-soft hover:text-ink"
                        }`}
                      >
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: TONE_COLORS[tone].pin }}
                        />
                        {toneLabel(tone)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  {t.map.animalLabel}
                </legend>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ANIMAL_OPTIONS.map((animal) => {
                    const on = animals.includes(animal);
                    return (
                      <button
                        key={animal}
                        type="button"
                        onClick={() => toggleAnimal(animal)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                          on
                            ? "bg-moss text-white"
                            : "bg-paper text-ink-soft hover:text-ink"
                        }`}
                      >
                        {animalLabel(animal)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="min-w-0">
                <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  {t.search.periodLabel}
                </legend>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    aria-label="Date from"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="h-9 w-full min-w-0 max-w-full rounded-lg border border-moss/15 bg-white px-2 text-base text-ink outline-none focus:border-moss sm:text-xs"
                  />
                  <input
                    type="date"
                    aria-label="Date to"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="h-9 w-full min-w-0 max-w-full rounded-lg border border-moss/15 bg-white px-2 text-base text-ink outline-none focus:border-moss sm:text-xs"
                  />
                </div>
              </fieldset>

              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  {t.search.sortLabel}
                </legend>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as ListingSort)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-moss/15 bg-white px-2 text-base text-ink outline-none focus:border-moss sm:text-xs"
                >
                  {sortOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </fieldset>
            </div>
          ) : null}
        </div>

        {showMapResults ? (
          <div className="max-h-[min(50dvh,22rem)] overflow-y-auto border-t border-moss/10 p-3 md:max-h-none">
            {resultsList}
          </div>
        ) : null}
      </div>

      {!isMap && visibleSearched ? (
        <div className="mt-4">{resultsList}</div>
      ) : null}
    </div>
  );
}
