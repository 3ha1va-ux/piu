"use client";

import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n, type Locale } from "@/lib/i18n";

interface NotFoundCopy {
  eyebrow: string;
  heading: string;
  description: string;
  backToMap: string;
  browseListings: string;
}

const COPY: Record<Locale, NotFoundCopy> = {
  ka: {
    eyebrow: "შეცდომა 404",
    heading: "გვერდი ან განცხადება ვერ მოიძებნა",
    description:
      "შესაძლოა განცხადება უკვე დასრულდა და წაიშალა, ან ბმული არასწორად არის მითითებული.",
    backToMap: "რუკაზე დაბრუნება",
    browseListings: "განცხადებების ძებნა",
  },
  en: {
    eyebrow: "Error 404",
    heading: "Page or listing not found",
    description:
      "The listing may have already been resolved and removed, or the link might be incorrect.",
    backToMap: "Back to Map",
    browseListings: "Browse Listings",
  },
  ru: {
    eyebrow: "Ошибка 404",
    heading: "Страница или объявление не найдены",
    description:
      "Возможно, объявление уже закрыто и удалено, либо ссылка указана неверно.",
    backToMap: "Вернуться на карту",
    browseListings: "Поиск объявлений",
  },
};

export default function NotFound() {
  const { locale } = useI18n();
  const c = COPY[locale] ?? COPY.ka;

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--mist)]/50 text-[var(--moss)] shadow-2xs">
          <svg
            className="h-7 w-7"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-[var(--moss)]">
          {c.eyebrow}
        </p>
        <h1 className="mt-1.5 font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-[var(--ink)]">
          {c.heading}
        </h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--ink-soft)]">
          {c.description}
        </p>

        <div className="mt-6 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-xl bg-[var(--moss)] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--leaf)]"
          >
            {c.backToMap}
          </Link>
          <Link
            href="/dzieba"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-[var(--mist)] bg-white px-5 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--paper)]"
          >
            {c.browseListings}
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
