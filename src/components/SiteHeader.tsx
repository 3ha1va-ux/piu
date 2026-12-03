"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUserAuth } from "@/lib/userAuthContext";
import { useFavorites } from "@/lib/favorites";
import { useI18n } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import FavoritesDrawer from "@/components/FavoritesDrawer";

function getUserInitials(name?: string, email?: string): string {
  const source = (name || "").trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = [...parts[0]!][0] || "";
      const second = [...parts[1]!][0] || "";
      return `${first}${second}`.toUpperCase();
    }
    return ([...source][0] || "U").toUpperCase();
  }
  const emailChar = [...(email || "").trim()][0];
  return (emailChar || "U").toUpperCase();
}

export default function SiteHeader() {
  const pathname = usePathname();
  const { user, openAuthModal, logout } = useUserAuth();
  const { t, locale } = useI18n();
  const { count: favCount } = useFavorites();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const showAvatarImage = Boolean(
    user?.avatarUrl && failedAvatarUrl !== user.avatarUrl,
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const navLinks = [
    { name: t.nav.map, href: "/" },
    { name: t.nav.search, href: "/dzieba" },
    { name: t.nav.advice, href: "/rchevebi" },
    { name: t.nav.rules, href: "/wesebi" },
  ];

  return (
    <header className="relative z-30 w-full border-b border-[var(--mist)]/70 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-2.5 sm:px-6 md:py-3">
        {/* Brand */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-[var(--ink)] md:text-2xl hover:opacity-90 transition"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt=""
            className="h-7 w-7 md:h-8 md:w-8 shrink-0 object-contain"
          />
          <span>piu.ge</span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`transition ${
                  isActive
                    ? "text-[var(--moss)] font-semibold"
                    : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                }`}
              >
                {link.name}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <div className="hidden lg:block">
            <LanguageSwitcher compact />
          </div>

          {/* Saved Favorites Button */}
          <button
            type="button"
            onClick={() => setFavoritesOpen(true)}
            aria-label={
              locale === "en"
                ? "Saved listings"
                : locale === "ru"
                ? "Избранное"
                : "შენახული განცხადებები"
            }
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--mist)] bg-white text-[var(--ink-soft)] hover:border-rose-200 hover:bg-rose-50/50 hover:text-rose-500 transition shadow-2xs cursor-pointer"
          >
            <svg
              className="h-4.5 w-4.5"
              fill={favCount > 0 ? "currentColor" : "none"}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
              />
            </svg>
            {favCount > 0 ? (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                {favCount}
              </span>
            ) : null}
          </button>

          {/* Add Listing Button */}
          <Link
            href="/gancxadeba"
            className="hidden sm:inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--moss)] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--leaf)]"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
            </svg>
            <span>{t.nav.addListing}</span>
          </Link>

          {/* User Auth Button */}
          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="flex h-10 items-center gap-2 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--paper)] transition shadow-2xs cursor-pointer"
              >
                {showAvatarImage && user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(user.avatarUrl || null)}
                    className="w-6 h-6 rounded-full object-cover ring-1 ring-[var(--mist)]"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-[var(--moss)] text-white flex items-center justify-center font-bold text-[10px] tracking-tight">
                    {getUserInitials(user.name, user.email)}
                  </div>
                )}
                <span className="hidden sm:inline max-w-[120px] truncate font-semibold">
                  {user.name || user.email.split("@")[0]}
                </span>
                <svg className="w-3.5 h-3.5 text-[var(--ink-soft)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white p-2 shadow-xl border border-[var(--mist)] text-sm animate-in fade-in duration-100">
                  <div className="px-3 py-2.5 border-b border-[var(--mist)]/60 text-xs">
                    <p className="font-semibold text-[var(--ink)] truncate">{user.name || t.common.user}</p>
                    <p className="text-[var(--ink-soft)] truncate mt-0.5">{user.email}</p>
                  </div>

                  <div className="py-1">
                    <Link
                      href="/profile"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--paper)] text-[var(--ink)] transition text-xs font-medium"
                    >
                      <svg className="w-4 h-4 text-[var(--moss)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      <span>{t.nav.profileCabinet}</span>
                    </Link>

                    <div className="lg:hidden px-3 py-2 border-t border-[var(--mist)]/60 mt-1 flex items-center justify-between">
                      <span className="text-xs text-[var(--ink-soft)]">{t.nav.language}</span>
                      <LanguageSwitcher compact />
                    </div>

                    <div className="border-t border-[var(--mist)]/60 my-1"></div>

                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-red-50 text-red-600 transition text-xs font-medium text-left cursor-pointer"
                    >
                      <svg className="w-4 h-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      <span>{t.nav.logout}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={openAuthModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--mist)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] shadow-xs transition hover:bg-[var(--paper)] cursor-pointer"
            >
              <svg className="w-4 h-4 text-[var(--ink-soft)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span>{t.nav.login}</span>
            </button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--ink)] hover:bg-[var(--paper)] transition active:scale-95 touch-manipulation"
            aria-label={t.nav.menu}
            aria-expanded={mobileMenuOpen}
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[var(--mist)]/70 bg-white/95 backdrop-blur-md px-4 py-3 space-y-2 text-sm shadow-lg animate-in slide-in-from-top-2 duration-150">
          <div className="flex items-center justify-between px-3.5 py-1.5">
            <span className="text-xs font-semibold text-[var(--ink-soft)]">{t.nav.language}</span>
            <LanguageSwitcher compact />
          </div>
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? "bg-emerald-50 text-[var(--moss)] font-semibold"
                    : "text-[var(--ink)] hover:bg-[var(--paper)]"
                }`}
              >
                {link.name}
              </Link>
            );
          })}
          <div className="border-t border-[var(--mist)]/60 pt-2 space-y-1">
            {user ? (
              <>
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-[var(--ink)] font-medium rounded-xl hover:bg-[var(--paper)]"
                >
                  <svg className="w-4 h-4 text-[var(--moss)] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <span>{t.nav.profileCabinet}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 text-left px-3.5 py-2 text-xs text-red-600 font-medium rounded-lg hover:bg-red-50"
                >
                  <svg className="w-4 h-4 text-red-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span className="truncate">{t.nav.logout} ({user.email})</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuthModal();
                }}
                className="w-full flex items-center gap-2.5 text-left px-3.5 py-2.5 text-sm text-[var(--ink)] font-medium rounded-xl hover:bg-[var(--paper)]"
              >
                <svg className="w-4 h-4 text-[var(--moss)] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                <span>{t.nav.loginOrRegister}</span>
              </button>
            )}
            <Link
              href="/privacy"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] font-medium rounded-lg hover:bg-[var(--paper)]"
            >
              <svg className="w-4 h-4 text-[var(--ink-soft)] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>{t.nav.privacy}</span>
            </Link>
          </div>
          <div className="pt-1">
            <Link
              href="/gancxadeba"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] text-white font-semibold text-sm shadow-sm transition active:scale-[0.99] touch-manipulation"
            >
              <span>+</span>
              <span>{t.nav.addListing}</span>
            </Link>
          </div>
        </div>
      )}
      <FavoritesDrawer
        open={favoritesOpen}
        onClose={() => setFavoritesOpen(false)}
      />
    </header>
  );
}
