"use client";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import PosterModal from "@/components/PosterModal";
import type { ListingTone, PetListing } from "@/data/listings-types";
import { useFavorites } from "@/lib/favorites";
import { getListingDisplayId } from "@/lib/listingId";
import { resolveSocialContact, splitTextWithLinks } from "@/lib/socialLink";
import { trackMetaPixelEvent, trackSiteAction } from "@/lib/trackAction";
import { toneColor } from "@/lib/markerStyles";
import { useI18n, type Locale } from "@/lib/i18n";

const ListingMiniMap = dynamic(() => import("@/components/ListingMiniMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#dce7e1] text-xs font-medium text-moss">
      …
    </div>
  ),
});

const COPY: Record<
  Locale,
  {
    zoomAria: string;
    zoom: string;
    noPhoto: string;
    videoLabel: string;
    adoptedBanner: string;
    resolvedBanner: string;
    eventDateLabel: string;
    createdDateLabel: string;
    posterTitle: string;
    posterShort: string;
    navigateBtn: string;
    sharePrompt: string;
    shareFacebook: string;
    shareViber: string;
    shareWhatsapp: string;
    coordinates: string;
    shareText: (tone: ListingTone, animal: string, name: string, place: string) => string;
  }
> = {
  ka: {
    zoomAria: "ფოტოს გადიდება",
    zoom: "გადიდება",
    noPhoto: "ფოტო არ არის",
    videoLabel: "ვიდეო",
    adoptedBanner:
      "ეს განცხადება წარმატებით დასრულდა — ცხოველმა იპოვა ახალი ოჯახი!",
    resolvedBanner:
      "ეს განცხადება წარმატებით დასრულდა — ცხოველი დაუბრუნდა პატრონს!",
    eventDateLabel: "მოვლენის თარიღი",
    createdDateLabel: "ატვირთვის თარიღი",
    posterTitle: "სამძებრო პოსტერის ამობეჭდვა",
    posterShort: "პოსტერი",
    navigateBtn: "ნავიგაცია ↗",
    sharePrompt: "გააზიარეთ სოციალურ ქსელებში — დაეხმარეთ პოვნაში:",
    shareFacebook: "Facebook-ზე გაზიარება",
    shareViber: "Viber-ში გაგზავნა",
    shareWhatsapp: "WhatsApp-ში გაგზავნა",
    coordinates: "კოორდინატები",
    shareText: (tone, animal, name, place) => {
      const prefix =
        tone === "lost" ? "დაიკარგა" : tone === "found" ? "ნაპოვნია" : "ჩუქდება";
      return `🚨 ${prefix} ${animal} "${name}" (${place})! გთხოვთ დაგვეხმაროთ პოვნაში:`;
    },
  },
  en: {
    zoomAria: "Enlarge photo",
    zoom: "Zoom",
    noPhoto: "No photo",
    videoLabel: "Video",
    adoptedBanner:
      "This listing is resolved — the pet has found a new home!",
    resolvedBanner:
      "This listing is resolved — the pet has been reunited with its owner!",
    eventDateLabel: "Event date",
    createdDateLabel: "Posted on",
    posterTitle: "Print A4 search poster",
    posterShort: "Poster",
    navigateBtn: "Directions ↗",
    sharePrompt: "Share on social media — help spread the word:",
    shareFacebook: "Share on Facebook",
    shareViber: "Send via Viber",
    shareWhatsapp: "Send via WhatsApp",
    coordinates: "Coordinates",
    shareText: (tone, animal, name, place) => {
      const prefix =
        tone === "lost" ? "Lost" : tone === "found" ? "Found" : "Up for adoption";
      return `🚨 ${prefix} ${animal} "${name}" (${place})! Please help share:`;
    },
  },
  ru: {
    zoomAria: "Увеличить фото",
    zoom: "Увеличить",
    noPhoto: "Нет фото",
    videoLabel: "Видео",
    adoptedBanner:
      "Объявление завершено — питомец нашёл новый дом!",
    resolvedBanner:
      "Объявление завершено — питомец вернулся к хозяину!",
    eventDateLabel: "Дата события",
    createdDateLabel: "Опубликовано",
    posterTitle: "Распечатать постер A4",
    posterShort: "Постер",
    navigateBtn: "Маршрут ↗",
    sharePrompt: "Поделитесь в соцсетях — помогите в поиске:",
    shareFacebook: "Поделиться в Facebook",
    shareViber: "Отправить в Viber",
    shareWhatsapp: "Отправить в WhatsApp",
    coordinates: "Координаты",
    shareText: (tone, animal, name, place) => {
      const prefix =
        tone === "lost" ? "Пропал(а)" : tone === "found" ? "Найден(а)" : "В добрые руки";
      return `🚨 ${prefix} ${animal} "${name}" (${place})! Пожалуйста, помогите репостом:`;
    },
  },
};

function formatDate(raw?: string): string | null {
  if (!raw) return null;
  const d = raw.slice(0, 10);
  const [y, m, day] = d.split("-");
  if (!y || !m || !day) return d;
  return `${day}.${m}.${y}`;
}

export default function ListingDetailView({ listing }: { listing: PetListing }) {
  const { locale, t, toneLabel, animalLabel, caption, sexLabel, triStateLabel } =
    useI18n();
  const { isFavorite, toggleFavorite } = useFavorites();
  const saved = isFavorite(listing.id);
  const copy = COPY[locale];
  const [posterOpen, setPosterOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [views, setViews] = useState<number>(() => listing.views ?? 0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [mediaFit, setMediaFit] = useState<"height" | "width">("height");
  const touchStartX = useRef<number | null>(null);
  const inlineVideoRef = useRef<HTMLVideoElement | null>(null);
  const lightboxStageRef = useRef<HTMLDivElement | null>(null);
  const photos = (listing.photoUrls ?? []).slice(0, 3);
  type MediaItem = { type: "photo"; src: string } | { type: "video"; src: string };
  const mediaItems: MediaItem[] = [
    ...photos.map((src): MediaItem => ({ type: "photo", src })),
    ...(listing.videoUrl
      ? [{ type: "video" as const, src: listing.videoUrl }]
      : []),
  ];
  const videoIndex = mediaItems.findIndex((item) => item.type === "video");
  const [index, setIndex] = useState(() =>
    Math.min(
      Math.max(0, listing.mainPhotoIndex ?? 0),
      Math.max(0, photos.length - 1),
    ),
  );
  const activeMedia = mediaItems[index] ?? mediaItems[0] ?? null;
  const hasMultiple = mediaItems.length > 1;
  const goNext = () => {
    if (!hasMultiple) return;
    setIndex((prev) => (prev + 1) % mediaItems.length);
  };
  const goPrev = () => {
    if (!hasMultiple) return;
    setIndex((prev) => (prev - 1 + mediaItems.length) % mediaItems.length);
  };
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || !hasMultiple) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    if (delta < 0) goNext();
    else goPrev();
  };
  const eventLabel = formatDate(listing.eventDate);
  const createdLabel = formatDate(listing.createdAt);

  // Record listing view once per browser session and sync live count
  useEffect(() => {
    if (!listing?.id || typeof window === "undefined") return;
    let cancelled = false;
    const sessionKey = `viewed_${listing.id}`;
    try {
      const existing = sessionStorage.getItem(sessionKey);
      if (existing) {
        const savedCount = Number(existing);
        if (Number.isFinite(savedCount) && savedCount > 0) {
          queueMicrotask(() => {
            if (!cancelled) setViews((prev) => Math.max(prev, savedCount));
          });
        }
        return () => {
          cancelled = true;
        };
      }
      sessionStorage.setItem(sessionKey, "1");
      fetch("/api/listings/view", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: listing.id }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { views?: number } | null) => {
          const next = Number(json?.views);
          if (!cancelled && Number.isFinite(next) && next > 0) {
            setViews((prev) => Math.max(prev, next));
            try {
              sessionStorage.setItem(sessionKey, String(next));
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    } catch {
      // ignore
    }
    return () => {
      cancelled = true;
    };
  }, [listing?.id]);

  // Pause inline video when lightbox opens so audio never plays twice
  useEffect(() => {
    if (lightboxOpen && inlineVideoRef.current) {
      inlineVideoRef.current.pause();
    }
  }, [lightboxOpen]);

  // Close expanded map on Escape and lock background scroll
  useEffect(() => {
    if (!mapExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMapExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mapExpanded]);

  // Lightbox keyboard navigation (Escape, ArrowLeft, ArrowRight — loops across photos & video)
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowRight" && mediaItems.length > 1) {
        setIndex((prev) => (prev + 1) % mediaItems.length);
      } else if (e.key === "ArrowLeft" && mediaItems.length > 1) {
        setIndex((prev) => (prev - 1 + mediaItems.length) % mediaItems.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, mediaItems.length]);

  const shareUrl = `https://piu.ge/gancxadeba/${encodeURIComponent(listing.id)}`;

  const handleCopyLink = async () => {
    try {
      const urlToCopy =
        typeof window !== "undefined" && window.location.hostname !== "localhost"
          ? `${window.location.origin}/gancxadeba/${encodeURIComponent(listing.id)}`
          : shareUrl;
      await navigator.clipboard.writeText(urlToCopy);
      trackSiteAction("share_click");
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback
    }
  };

  const displayId = getListingDisplayId(listing.id);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(displayId);
      setIdCopied(true);
      setTimeout(() => setIdCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const shareText = copy.shareText(
    listing.tone,
    animalLabel(listing.animal),
    listing.name || t.common.unknown,
    listing.place,
  );

  const miniMapCard = (
    <div className="order-4 lg:order-none flex flex-1 flex-col overflow-hidden rounded-2xl border border-moss/10 bg-white/95 shadow-[0_8px_32px_rgba(20,32,28,0.06)]">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-moss/10 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <svg className="h-4 w-4 shrink-0 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-5.8-7-11a7 7 0 1 1 14 0c0 5.2-7 11-7 11z" />
            <circle cx="12" cy="10" r="2.2" fill="currentColor" />
          </svg>
          <span className="truncate text-xs font-semibold text-ink">
            {listing.place}
          </span>
        </div>
        <Link
          href={`/?focus=${encodeURIComponent(listing.id)}`}
          className="shrink-0 text-xs font-semibold text-moss hover:underline"
        >
          {t.detail.openOnMap} ↗
        </Link>
      </div>
      <div className="relative z-0 min-h-[240px] sm:min-h-[260px] flex-1 w-full">
        <ListingMiniMap
          lat={listing.lat}
          lng={listing.lng}
          animal={listing.animal}
          tone={listing.tone}
          name={listing.name}
          place={listing.place}
          photoUrl={photos[Math.min(Math.max(0, listing.mainPhotoIndex ?? 0), Math.max(0, photos.length - 1))] || listing.photoIconUrl}
        />
        <button
          type="button"
          onClick={() => setMapExpanded(true)}
          aria-label={copy.zoomAria}
          title={copy.zoom}
          className="absolute bottom-2.5 right-2.5 z-[400] flex h-8 w-8 items-center justify-center rounded-lg border border-black/15 bg-white/95 text-ink shadow-md transition hover:bg-white hover:scale-105 active:scale-95 cursor-pointer"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
      </div>
    </div>
  );

  return (
    <article className="grid w-full gap-3 lg:grid-cols-[1.15fr_0.85fr] lg:items-stretch">
      <div className="contents lg:flex lg:flex-col lg:gap-3">
        <div className="order-1 lg:order-none shrink-0 overflow-hidden rounded-2xl border border-moss/10 bg-white shadow-[0_8px_32px_rgba(20,32,28,0.06)]">
          <div
            className="relative group select-none overflow-hidden rounded-2xl"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {activeMedia?.type === "video" ? (
              <div className="relative bg-black">
                <video
                  ref={inlineVideoRef}
                  key={activeMedia.src}
                  controls
                  playsInline
                  autoPlay={!lightboxOpen}
                  className="h-[280px] w-full bg-black object-contain md:h-[380px] block"
                  src={activeMedia.src}
                />
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-xs text-white text-xs font-medium flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                  aria-label={copy.zoomAria}
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7" />
                  </svg>
                  <span>{copy.zoom}</span>
                </button>
              </div>
            ) : activeMedia?.type === "photo" ? (
              <div
                onClick={() => setLightboxOpen(true)}
                className="relative cursor-zoom-in"
                role="button"
                tabIndex={0}
                aria-label={copy.zoomAria}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setLightboxOpen(true);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeMedia.src}
                  alt={listing.name}
                  className="h-[280px] w-full object-cover md:h-[380px] transition-transform duration-300 group-hover:scale-[1.01]"
                />
              </div>
            ) : (
              <div className="flex h-[260px] items-center justify-center bg-mist text-moss">
                {copy.noPhoto}
              </div>
            )}

            {/* Inline Prev / Next Carousel Zones (Full-height on photos, clears bottom controls on video) */}
            {hasMultiple && (
              <>
                <span className="pointer-events-none absolute top-3 left-3 z-20 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-semibold text-white tabular-nums backdrop-blur-xs">
                  {index + 1} / {mediaItems.length}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  aria-label="Previous"
                  className={`group/nav absolute left-0 top-0 ${
                    activeMedia?.type === "video" ? "bottom-12" : "bottom-0"
                  } z-10 flex w-14 sm:w-20 items-center justify-start pl-2.5 sm:pl-3.5 transition hover:bg-gradient-to-r hover:from-black/25 hover:to-transparent cursor-pointer`}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[var(--ink)] shadow-md backdrop-blur-xs transition group-hover/nav:bg-white group-hover/nav:scale-105 group-active/nav:scale-95">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  aria-label="Next"
                  className={`group/nav absolute right-0 top-0 ${
                    activeMedia?.type === "video" ? "bottom-12" : "bottom-0"
                  } z-10 flex w-14 sm:w-20 items-center justify-end pr-2.5 sm:pr-3.5 transition hover:bg-gradient-to-l hover:from-black/25 hover:to-transparent cursor-pointer`}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[var(--ink)] shadow-md backdrop-blur-xs transition group-hover/nav:bg-white group-hover/nav:scale-105 group-active/nav:scale-95">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </span>
                </button>
              </>
            )}
          </div>

          {photos.length > 1 ? (
            <div className="grid grid-cols-3 gap-2.5 p-3">
              {photos.map((src, i) => (
                <button
                  key={`${listing.id}-${src}-${i}`}
                  type="button"
                  onMouseEnter={() => setIndex(i)}
                  onFocus={() => setIndex(i)}
                  onClick={() => {
                    setIndex(i);
                    setLightboxOpen(true);
                  }}
                  aria-label={copy.zoomAria}
                  className={`aspect-[4/3] overflow-hidden rounded-xl border-2 transition cursor-zoom-in ${
                    i === index
                      ? "border-moss ring-2 ring-moss/20"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Full-Width Video Card (or Mini-Map when there is no video) — stretches to align bottom edge */}
        {listing.videoUrl ? (
          <div className="order-2 lg:order-none flex flex-1 flex-col overflow-hidden rounded-2xl border border-moss/10 bg-white shadow-[0_8px_32px_rgba(20,32,28,0.06)]">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-moss/10 px-4 py-2.5 text-xs font-semibold text-ink">
              <div className="flex items-center gap-2">
                <svg className="h-4 w-4 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                <span>{copy.videoLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (videoIndex >= 0) setIndex(videoIndex);
                  setLightboxOpen(true);
                }}
                className="text-xs font-semibold text-moss hover:underline cursor-pointer"
              >
                {copy.zoom}
              </button>
            </div>
            <div
              onClick={() => {
                if (videoIndex >= 0) setIndex(videoIndex);
                setLightboxOpen(true);
              }}
              role="button"
              tabIndex={0}
              aria-label={copy.zoomAria}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (videoIndex >= 0) setIndex(videoIndex);
                  setLightboxOpen(true);
                }
              }}
              className="group relative flex-1 min-h-[260px] sm:min-h-[300px] cursor-zoom-in bg-black overflow-hidden"
            >
              <video
                muted
                playsInline
                preload="metadata"
                className="absolute inset-0 h-full w-full bg-black object-cover block pointer-events-none opacity-92 transition duration-300 group-hover:scale-[1.01] group-hover:opacity-100"
                src={listing.videoUrl}
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/92 text-moss shadow-xl transition group-hover:scale-110">
                  <svg className="h-7 w-7 translate-x-[2px]" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </span>
            </div>
          </div>
        ) : (
          miniMapCard
        )}
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-3">
        <div
          className={`order-3 lg:order-none flex flex-col rounded-2xl border border-moss/10 bg-white/95 p-5 shadow-[0_8px_32px_rgba(20,32,28,0.06)] md:p-6 ${
            listing.videoUrl ? "shrink-0" : "flex-1"
          }`}
        >
        {(listing.status === "resolved" || listing.status === "adopted") && (
          <div className="mb-3.5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900">
            <svg className="h-4 w-4 shrink-0 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 13l4 4L19 7" />
            </svg>
            <span>
              {listing.status === "adopted"
                ? copy.adoptedBanner
                : copy.resolvedBanner}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <p
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ color: toneColor(listing.tone) }}
          >
            {caption(listing.animal, listing.tone)}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              title={`${views} ${t.detail.views}`}
              aria-label={`${views} ${t.detail.views}`}
              className="inline-flex items-center gap-1 rounded-lg border border-moss/15 bg-paper px-2 py-1 text-[11px] font-semibold tabular-nums text-ink-soft"
            >
              <svg
                className="h-3.5 w-3.5 opacity-75"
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
              <span>{views}</span>
            </span>
            <button
              type="button"
              onClick={handleCopyId}
              title={t.detail.copyLink}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums border transition active:scale-95 cursor-pointer ${
                idCopied
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-moss/15 bg-paper text-ink-soft hover:border-moss/35 hover:text-ink"
              }`}
            >
              {idCopied ? (
                <>
                  <svg className="h-3 w-3 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{t.common.copied}</span>
                </>
              ) : (
                <>
                  <span>ID {displayId}</span>
                  <svg className="h-3 w-3 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite(listing)}
              aria-pressed={saved}
              aria-label={saved ? "ფავორიტებიდან წაშლა" : "ფავორიტებში დამატება"}
              title={saved ? "ფავორიტებშია" : "ფავორიტებში დამატება"}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition active:scale-90 cursor-pointer ${
                saved
                  ? "border-rose-200 bg-rose-50 text-rose-500"
                  : "border-moss/15 bg-paper text-ink-soft hover:border-rose-200 hover:bg-rose-50/60 hover:text-rose-500"
              }`}
            >
              {saved ? (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                </svg>
              ) : (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                </svg>
              )}
            </button>
          </div>
        </div>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold text-ink md:text-3xl">
          {listing.name}
        </h1>
        <p className="mt-1 text-sm sm:text-base text-ink-soft">{listing.place}</p>

        {listing.description ? (
          <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft">
            {splitTextWithLinks(listing.description).map((seg, idx) =>
              seg.kind === "link" ? (
                <a
                  key={idx}
                  href={seg.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-moss underline decoration-moss/40 underline-offset-2 hover:text-leaf break-all"
                >
                  {seg.value}
                </a>
              ) : (
                <span key={idx}>{seg.value}</span>
              ),
            )}
          </p>
        ) : null}

        <dl className="mt-4 space-y-2 border-t border-moss/10 pt-3.5 text-xs sm:text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">{t.map.animalLabel}</dt>
            <dd className="font-medium text-ink">{animalLabel(listing.animal)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">{t.map.statusLabel}</dt>
            <dd className="font-medium text-ink">{toneLabel(listing.tone)}</dd>
          </div>
          {listing.breed ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.breed}</dt>
              <dd className="font-medium text-ink">{listing.breed}</dd>
            </div>
          ) : null}
          {listing.age ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.age}</dt>
              <dd className="font-medium text-ink">{listing.age}</dd>
            </div>
          ) : null}
          {listing.color ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.color}</dt>
              <dd className="font-medium text-ink">{listing.color}</dd>
            </div>
          ) : null}
          {listing.sex ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.sex}</dt>
              <dd className="font-medium text-ink">{sexLabel(listing.sex)}</dd>
            </div>
          ) : null}
          {listing.hasCollar ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.collar}</dt>
              <dd className="font-medium text-ink">{triStateLabel(listing.hasCollar)}</dd>
            </div>
          ) : null}
          {listing.hasChip ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.chip}</dt>
              <dd className="font-medium text-ink">{triStateLabel(listing.hasChip)}</dd>
            </div>
          ) : null}
          {listing.reward ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.reward}</dt>
              <dd className="font-medium text-ink">{listing.reward}</dd>
            </div>
          ) : null}
          {eventLabel ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{copy.eventDateLabel}</dt>
              <dd className="font-medium text-ink">{eventLabel}</dd>
            </div>
          ) : null}
          {createdLabel ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{copy.createdDateLabel}</dt>
              <dd className="font-medium text-ink">{createdLabel}</dd>
            </div>
          ) : null}
          {listing.contactName ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t.detail.contactSection}</dt>
              <dd className="font-medium text-ink">{listing.contactName}</dd>
            </div>
          ) : null}
          {listing.contactSocial ? (() => {
            const socialLink = resolveSocialContact(listing.contactSocial);
            return (
              <div className="flex items-center justify-between gap-4">
                <dt className="shrink-0 text-ink-soft">Facebook / Viber</dt>
                <dd className="min-w-0 max-w-[68%] text-right font-medium text-ink">
                  {socialLink ? (
                    <a
                      href={socialLink.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={socialLink.href}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-moss/10 px-2.5 py-1 text-xs sm:text-sm font-semibold text-moss transition hover:bg-moss hover:text-white"
                    >
                      <span className="truncate">{socialLink.label}</span>
                      <svg
                        className="h-3.5 w-3.5 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        />
                      </svg>
                    </a>
                  ) : (
                    <span className="break-all">{listing.contactSocial}</span>
                  )}
                </dd>
              </div>
            );
          })() : null}
        </dl>

        {listing.contactPhone && listing.status !== "resolved" && listing.status !== "adopted" ? (
          <a
            href={`tel:${listing.contactPhone.replace(/[^+\d]/g, "")}`}
            onClick={() => {
              trackSiteAction("call_click");
              trackMetaPixelEvent("Contact", { content_name: listing.id });
            }}
            className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-moss px-5 text-sm font-semibold text-white transition hover:bg-leaf"
          >
            {t.detail.callBtn} · {listing.contactPhone}
          </a>
        ) : null}

        <div className="mt-2.5 flex gap-2">
          <Link
            href={`/?focus=${encodeURIComponent(listing.id)}`}
            onClick={() => {
              try {
                sessionStorage.setItem("ipove-map-focus", listing.id);
              } catch {
                /* ignore */
              }
            }}
            className="inline-flex h-10 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-moss/20 bg-white px-2.5 sm:px-4 text-xs sm:text-sm font-semibold text-ink transition hover:bg-paper"
          >
            {t.detail.openOnMap}
          </Link>
          <button
            type="button"
            onClick={() => {
              trackSiteAction("poster_open");
              setPosterOpen(true);
            }}
            className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-moss/20 bg-white px-3 sm:px-3.5 text-xs sm:text-sm font-semibold text-ink transition hover:bg-paper active:scale-95 touch-manipulation cursor-pointer"
            title={copy.posterTitle}
          >
            <svg className="w-4 h-4 shrink-0 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span>{copy.posterShort}</span>
          </button>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${listing.lat},${listing.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackSiteAction("route_click")}
            className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 px-3 sm:px-3.5 text-xs sm:text-sm font-semibold text-blue-900 transition"
            title={t.map.routeTitle}
          >
            <svg className="w-4 h-4 text-[#4285F4] shrink-0" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
            </svg>
            <span>{copy.navigateBtn}</span>
          </a>
        </div>

        {/* Social Share Section — clean symmetric 2x2 mobile / 4-col desktop grid */}
        <div className="mt-3.5 rounded-2xl border border-moss/10 bg-[var(--paper)]/70 p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
            <svg className="h-3.5 w-3.5 shrink-0 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
            </svg>
            <span>{copy.sharePrompt}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackSiteAction("share_click")}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#1877F2] px-2.5 text-xs font-semibold text-white shadow-2xs transition hover:brightness-105 active:scale-[0.98]"
              title={copy.shareFacebook}
            >
              <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
              <span className="truncate">Facebook</span>
            </a>

            <a
              href={`viber://forward?text=${encodeURIComponent(shareText + " " + shareUrl)}`}
              onClick={() => trackSiteAction("share_click")}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#7360F2] px-2.5 text-xs font-semibold text-white shadow-2xs transition hover:brightness-105 active:scale-[0.98]"
              title={copy.shareViber}
            >
              <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24">
                <path d="M11.4 0C5.3 0 1 4.1 1 10.1c0 3.2 1.4 6 3.7 7.8v3.7c0 .5.6.8 1 .5l3.3-2.3c.8.2 1.6.3 2.4.3 6.1 0 10.6-4.1 10.6-10C22 4.1 17.5 0 11.4 0zm5.3 14.3c-.2.6-1.2 1.2-1.7 1.3-.5.1-1.1.2-3.5-.7-3-1.2-4.8-4.2-5-4.4-.1-.2-1.2-1.6-1.2-3 0-1.4.7-2.1 1-2.4.2-.2.5-.3.8-.3h.6c.2 0 .4 0 .6.5.2.5.8 1.9.8 2 .1.2.1.4 0 .5-.1.2-.2.3-.3.5-.2.2-.3.3-.2.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1.2-.2.7-.8.9-1.1.2-.3.4-.2.6-.1.3.1 1.6.8 1.9.9.3.1.5.2.5.3.1.2.1.8-.1 1.4z" />
              </svg>
              <span className="truncate">{t.detail.viberBtn}</span>
            </a>

            <a
              href={`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText + " " + shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackSiteAction("share_click")}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-2.5 text-xs font-semibold text-white shadow-2xs transition hover:brightness-105 active:scale-[0.98]"
              title={copy.shareWhatsapp}
            >
              <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24">
                <path d="M12.031 0C5.385 0 0 5.388 0 12.036c0 2.122.553 4.194 1.605 6.017L0 24l6.115-1.603a11.98 11.98 0 005.916 1.508h.005c6.645 0 12.031-5.388 12.031-12.036C24.067 5.388 18.677 0 12.031 0zm6.99 17.002c-.296.835-1.725 1.595-2.387 1.693-.614.092-1.391.131-2.245-.141-.518-.165-1.183-.384-2.034-.752-3.579-1.545-5.916-5.154-6.095-5.393-.179-.239-1.454-1.934-1.454-3.688 0-1.755.919-2.617 1.245-2.974.327-.358.712-.447.95-.447.238 0 .475.002.683.012.219.011.513-.083.803.613.297.715 1.01 2.467 1.099 2.646.089.179.148.387.03.626-.119.239-.178.387-.357.596-.178.209-.375.466-.535.626-.178.179-.364.373-.156.73.208.358.926 1.529 1.989 2.476 1.367 1.219 2.52 1.597 2.877 1.776.357.179.565.149.773-.09.208-.239.892-1.043 1.13-1.401.238-.358.476-.298.803-.179.327.12 2.081.982 2.438 1.161.357.179.595.268.684.417.089.149.089.863-.208 1.698z" />
              </svg>
              <span className="truncate">{t.detail.whatsappBtn}</span>
            </a>

            <button
              type="button"
              onClick={handleCopyLink}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold shadow-2xs transition active:scale-[0.98] cursor-pointer ${
                copied
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-moss/20 bg-white text-[var(--ink)] hover:bg-[var(--paper)]"
              }`}
            >
              {copied ? (
                <svg className="h-3.5 w-3.5 shrink-0 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="h-3.5 w-3.5 shrink-0 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
              )}
              <span className="truncate">{copied ? t.common.copied : t.detail.copyLink}</span>
            </button>
          </div>
        </div>

        <p className="mt-3 text-[11px] tabular-nums text-ink-soft">
          {copy.coordinates}: {listing.lat.toFixed(5)}, {listing.lng.toFixed(5)}
        </p>

        {posterOpen && (
          <PosterModal listing={listing} onClose={() => setPosterOpen(false)} />
        )}
        </div>

        {/* Dedicated Single-Pin Location Mini-Map Card (in right column when video exists) */}
        {listing.videoUrl ? miniMapCard : null}
      </div>

      {/* True 100% Full-Screen Map Overlay */}
      {mapExpanded && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 h-[100dvh] w-screen bg-white animate-in fade-in duration-150"
        >
          {/* Floating Top-Left Info + Directions Pill */}
          <div className="pointer-events-none absolute top-3 left-3 right-16 z-[400] flex items-center gap-2">
            <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-xl border border-black/10 bg-white/95 px-3 py-2 shadow-md backdrop-blur-md">
              <svg className="h-4 w-4 shrink-0 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-5.8-7-11a7 7 0 1 1 14 0c0 5.2-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.2" fill="currentColor" />
              </svg>
              <span className="truncate text-xs sm:text-sm font-semibold text-ink">
                {listing.name} — {listing.place}
              </span>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${listing.lat},${listing.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex h-7 items-center rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-900 hover:bg-blue-100 transition"
              >
                {copy.navigateBtn}
              </a>
            </div>
          </div>

          <div className="relative h-full w-full">
            <ListingMiniMap
              lat={listing.lat}
              lng={listing.lng}
              animal={listing.animal}
              tone={listing.tone}
              name={listing.name}
              place={listing.place}
              photoUrl={photos[Math.min(Math.max(0, listing.mainPhotoIndex ?? 0), Math.max(0, photos.length - 1))] || listing.photoIconUrl}
              zoom={16}
            />
            {/* Bottom-Right Traditional Collapse / Exit-Fullscreen Button */}
            <button
              type="button"
              onClick={() => setMapExpanded(false)}
              aria-label={t.common.close}
              title={t.common.close}
              className="absolute bottom-4 right-4 z-[400] flex h-10 w-10 items-center justify-center rounded-xl border border-black/15 bg-white/95 text-ink shadow-lg transition hover:bg-white hover:scale-105 active:scale-95 cursor-pointer"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Media Lightbox (Photos + Video with Infinite Loop) */}
      {lightboxOpen && activeMedia && (
        <div
          onClick={() => setLightboxOpen(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 backdrop-blur-md p-2 sm:p-4 animate-in fade-in duration-150"
        >
          {/* Counter Pill */}
          {hasMultiple && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-4 left-4 rounded-xl bg-white/12 px-3 py-1.5 text-xs sm:text-sm font-semibold text-white tabular-nums backdrop-blur-xs z-30"
            >
              {index + 1} / {mediaItems.length}
            </div>
          )}

          {/* Close Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(false);
            }}
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-white text-xl transition active:scale-95 touch-manipulation z-30 cursor-pointer"
            aria-label={t.common.close}
          >
            ✕
          </button>

          {/* Left / Right Navigation Zones (Full-height Facebook-style hit area) */}
          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Previous"
                className="group absolute left-0 inset-y-0 z-20 flex w-14 sm:w-24 items-center justify-start pl-2.5 sm:pl-5 transition hover:bg-gradient-to-r hover:from-white/[0.07] hover:to-transparent cursor-pointer"
              >
                <span className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs transition group-hover:bg-white/30 group-hover:scale-105 group-active:scale-95">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                aria-label="Next"
                className="group absolute right-0 inset-y-0 z-20 flex w-14 sm:w-24 items-center justify-end pr-2.5 sm:pr-5 transition hover:bg-gradient-to-l hover:from-white/[0.07] hover:to-transparent cursor-pointer"
              >
                <span className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs transition group-hover:bg-white/30 group-hover:scale-105 group-active:scale-95">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </button>
            </>
          )}

          <div className="relative flex flex-col items-center justify-center select-none pointer-events-none">
            <div
              ref={lightboxStageRef}
              className="flex h-[78vh] sm:h-[83vh] w-[94vw] sm:w-[min(88vw,1440px)] items-center justify-center pointer-events-none"
            >
              {activeMedia.type === "video" ? (
                <video
                  key={`lb-video-${activeMedia.src}`}
                  controls
                  autoPlay
                  playsInline
                  src={activeMedia.src}
                  onClick={(e) => e.stopPropagation()}
                  className="pointer-events-auto h-full w-full rounded-2xl bg-black object-contain shadow-2xl"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`lb-img-${activeMedia.src}`}
                  src={activeMedia.src}
                  alt={listing.name}
                  onClick={(e) => e.stopPropagation()}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    const stage = lightboxStageRef.current;
                    if (!stage || !img.naturalWidth || !img.naturalHeight) return;
                    const imgRatio = img.naturalWidth / img.naturalHeight;
                    const stageRatio = stage.clientWidth / stage.clientHeight;
                    setMediaFit(imgRatio > stageRatio ? "width" : "height");
                  }}
                  className={`pointer-events-auto rounded-2xl object-contain shadow-2xl ${
                    mediaFit === "width"
                      ? "w-full h-auto max-h-full"
                      : "h-full w-auto max-w-full"
                  }`}
                />
              )}
            </div>

            {hasMultiple && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto mt-3 flex gap-2.5 overflow-x-auto p-1 max-w-full"
              >
                {mediaItems.map((item, i) => (
                  <button
                    key={`lb-${item.type}-${item.src}-${i}`}
                    type="button"
                    onClick={() => setIndex(i)}
                    className={`relative overflow-hidden rounded-xl border-2 transition shrink-0 cursor-pointer ${
                      i === index
                        ? "border-emerald-400 ring-2 ring-emerald-400/50 scale-105"
                        : "border-transparent opacity-65 hover:opacity-100"
                    }`}
                  >
                    {item.type === "video" ? (
                      <div className="relative h-14 w-16 bg-black flex items-center justify-center">
                        <video
                          src={item.src}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-14 w-16 object-cover opacity-75 pointer-events-none"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[var(--moss)]">
                            <svg className="h-3.5 w-3.5 translate-x-[1px]" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </span>
                        </span>
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.src} alt="" className="h-14 w-16 object-cover" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
