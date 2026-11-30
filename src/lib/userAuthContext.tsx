"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";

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
  sendEmailOtp: (email: string) => Promise<{ ok: boolean; error?: string }>;
  verifyEmailOtp: (
    email: string,
    token: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  updateProfileName: (newName: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const UserAuthContext = createContext<UserAuthContextType | undefined>(undefined);
const SESSION_RETURN_TO_KEY = "piu_auth_return_to";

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

function saveReturnPath(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const currentPath = `${window.location.pathname}${window.location.search}`;
  try {
    if (currentPath && currentPath !== "/") {
      sessionStorage.setItem(SESSION_RETURN_TO_KEY, currentPath);
    } else {
      sessionStorage.removeItem(SESSION_RETURN_TO_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return `${window.location.origin}${currentPath}`;
}

function consumeReturnPathIfNeeded(): void {
  if (typeof window === "undefined") return;
  try {
    const returnTo = sessionStorage.getItem(SESSION_RETURN_TO_KEY);
    if (!returnTo) return;
    sessionStorage.removeItem(SESSION_RETURN_TO_KEY);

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

function translateAuthError(msg: string): string {
  const lower = msg.toLowerCase();
  if (
    lower.includes("valid email") ||
    lower.includes("invalid email") ||
    lower.includes("unable to validate email") ||
    lower.includes("email_address_invalid")
  ) {
    return "გთხოვთ მიუთითოთ სწორი ელფოსტის მისამართი.";
  }
  if (
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("60 seconds") ||
    lower.includes("security purposes") ||
    lower.includes("too many requests")
  ) {
    return "უსაფრთხოების მიზნით, კოდის ხელახლა მოთხოვნა შეგიძლიათ 60 წამში ერთხელ.";
  }
  if (lower.includes("provider is not enabled")) {
    return "Google ავტორიზაცია ჯერ გააქტიურებული არ არის. გთხოვთ გამოიყენოთ ელფოსტა.";
  }
  if (
    lower.includes("access_denied") ||
    lower.includes("user denied") ||
    lower.includes("popup_closed")
  ) {
    return "ავტორიზაცია გაუქმდა. გთხოვთ სცადოთ თავიდან.";
  }
  if (lower.includes("signups not allowed") || lower.includes("signup_disabled")) {
    return "ახალი ანგარიშის რეგისტრაცია დროებით შეზღუდულია.";
  }
  if (lower.includes("redirect_to") || lower.includes("redirect url")) {
    return "გადამისამართების მისამართი არასწორია. გთხოვთ დაუკავშირდეთ ადმინისტრაციას.";
  }
  if (
    lower.includes("token has expired") ||
    lower.includes("otp_expired") ||
    lower.includes("invalid otp") ||
    lower.includes("invalid token") ||
    lower.includes("invalid") ||
    lower.includes("expired")
  ) {
    return "კოდი არასწორია ან ვადა გაუვიდა. გთხოვთ სცადოთ თავიდან.";
  }
  return msg;
}

export function UserAuthProvider({ children }: { children: ReactNode }) {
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
          setAuthError(translateAuthError(urlError || error?.message || "ავტორიზაცია ვერ მოხერხდა."));
          setIsAuthModalOpen(true);
          cleanAuthUrlParams();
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

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const openAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setAuthError(null);
  }, []);
  const clearAuthError = useCallback(() => setAuthError(null), []);

  const sendEmailOtp = useCallback(async (email: string) => {
    try {
      setAuthError(null);
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes("@")) {
        return { ok: false, error: "გთხოვთ მიუთითოთ სწორი ელფოსტა." };
      }

      const emailRedirectTo = saveReturnPath();

      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
          emailRedirectTo,
        },
      });

      if (error) {
        return { ok: false, error: translateAuthError(error.message) };
      }

      return { ok: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: translateAuthError(message) };
    }
  }, []);

  const verifyEmailOtp = useCallback(async (email: string, token: string) => {
    try {
      setAuthError(null);
      const cleanEmail = email.trim().toLowerCase();
      const cleanToken = token.replace(/\D+/g, "");

      if (cleanToken.length < 6 || cleanToken.length > 8) {
        return { ok: false, error: "შეიყვანეთ მეილში მიღებული 6 ან 8-ნიშნა კოდი." };
      }

      const otpTypes = ["email", "signup", "magiclink"] as const;
      let lastErrorMessage = "კოდი არასწორია";

      for (const otpType of otpTypes) {
        const { data, error } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanToken,
          type: otpType,
        });

        if (!error && data.user) {
          setUser(mapSupabaseUser(data.user));
          setIsAuthModalOpen(false);
          setAuthError(null);
          return { ok: true };
        }

        if (error?.message) {
          lastErrorMessage = error.message;
          if (error.message.toLowerCase().includes("rate limit")) {
            break;
          }
        }
      }

      return {
        ok: false,
        error: translateAuthError(lastErrorMessage),
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: translateAuthError(message) };
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    try {
      setAuthError(null);
      const redirectTo = saveReturnPath();

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          queryParams: {
            prompt: "select_account",
            access_type: "offline",
          },
          redirectTo,
        },
      });

      if (error) {
        return { ok: false, error: translateAuthError(error.message) };
      }

      return { ok: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: translateAuthError(message) };
    }
  }, []);

  const updateProfileName = useCallback(async (newName: string) => {
    try {
      const cleanName = newName.trim().replace(/\s+/g, " ");
      if (cleanName.length < 2) {
        return {
          ok: false,
          error: "სახელი უნდა შედგებოდეს მინიმუმ 2 სიმბოლოსგან.",
        };
      }
      if (cleanName.length > 40) {
        return {
          ok: false,
          error: "სახელი არ უნდა აღემატებოდეს 40 სიმბოლოს.",
        };
      }

      const { data, error } = await supabase.auth.updateUser({
        data: {
          display_name: cleanName,
          full_name: cleanName,
        },
      });

      if (error) {
        return { ok: false, error: translateAuthError(error.message) };
      }

      if (data.user) {
        setUser(mapSupabaseUser(data.user));
      } else {
        setUser((prev) => (prev ? { ...prev, name: cleanName } : prev));
      }

      return { ok: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: translateAuthError(message) };
    }
  }, []);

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
      sendEmailOtp,
      verifyEmailOtp,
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
      sendEmailOtp,
      verifyEmailOtp,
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
