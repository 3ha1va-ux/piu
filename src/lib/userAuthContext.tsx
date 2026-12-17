"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";
import { getDictionary, useI18n, type Locale } from "@/lib/i18n";
import { trackFailureEvent } from "@/lib/trackAction";

export interface UserProfile {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  provider?: string;
}

interface UserAuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthModalOpen: boolean;
  authError: string | null;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
  sendEmailLink: (email: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  updateProfileName: (newName: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const UserAuthContext = createContext<UserAuthContextType | undefined>(undefined);
const SESSION_RETURN_TO_KEY = "piu_auth_return_to";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getAuthUrlError(): string | null {
  if (typeof window === "undefined") return null;

  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const searchParams = new URLSearchParams(window.location.search);

  return (
    hashParams.get("error_description") ||
    searchParams.get("error_description") ||
    hashParams.get("error_code") ||
    searchParams.get("error_code") ||
    hashParams.get("error") ||
    searchParams.get("error")
  );
}

function cleanAuthUrlParams(): void {
  if (typeof window === "undefined") return;

  const rawHash = window.location.hash;
  const hasAuthHash =
    rawHash.includes("access_token=") ||
    rawHash.includes("refresh_token=") ||
    rawHash.includes("error=") ||
    rawHash.includes("error_description=") ||
    rawHash.includes("error_code=") ||
    rawHash.includes("type=");

  const nextHash = hasAuthHash ? "" : rawHash;

  const searchParams = new URLSearchParams(window.location.search);
  let searchChanged = false;
  for (const key of ["code", "error", "error_code", "error_description"]) {
    if (searchParams.has(key)) {
      searchParams.delete(key);
      searchChanged = true;
    }
  }

  if (!hasAuthHash && !searchChanged) return;

  const searchStr = searchParams.toString();
  const nextSearch = searchStr ? `?${searchStr}` : "";
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${nextSearch}${nextHash}`,
  );
}

const RETURN_TO_MAX_AGE_MS = 15 * 60 * 1000;

function saveReturnPath(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const currentPath = `${window.location.pathname}${window.location.search}`;
  try {
    if (currentPath && currentPath !== "/") {
      const payload = JSON.stringify({ path: currentPath, at: Date.now() });
      sessionStorage.setItem(SESSION_RETURN_TO_KEY, payload);
      localStorage.setItem(SESSION_RETURN_TO_KEY, payload);
    } else {
      sessionStorage.removeItem(SESSION_RETURN_TO_KEY);
      localStorage.removeItem(SESSION_RETURN_TO_KEY);
    }
  } catch {
    // ignore storage errors
  }
  // Always redirect to the whitelisted Site URL origin so Supabase OAuth
  // never drops the callback on subpaths; consumeReturnPathIfNeeded restores currentPath.
  return window.location.origin;
}

function consumeReturnPathIfNeeded(): void {
  if (typeof window === "undefined") return;
  try {
    const raw =
      sessionStorage.getItem(SESSION_RETURN_TO_KEY) ||
      localStorage.getItem(SESSION_RETURN_TO_KEY);
    if (!raw) return;
    sessionStorage.removeItem(SESSION_RETURN_TO_KEY);
    localStorage.removeItem(SESSION_RETURN_TO_KEY);

    let returnTo = raw;
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw) as { path?: string; at?: number };
      if (!parsed.path || (parsed.at && Date.now() - parsed.at > RETURN_TO_MAX_AGE_MS)) {
        return;
      }
      returnTo = parsed.path;
    }

    const currentPath = `${window.location.pathname}${window.location.search}`;
    if (
      returnTo.startsWith("/") &&
      !returnTo.startsWith("//") &&
      returnTo !== currentPath
    ) {
      window.location.replace(returnTo);
    }
  } catch {
    // ignore storage errors
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapSupabaseUser(rawUser: any): UserProfile {
  const meta = rawUser.user_metadata || {};
  return {
    id: rawUser.id,
    email: rawUser.email || "",
    name:
      meta.display_name ||
      meta.full_name ||
      meta.name ||
      rawUser.email?.split("@")[0] ||
      "მომხმარებელი",
    avatarUrl: meta.avatar_url || meta.picture,
    provider: rawUser.app_metadata?.provider || "email",
  };
}

function translateAuthError(msg: string, locale: Locale = "ka"): string {
  const a = getDictionary(locale).auth;
  const lower = msg.toLowerCase();
  if (
    lower.includes("valid email") ||
    lower.includes("invalid email") ||
    lower.includes("unable to validate email") ||
    lower.includes("email_address_invalid")
  ) {
    return a.errInvalidEmail;
  }
  if (lower.includes("60 seconds") || lower.includes("security purposes")) {
    return a.errWait60;
  }
  if (
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("too many requests")
  ) {
    return a.errRateLimit;
  }
  if (lower.includes("provider is not enabled")) {
    return a.errGoogleDisabled;
  }
  if (
    lower.includes("access_denied") ||
    lower.includes("user denied") ||
    lower.includes("popup_closed")
  ) {
    return a.errCancelled;
  }
  if (lower.includes("signups not allowed") || lower.includes("signup_disabled")) {
    return a.errSignupDisabled;
  }
  if (lower.includes("redirect_to") || lower.includes("redirect url")) {
    return a.errRedirect;
  }
  if (
    lower.includes("token has expired") ||
    lower.includes("otp_expired") ||
    lower.includes("invalid otp") ||
    lower.includes("invalid token") ||
    lower.includes("invalid") ||
    lower.includes("expired")
  ) {
    return a.errExpired;
  }
  return msg;
}

export function UserAuthProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const localeRef = useRef<Locale>(locale);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Initialize session from Supabase client
  useEffect(() => {
    let mounted = true;
    const urlError = getAuthUrlError();

    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (!mounted) return;
      if (!error && session?.user) {
        setUser(mapSupabaseUser(session.user));
        setIsAuthModalOpen(false);
        setAuthError(null);
        cleanAuthUrlParams();
        consumeReturnPathIfNeeded();
      } else {
        setUser(null);
        if (urlError || error) {
          const rawErr = urlError || error?.message || "ავტორიზაცია ვერ მოხერხდა.";
          setAuthError(translateAuthError(rawErr, localeRef.current));
          setIsAuthModalOpen(true);
          cleanAuthUrlParams();
          trackFailureEvent({
            context: "auth_callback",
            message: rawErr,
          });
        }
      }
      setIsLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        setUser(mapSupabaseUser(session.user));
        setIsAuthModalOpen(false);
        setAuthError(null);
        cleanAuthUrlParams();
        consumeReturnPathIfNeeded();
      } else {
        setUser(null);
      }
      setIsLoading(false);
    });

    const syncSession = () => {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!mounted) return;
        if (session?.user) {
          setUser(mapSupabaseUser(session.user));
          setIsAuthModalOpen(false);
          setAuthError(null);
        }
      });
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key && (e.key.startsWith("sb-") || e.key.includes("supabase"))) {
        syncSession();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncSession();
      }
    };

    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const openAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setAuthError(null);
  }, []);
  const clearAuthError = useCallback(() => setAuthError(null), []);

  const sendEmailLink = useCallback(async (email: string) => {
    try {
      setAuthError(null);
      const a = getDictionary(locale).auth;
      const cleanEmail = email.trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanEmail)) {
        return { ok: false, error: a.errInvalidEmail };
      }

      const emailRedirectTo = saveReturnPath();

      const res = await fetch("/api/auth/send-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          redirectTo: emailRedirectTo,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        if (data.code === "email_daily_limit") {
          return { ok: false, error: a.errEmailDailyLimit };
        }
        if (data.code === "ip_rate_limit") {
          return { ok: false, error: a.errIpRateLimit };
        }
        if (data.code === "cooldown_60s") {
          return { ok: false, error: a.errWait60 };
        }
        if (data.code === "blocked") {
          return { ok: false, error: a.errBlocked };
        }
        if (data.code === "invalid_email") {
          return { ok: false, error: a.errInvalidEmail };
        }
        return {
          ok: false,
          error: translateAuthError(data.error || a.errSendFailed, locale),
        };
      }

      return { ok: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: translateAuthError(message, locale) };
    }
  }, [locale]);

  const loginWithGoogle = useCallback(async () => {
    try {
      setAuthError(null);
      const redirectTo = saveReturnPath();

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          queryParams: {
            prompt: "select_account",
          },
          redirectTo,
        },
      });

      if (error) {
        return { ok: false, error: translateAuthError(error.message, locale) };
      }

      return { ok: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: translateAuthError(message, locale) };
    }
  }, [locale]);

  const updateProfileName = useCallback(async (newName: string) => {
    try {
      const cleanName = newName.trim().replace(/\s+/g, " ");
      const dict = getDictionary(locale).auth;
      if (cleanName.length < 2) {
        return {
          ok: false,
          error: dict.errNameMin,
        };
      }
      if (cleanName.length > 40) {
        return {
          ok: false,
          error: dict.errNameMax,
        };
      }

      const { data, error } = await supabase.auth.updateUser({
        data: {
          display_name: cleanName,
          full_name: cleanName,
        },
      });

      if (error) {
        return { ok: false, error: translateAuthError(error.message, locale) };
      }

      if (data.user) {
        setUser(mapSupabaseUser(data.user));
      } else {
        setUser((prev) => (prev ? { ...prev, name: cleanName } : prev));
      }

      return { ok: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: translateAuthError(message, locale) };
    }
  }, [locale]);

  const logout = useCallback(async () => {
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch (err) {
      console.warn("Logout error:", err);
    } finally {
      setUser(null);
      if (typeof window !== "undefined") {
        // Remove Supabase localStorage tokens and URL hash
        try {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && (key.startsWith("sb-") || key.includes("supabase"))) {
              localStorage.removeItem(key);
            }
          }
        } catch {
          // ignore storage error
        }
        cleanAuthUrlParams();
      }
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthModalOpen,
      authError,
      openAuthModal,
      closeAuthModal,
      clearAuthError,
      sendEmailLink,
      loginWithGoogle,
      updateProfileName,
      logout,
    }),
    [
      user,
      isLoading,
      isAuthModalOpen,
      authError,
      openAuthModal,
      closeAuthModal,
      clearAuthError,
      sendEmailLink,
      loginWithGoogle,
      updateProfileName,
      logout,
    ],
  );

  return (
    <UserAuthContext.Provider value={value}>
      {children}
    </UserAuthContext.Provider>
  );
}

export function useUserAuth() {
  const context = useContext(UserAuthContext);
  if (!context) {
    throw new Error("useUserAuth must be used within a UserAuthProvider");
  }
  return context;
}
