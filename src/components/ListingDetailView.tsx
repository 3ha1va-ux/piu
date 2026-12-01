"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import PosterModal from "@/components/PosterModal";
import type { ListingTone, PetListing } from "@/data/listings-types";
import { toneColor } from "@/lib/markerStyles";
import { useI18n, type Locale } from "@/lib/i18n";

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
  const copy = COPY[locale];
  const [posterOpen, setPosterOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const photos = (listing.photoUrls ?? []).slice(0, 4);
  type MediaItem = { type: "photo"; src: string } | { type: "video"; src: string };
  const mediaItems: MediaItem[] = [
    ...photos.map((src): MediaItem => ({ type: "photo", src })),
    ...(listing.videoUrl
      ? [{ type: "video" as const, src: listing.videoUrl }]
      : []),
  ];
  const [index, setIndex] = useState(() =>
    Math.min(
      Math.max(0, listing.mainPhotoIndex ?? 0),
      Math.max(0, photos.length - 1),
    ),
  );
  const activeMedia = mediaItems[index] ?? mediaItems[0] ?? null;
  const activePhotoSrc =
    activeMedia?.type === "photo" ? activeMedia.src : null;
  const eventLabel = formatDate(listing.eventDate);
  const createdLabel = formatDate(listing.createdAt);

  // Record listing view once per browser session
  useEffect(() => {
    if (!listing?.id) return;
    const sessionKey = `viewed_${listing.id}`;
    if (typeof window !== "undefined") {
      try {
        if (!sessionStorage.getItem(sessionKey)) {
          sessionStorage.setItem(sessionKey, "1");
          fetch("/api/listings/view", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: listing.id }),
          }).catch(() => {});
        }
      } catch {
        // ignore
      }
    }
  }, [listing?.id]);

  // Lightbox keyboard navigation (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowRight" && photos.length > 1) {
        setIndex((prev) => (prev + 1) % photos.length);
      } else if (e.key === "ArrowLeft" && photos.length > 1) {
        setIndex((prev) => (prev - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, photos.length]);

  const shareUrl = `https://piu.ge/gancxadeba/${encodeURIComponent(listing.id)}`;

  const handleCopyLink = async () => {
    try {
      const urlToCopy =
        typeof window !== "undefined" && window.location.hostname !== "localhost"
          ? `${window.location.origin}/gancxadeba/${encodeURIComponent(listing.id)}`
          : shareUrl;
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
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

  return (
    <article className="grid w-full gap-5 lg:grid-cols-[1.15fr_0.85fr] items-start">
      <div>
        <div className="overflow-hidden rounded-2xl border border-moss/10 bg-white shadow-[0_8px_32px_rgba(20,32,28,0.06)]">
          {activeMedia?.type === "video" ? (
            <div className="relative bg-black">
              <video
                key={activeMedia.src}
                controls
                playsInline
                autoPlay
                className="h-[280px] w-full bg-black object-contain md:h-[380px]"
                src={activeMedia.src}
              />
            </div>
          ) : activePhotoSrc ? (
            <div
              onClick={() => setLightboxOpen(true)}
              className="relative group cursor-zoom-in"
              role="button"
              tabIndex={0}
              aria-label={copy.zoomAria}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setLightboxOpen(true);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhotoSrc}
                alt={listing.name}
                className="h-[280px] w-full object-cover md:h-[380px] transition-transform duration-300 group-hover:scale-[1.01]"
              />
              <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-xs text-white text-xs font-medium flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition shadow-xs pointer-events-none">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7" />
                </svg>
                <span>{copy.zoom}</span>
              </span>
            </div>
          ) : (
            <div className="flex h-[260px] items-center justify-center bg-mist text-moss">
              {copy.noPhoto}
            </div>
          )}
          {mediaItems.length > 1 ? (
            <div
              className={`grid gap-2 p-2.5 ${
                mediaItems.length >= 5 ? "grid-cols-5" : "grid-cols-4"
              }`}
            >
              {mediaItems.map((item, i) => (
                <button
                  key={`${listing.id}-${item.type}-${item.src}-${i}`}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`relative overflow-hidden rounded-lg border-2 transition cursor-pointer ${
                    i === index
                      ? "border-moss ring-2 ring-moss/20"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                >
                  {item.type === "video" ? (
                    <div className="relative h-16 w-full bg-black">
                      <video
                        src={item.src}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-16 w-full object-cover opacity-80 pointer-events-none"
                      />
                      <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/30 text-white">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[var(--moss)] shadow-sm">
                          <svg className="h-3.5 w-3.5 translate-x-[1px]" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </span>
                        <span className="mt-0.5 text-[9px] font-bold tracking-wide uppercase drop-shadow-xs">
                          {copy.videoLabel}
                        </span>
                      </span>
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.src} alt="" className="h-16 w-full object-cover" />
                  )}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="rounded-2xl border border-moss/10 bg-white/95 p-5 shadow-[0_8px_32px_rgba(20,32,28,0.06)] md:p-6">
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
        <p
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: toneColor(listing.tone) }}
        >
          {caption(listing.animal, listing.tone)}
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold text-ink md:text-3xl">
          {listing.name}
        </h1>
        <p className="mt-1 text-sm sm:text-base text-ink-soft">{listing.place}</p>

        {listing.description ? (
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">
            {listing.description}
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
          {listing.contactSocial ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">Facebook / Viber</dt>
              <dd className="max-w-[60%] break-all text-right font-medium text-ink">
                {listing.contactSocial}
              </dd>
            </div>
          ) : null}
        </dl>

        {listing.contactPhone && listing.status !== "resolved" && listing.status !== "adopted" ? (
          <a
            href={`tel:${listing.contactPhone}`}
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
            className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-moss/20 bg-white px-4 text-xs sm:text-sm font-semibold text-ink transition hover:bg-paper"
          >
            {t.detail.openOnMap}
          </Link>
          <button
            type="button"
            onClick={() => setPosterOpen(true)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-moss/20 bg-white px-3.5 text-xs sm:text-sm font-semibold text-ink transition hover:bg-paper active:scale-95 touch-manipulation cursor-pointer"
            title={copy.posterTitle}
          >
            <svg className="w-4 h-4 text-moss" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span>{copy.posterShort}</span>
          </button>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${listing.lat},${listing.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 px-3.5 text-xs sm:text-sm font-semibold text-blue-900 transition"
            title={t.map.routeTitle}
          >
            <svg className="w-4 h-4 text-[#4285F4] shrink-0" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
            </svg>
            <span>{copy.navigateBtn}</span>
          </a>
        </div>

        {/* Social Share Section */}
        <div className="mt-3.5 rounded-xl bg-[var(--paper)]/60 p-3 border border-moss/10 space-y-2">
          <p className="text-xs font-semibold text-[var(--ink)]">
            {copy.sharePrompt}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-semibold hover:opacity-90 transition"
              title={copy.shareFacebook}
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
              </svg>
              <span>Facebook</span>
            </a>

            <a
              href={`viber://forward?text=${encodeURIComponent(shareText + " " + shareUrl)}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#7360F2] text-white text-xs font-semibold hover:opacity-90 transition"
              title={copy.shareViber}
            >
              <span>{t.detail.viberBtn}</span>
            </a>

            <a
              href={`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText + " " + shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#25D366] text-white text-xs font-semibold hover:opacity-90 transition"
              title={copy.shareWhatsapp}
            >
              <span>{t.detail.whatsappBtn}</span>
            </a>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--mist)] bg-white hover:bg-[var(--paper)] text-[var(--ink)] text-xs font-medium transition cursor-pointer"
            >
              <span>{copied ? `✓ ${t.common.copied}` : t.detail.copyLink}</span>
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

      {/* Full-Screen Photo Zoom Lightbox */}
      {lightboxOpen && activePhotoSrc && (
        <div
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-in fade-in duration-150"
        >
          <button
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/25 text-white text-2xl transition active:scale-95 touch-manipulation z-10"
            aria-label={t.common.close}
          >
            ✕
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[85vh] flex flex-col items-center select-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activePhotoSrc}
              alt={listing.name}
              className="max-w-full max-h-[75vh] rounded-2xl object-contain shadow-2xl"
            />
            {photos.length > 1 && (
              <div className="mt-4 flex gap-2.5 overflow-x-auto p-1.5 max-w-full">
                {photos.map((src, i) => (
                  <button
                    key={`lb-${src}-${i}`}
                    onClick={() => setIndex(i)}
                    className={`overflow-hidden rounded-xl border-2 transition shrink-0 ${
                      i === index
                        ? "border-emerald-400 ring-2 ring-emerald-400/50 scale-105"
                        : "border-transparent opacity-60 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-14 w-14 object-cover" />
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
