"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export default function SiteFooter() {
  const { t } = useI18n();

  return (
    <footer className="mt-10 border-t border-[var(--mist)]/80 bg-white py-6 text-xs text-[var(--ink-soft)]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-4 border-b border-[var(--mist)]/60">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-[family-name:var(--font-display)] text-lg font-bold text-[var(--ink)] hover:text-[var(--moss)] transition"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt=""
                className="h-5 w-5 shrink-0 object-contain"
              />
              <span>piu.ge</span>
            </Link>
            <span className="text-[11px] text-[var(--ink-soft)]">
              {t.footer.tagline}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium">
            <Link href="/dzieba" className="hover:text-[var(--moss)] transition">
              {t.nav.search}
            </Link>
            <Link href="/rchevebi" className="hover:text-[var(--moss)] transition">
              {t.nav.advice}
            </Link>
            <Link href="/wesebi" className="hover:text-[var(--moss)] transition">
              {t.nav.rulesFull}
            </Link>
            <Link href="/privacy" className="hover:text-[var(--moss)] transition">
              {t.nav.privacy}
            </Link>
            <LanguageSwitcher compact />
          </div>
        </div>

        <div className="pt-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-center sm:text-left">
          <p>© {new Date().getFullYear()} piu.ge — {t.footer.rights}</p>
          <p>
            {t.footer.support}{" "}
            <a
              href="mailto:support@piu.ge"
              className="font-semibold text-[var(--moss)] hover:underline"
            >
              support@piu.ge
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
