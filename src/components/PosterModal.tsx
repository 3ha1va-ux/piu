"use client";

import { useEffect } from "react";
import Image from "next/image";
import type { PetListing } from "@/data/listings-types";
import { getListingDisplayId } from "@/lib/listingId";
import { useI18n, type Locale } from "@/lib/i18n";

interface PosterModalProps {
  listing: PetListing | null;
  onClose: () => void;
}

const COPY: Record<
  Locale,
  {
    dialogAria: string;
    modalTitle: string;
    modalSubtitle: string;
    printBtn: string;
    headlineLost: string;
    headlineFound: string;
    headlineGift: string;
    location: string;
    hasCollarYes: string;
    callAnytime: string;
    scanQr: string;
    footerTagline: string;
  }
> = {
  ka: {
    dialogAria: "საბეჭდი ფლაერის გენერატორი",
    modalTitle: "სამძებრო პოსტერი (A4 Flyer)",
    modalSubtitle: "მზად არის დასაბეჭდად და ქუჩაში გასაკრავად",
    printBtn: "ამობეჭდვა",
    headlineLost: "დაიკარგა!",
    headlineFound: "ნაპოვნია!",
    headlineGift: "ჩუქდება!",
    location: "ლოკაცია",
    hasCollarYes: "აქვს",
    callAnytime: "დაგვიკავშირდით ნებისმიერ დროს:",
    scanQr: "სკანირება",
    footerTagline:
      "piu.ge — დაკარგული და ნაპოვნი ცხოველების ეროვნული პლატფორმა",
  },
  en: {
    dialogAria: "Printable flyer generator",
    modalTitle: "Printable Poster (A4 Flyer)",
    modalSubtitle: "Ready to print and post around your neighborhood",
    printBtn: "Print",
    headlineLost: "LOST!",
    headlineFound: "FOUND!",
    headlineGift: "ADOPT ME!",
    location: "Location",
    hasCollarYes: "Yes",
    callAnytime: "Contact us anytime:",
    scanQr: "Scan QR",
    footerTagline: "piu.ge — National lost & found pets platform in Georgia",
  },
  ru: {
    dialogAria: "Генератор печатного постера",
    modalTitle: "Постер для печати (A4)",
    modalSubtitle: "Готов к печати и расклейке на улице",
    printBtn: "Печать",
    headlineLost: "ПРОПАЛ!",
    headlineFound: "НАЙДЕН!",
    headlineGift: "В ДОБРЫЕ РУКИ!",
    location: "Локация",
    hasCollarYes: "Есть",
    callAnytime: "Звоните в любое время:",
    scanQr: "Сканировать",
    footerTagline: "piu.ge — национальная платформа поиска животных в Грузии",
  },
};

export default function PosterModal({ listing, onClose }: PosterModalProps) {
  const { locale, t, animalLabel } = useI18n();
  const copy = COPY[locale];

  useEffect(() => {
    if (!listing) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [listing, onClose]);

  if (!listing) return null;

  const handlePrint = () => {
    window.print();
  };

  const isLost = listing.tone === "lost";
  const title = isLost
    ? copy.headlineLost
    : listing.tone === "found"
    ? copy.headlineFound
    : copy.headlineGift;
  const coverIdx = listing.mainPhotoIndex ?? 0;
  const photo =
    listing.photoUrls?.[coverIdx] ||
    listing.photoUrls?.[0] ||
    listing.photoIconUrl ||
    (listing.animal === "ძაღლი" ? "/demo/dog-1.jpg" : "/demo/cat-1.jpg");

  const currentUrl = `https://piu.ge/gancxadeba/${encodeURIComponent(listing.id)}`;

  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=4&data=${encodeURIComponent(
    currentUrl
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.dialogAria}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-[var(--mist)] my-auto">
        {/* Top Control Bar (Hidden during print) */}
        <div className="print:hidden flex items-center justify-between gap-3 pb-4 mb-6 border-b border-[var(--mist)]">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-lg text-[var(--ink)]">
              {copy.modalTitle}
            </h3>
            <p className="text-xs text-[var(--ink-soft)]">
              {copy.modalSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-[var(--moss)] hover:bg-[var(--leaf)] text-white text-xs font-semibold rounded-xl transition shadow-sm flex items-center gap-2 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              <span>{copy.printBtn}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] rounded-xl hover:bg-[var(--paper)] transition cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Printable Poster Container — Street-Readable High-Contrast A4 Flyer */}
        <div className="printable-poster overflow-hidden rounded-2xl border-[4px] border-black bg-white text-black">
          {/* Full-Width High-Visibility Top Banner */}
          <div
            className={`w-full px-4 py-3.5 sm:py-4 text-center font-display font-black text-4xl sm:text-5xl print:text-[50px] leading-none tracking-wider uppercase ${
              isLost
                ? "bg-red-600 text-white"
                : listing.tone === "found"
                ? "bg-emerald-700 text-white"
                : "bg-sky-700 text-white"
            }`}
          >
            {title}
          </div>

          {/* Full-Width Reward Strip (only if user explicitly entered a reward) */}
          {listing.reward?.trim() && (
            <div className="w-full border-b-2 border-black bg-amber-300 px-4 py-2 text-center text-lg sm:text-xl font-black text-black tracking-wide">
              {t.detail.reward}: {listing.reward.trim()}
            </div>
          )}

          <div className="p-4 sm:p-6 flex flex-col gap-4">
            {/* Full-Width Large Hero Photo */}
            <div className="relative w-full aspect-[4/3] max-h-[360px] print:max-h-[390px] overflow-hidden rounded-xl border-2 border-black bg-neutral-100">
              <Image
                src={photo}
                alt={listing.name || animalLabel(listing.animal)}
                fill
                className="object-cover"
                unoptimized
              />
            </div>

            {/* Pet Name & Type */}
            <div className="text-center">
              <h2 className="font-display text-3xl sm:text-4xl print:text-[34px] font-black leading-tight text-black">
                {listing.name || t.common.unknown}{" "}
                <span className="font-bold text-black/75">
                  ({animalLabel(listing.animal)})
                </span>
              </h2>
              {listing.breed && (
                <p className="mt-1 text-base sm:text-lg font-bold text-black/80">
                  {t.detail.breed}: {listing.breed}
                </p>
              )}
            </div>

            {/* Full-Width High-Contrast Details Grid */}
            <div className="grid grid-cols-2 gap-x-5 gap-y-2 border-y-2 border-black/20 py-3 text-left text-sm sm:text-base text-black">
              <div className="col-span-2 sm:col-span-1">
                <span className="font-extrabold">{copy.location}:</span>{" "}
                <span className="font-medium">{listing.place}</span>
              </div>
              {listing.eventDate && (
                <div>
                  <span className="font-extrabold">{t.detail.eventDate}:</span>{" "}
                  <span className="font-medium tabular-nums">{listing.eventDate}</span>
                </div>
              )}
              {listing.color && (
                <div>
                  <span className="font-extrabold">{t.detail.color}:</span>{" "}
                  <span className="font-medium">{listing.color}</span>
                </div>
              )}
              {listing.hasCollar === "კი" && (
                <div>
                  <span className="font-extrabold">{t.detail.collar}:</span>{" "}
                  <span className="font-medium">{copy.hasCollarYes}</span>
                </div>
              )}
            </div>

            {/* Description (clamped to 3 lines so poster always stays 1 A4 page) */}
            {listing.description && (
              <p className="text-center text-sm sm:text-base font-medium leading-snug text-black/90 line-clamp-3">
                „{listing.description}“
              </p>
            )}

            {/* Giant High-Contrast Contact + QR Block */}
            <div className="flex items-center justify-between gap-4 rounded-2xl border-[3px] border-black bg-neutral-100 p-4 sm:p-5">
              <div className="min-w-0 text-left">
                <p className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-black/70">
                  {copy.callAnytime}
                </p>
                <p className="mt-1 text-3xl sm:text-5xl print:text-[42px] font-black leading-none tracking-wider text-red-600 tabular-nums">
                  {listing.contactPhone || "—"}
                </p>
                {listing.contactName && (
                  <p className="mt-1.5 text-sm sm:text-base font-bold text-black">
                    {listing.contactName}
                  </p>
                )}
              </div>

              {/* Large Crisp QR Code */}
              <div className="shrink-0 text-center">
                <div className="rounded-xl border-2 border-black bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrCodeUrl}
                    alt="QR Code"
                    className="h-24 w-24 sm:h-28 sm:w-28 block"
                  />
                </div>
                <span className="mt-1 block text-[11px] font-extrabold uppercase tracking-wide text-black">
                  {copy.scanQr}
                </span>
              </div>
            </div>

            {/* Footer Brand Strip */}
            <div className="flex items-center justify-between gap-3 text-xs font-bold tracking-wide text-black/70">
              <div className="flex items-center gap-2 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="piu.ge"
                  className="h-6 w-6 shrink-0 object-contain"
                />
                <span>{copy.footerTagline}</span>
              </div>
              <span className="shrink-0 tabular-nums font-extrabold text-black">
                ID {getListingDisplayId(listing.id)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
