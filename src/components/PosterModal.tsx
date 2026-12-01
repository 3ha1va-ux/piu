"use client";

import { useEffect } from "react";
import Image from "next/image";
import type { PetListing } from "@/data/listings-types";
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
  const photo =
    listing.photoUrls?.[0] ||
    listing.photoIconUrl ||
    (listing.animal === "ძაღლი" ? "/demo/dog-1.jpg" : "/demo/cat-1.jpg");

  const currentUrl = `https://piu.ge/gancxadeba/${encodeURIComponent(listing.id)}`;

  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-[var(--mist)] my-8">
        {/* Top Control Bar (Hidden during print) */}
        <div className="print:hidden flex items-center justify-between pb-4 mb-6 border-b border-[var(--mist)]">
          <div>
            <h3 className="font-display font-bold text-lg text-[var(--ink)]">
              {copy.modalTitle}
            </h3>
            <p className="text-xs text-[var(--ink-soft)]">
              {copy.modalSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-[var(--moss)] hover:bg-[var(--leaf)] text-white text-xs font-semibold rounded-xl transition shadow-sm flex items-center gap-2"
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
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] rounded-xl hover:bg-[var(--paper)] transition"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Printable Poster Container */}
        <div className="printable-poster border-4 border-[var(--ink)] p-6 sm:p-8 rounded-2xl text-center bg-white text-[var(--ink)]">
          {/* Main Headline */}
          <div
            className={`py-2 px-6 rounded-xl font-display font-black text-3xl sm:text-5xl tracking-wide uppercase inline-block mb-4 ${
              isLost
                ? "bg-red-600 text-white"
                : listing.tone === "found"
                ? "bg-emerald-600 text-white"
                : "bg-blue-600 text-white"
            }`}
          >
            {title}
          </div>

          {/* Reward Banner */}
          {listing.reward && (
            <div className="mb-4 py-1.5 px-4 bg-amber-400 text-amber-950 font-bold text-lg rounded-xl inline-block">
              🎁 {t.detail.reward}: {listing.reward}
            </div>
          )}

          {/* Big Photo */}
          <div className="mx-auto my-4 w-64 h-64 sm:w-80 sm:h-80 rounded-2xl overflow-hidden border-2 border-[var(--ink)] bg-[var(--paper)] relative">
            <Image
              src={photo}
              alt={listing.name || animalLabel(listing.animal)}
              fill
              className="object-cover"
              unoptimized
            />
          </div>

          {/* Pet Info */}
          <h2 className="text-2xl sm:text-3xl font-display font-bold mt-2">
            {listing.name || t.common.unknown} ({animalLabel(listing.animal)})
          </h2>
          {listing.breed && (
            <p className="text-sm font-semibold text-[var(--ink-soft)] mt-0.5">
              {t.detail.breed}: {listing.breed}
            </p>
          )}

          {/* Details Table */}
          <div className="my-4 max-w-md mx-auto text-sm border-t border-b border-gray-300 py-3 grid grid-cols-2 gap-2 text-left">
            <div>
              <span className="font-semibold">{copy.location}:</span> {listing.place}
            </div>
            {listing.eventDate && (
              <div>
                <span className="font-semibold">{t.detail.eventDate}:</span> {listing.eventDate}
              </div>
            )}
            {listing.color && (
              <div>
                <span className="font-semibold">{t.detail.color}:</span> {listing.color}
              </div>
            )}
            {listing.hasCollar === "კი" && (
              <div>
                <span className="font-semibold">{t.detail.collar}:</span> {copy.hasCollarYes}
              </div>
            )}
          </div>

          {/* Description */}
          {listing.description && (
            <p className="text-xs sm:text-sm text-gray-700 italic max-w-lg mx-auto mb-6">
              „{listing.description}“
            </p>
          )}

          {/* Contact Numbers in Huge Font */}
          <div className="bg-gray-100 p-4 rounded-2xl border-2 border-gray-300 max-w-lg mx-auto flex items-center justify-between gap-4">
            <div className="text-left">
              <p className="text-xs uppercase tracking-wider font-bold text-gray-500">
                {copy.callAnytime}
              </p>
              <p className="text-2xl sm:text-3xl font-black text-red-600 tracking-wider">
                {listing.contactPhone || "—"}
              </p>
              {listing.contactName && (
                <p className="text-xs text-gray-600 font-medium">{listing.contactName}</p>
              )}
            </div>

            {/* QR Code */}
            <div className="flex-shrink-0 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrCodeUrl}
                alt="QR Code"
                className="w-16 h-16 sm:w-20 sm:h-20 border border-gray-300 rounded-lg p-0.5"
              />
              <span className="text-[9px] text-gray-500 block mt-0.5">{copy.scanQr}</span>
            </div>
          </div>

          <div className="mt-4 text-[10px] text-gray-400 font-medium">
            {copy.footerTagline}
          </div>
        </div>
      </div>
    </div>
  );
}
