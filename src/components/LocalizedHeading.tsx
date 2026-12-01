"use client";

import { useI18n } from "@/lib/i18n";

export function SearchPageHeading() {
  const { t } = useI18n();
  return (
    <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--mist)]/80 pb-3">
      <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
        {t.search.pageTitle}
      </h1>
      <p className="text-xs sm:text-sm text-[var(--ink-soft)]">
        {t.search.pageSubtitle}
      </p>
    </div>
  );
}

export function CreatePageHeading() {
  const { t } = useI18n();
  return (
    <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 border-b border-[var(--mist)]/80 pb-3">
      <h1 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
        {t.create.pageTitle}
      </h1>
      <p className="text-xs sm:text-sm text-[var(--ink-soft)]">
        {t.create.pageSubtitle}
      </p>
    </div>
  );
}
