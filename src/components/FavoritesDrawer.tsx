"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useFavorites } from "@/lib/favorites";
import { getListingDisplayId } from "@/lib/listingId";
import { markerVisual } from "@/lib/markerStyles";
import { listingIconUrl } from "@/lib/listingMedia";
import { useI18n, type Locale } from "@/lib/i18n";
import type { PetListing } from "@/data/listings-types";

const COPY: Record<
  Locale,
  {
    title: string;
    subtitle: (count: number) => string;
    emptyTitle: string;
    emptyText: string;
    browseBtn: string;
    removeAria: string;
    resolvedBadge: string;
    adoptedBadge: string;
  }
> = {
  ka: {
    title: "ფავორიტები",
    subtitle: (n) => `${n} ფავორიტი ცხოველი`,
    emptyTitle: "ფავორიტებში ჯერ არაფერი გაქვს",
    emptyText:
      "დააჭირე გულის აიქონს (♡) ნებისმიერ განცხადებაზე, რომ ნებისმიერ დროს მარტივად გადაამოწმო მისი მდგომარეობა.",
    browseBtn: "განცხადებების ძებნა",
    removeAria: "ფავორიტებიდან წაშლა",
    resolvedBadge: "ნაპოვნია!",
    adoptedBadge: "გაჩუქდა!",
  },
  en: {
    title: "Saved listings",
    subtitle: (n) => `${n} saved ${n === 1 ? "pet" : "pets"}`,
    emptyTitle: "No saved listings yet",
    emptyText:
      "Tap the heart icon (♡) on any listing to keep track of pets you care about and check their status anytime.",
    browseBtn: "Browse listings",
    removeAria: "Remove from saved",
    resolvedBadge: "Reunited!",
    adoptedBadge: "Adopted!",
  },
  ru: {
    title: "Сохранённые объявления",
    subtitle: (n) => `Сохранено: ${n}`,
    emptyTitle: "Пока нет сохранённых объявлений",
    emptyText:
      "Нажмите на сердечко (♡) в любом объявлении, чтобы в любой момент проверить статус питомца.",
    browseBtn: "Поиск объявлений",
    removeAria: "Удалить из сохранённых",
    resolvedBadge: "Найден!",
    adoptedBadge: "Пристроен!",
  },
};

export default function FavoritesDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { locale, t, caption } = useI18n();
  const copy = COPY[locale] ?? COPY.ka;
  const { items, count, removeFavorite, updateFavoriteStatuses } = useFavorites();
  const checkedRef = useRef(false);

  // Close on Escape and lock body scroll while open
  useEffect(() => {
    if (!open) {
      checkedRef.current = false;
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  // Refresh live statuses once per open (auto-clean deleted listings & surface Resolved/Adopted badges)
  useEffect(() => {
    if (!open || items.length === 0 || checkedRef.current) return;
    checkedRef.current = true;
    const ac = new AbortController();

    (async () => {
      const updates = new Map<
        string,
        {
          status?: string;
          deleted?: boolean;
          name?: string;
          place?: string;
          iconUrl?: string;
        }
      >();
      await Promise.allSettled(
        items.slice(0, 20).map(async (item) => {
          try {
            const res = await fetch(
              `/api/listings/one?id=${encodeURIComponent(item.id)}`,
              { signal: ac.signal },
            );
            if (res.status === 404) {
              updates.set(item.id, { deleted: true });
              return;
            }
            if (!res.ok) return;
            const data = (await res.json()) as { listing?: PetListing };
            if (data.listing) {
              updates.set(item.id, {
                status: data.listing.status || "active",
                name: data.listing.name || item.name,
                place: data.listing.place || item.place,
                iconUrl: listingIconUrl(data.listing) || item.iconUrl,
              });
            }
          } catch {
            // ignore network/abort
          }
        }),
      );
      if (!ac.signal.aborted && updates.size > 0) {
        updateFavoriteStatuses(updates);
      }
    })();

    return () => ac.abort();
  }, [open, items, updateFavoriteStatuses]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[82dvh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-moss/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-moss/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-[family-name:var(--font-display)] text-base sm:text-lg font-bold text-ink">
                {copy.title}
              </h2>
              <p className="text-xs text-ink-soft">{copy.subtitle(count)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-ink-soft hover:bg-mist hover:text-ink transition cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-400">
                <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                </svg>
              </div>
              <p className="mt-3.5 text-sm font-bold text-ink">{copy.emptyTitle}</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-soft">
                {copy.emptyText}
              </p>
              <Link
                href="/dzieba"
                onClick={onClose}
                className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-moss px-5 text-xs sm:text-sm font-semibold text-white transition hover:bg-leaf"
              >
                {copy.browseBtn}
              </Link>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {items.map((item) => {
                const visual = markerVisual(item.animal, item.tone);
                const isResolved =
                  item.status === "resolved" || item.status === "adopted";
                return (
                  <li
                    key={item.id}
                    className="group relative flex items-center gap-3 rounded-2xl border border-moss/10 bg-paper/45 p-2.5 transition hover:border-moss/30 hover:bg-paper"
                  >
                    <Link
                      href={`/gancxadeba/${encodeURIComponent(item.id)}`}
                      onClick={onClose}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      {item.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.iconUrl}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-xl object-cover bg-mist"
                        />
                      ) : (
                        <div
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                          style={{ backgroundColor: visual.color }}
                        >
                          {visual.label}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="text-[11px] font-semibold uppercase tracking-wide"
                            style={{ color: visual.color }}
                          >
                            {caption(item.animal, item.tone)}
                          </span>
                          {isResolved && (
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              ✓ {item.status === "adopted" ? copy.adoptedBadge : copy.resolvedBadge}
                            </span>
                          )}
                          <span className="text-[10px] font-medium text-ink-soft tabular-nums">
                            {getListingDisplayId(item.id)}
                          </span>
                        </div>
                        <p className="truncate font-[family-name:var(--font-display)] text-sm sm:text-base font-bold text-ink">
                          {item.name}
                        </p>
                        <p className="truncate text-xs text-ink-soft">
                          {item.place}
                        </p>
                      </div>
                    </Link>

                    <button
                      type="button"
                      onClick={() => removeFavorite(item.id)}
                      aria-label={copy.removeAria}
                      title={copy.removeAria}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 transition active:scale-90 cursor-pointer"
                    >
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
