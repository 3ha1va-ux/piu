"use client";

import { LOCALES, useI18n, type Locale } from "@/lib/i18n";

const LABELS: Record<Locale, string> = {
  ka: "ქარ",
  en: "EN",
  ru: "РУ",
};

const FULL_NAMES: Record<Locale, string> = {
  ka: "ქართული",
  en: "English",
  ru: "Русский",
};

export default function LanguageSwitcher({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const { locale, setLocale } = useI18n();

  return (
    <div
      role="group"
      aria-label="Language"
      className={`inline-flex items-center rounded-xl border border-ink/10 bg-paper/80 p-0.5 ${className}`}
    >
      {LOCALES.map((code) => {
        const active = locale === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLocale(code)}
            title={FULL_NAMES[code]}
            aria-pressed={active}
            className={`rounded-lg font-semibold transition cursor-pointer ${
              compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
            } ${
              active
                ? "bg-white text-[var(--moss)] shadow-2xs ring-1 ring-ink/8"
                : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
            }`}
          >
            {LABELS[code]}
          </button>
        );
      })}
    </div>
  );
}
