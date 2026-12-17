"use client";

import { useState, useEffect } from "react";
import { useUserAuth } from "@/lib/userAuthContext";
import { useI18n } from "@/lib/i18n";
import { trackFailureEvent } from "@/lib/trackAction";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function AuthModal() {
  const { isAuthModalOpen } = useUserAuth();
  if (!isAuthModalOpen) return null;
  return <AuthModalContent />;
}

function AuthModalContent() {
  const {
    authError,
    closeAuthModal,
    clearAuthError,
    sendEmailLink,
    loginWithGoogle,
  } = useUserAuth();
  const { t } = useI18n();

  const [step, setStep] = useState<"google" | "email" | "sent">("google");
  const [email, setEmail] = useState("");
  const [submittingAction, setSubmittingAction] = useState<
    "google" | "email" | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resentNotice, setResentNotice] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const isSubmitting = submittingAction !== null;
  const displayedError = errorMessage || authError;
  const normalizedEmail = email.trim().toLowerCase();
  const isGmail =
    normalizedEmail.endsWith("@gmail.com") ||
    normalizedEmail.endsWith("@googlemail.com");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeAuthModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeAuthModal]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleGoogleClick = async () => {
    setSubmittingAction("google");
    setErrorMessage(null);
    setResentNotice(false);
    clearAuthError();
    const res = await loginWithGoogle();
    if (!res.ok) {
      setSubmittingAction(null);
      if (res.error) {
        setErrorMessage(res.error);
        trackFailureEvent({
          context: "auth_google",
          message: res.error,
        });
      }
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setErrorMessage(t.auth.errInvalidEmail);
      return;
    }

    setSubmittingAction("email");
    setErrorMessage(null);
    setResentNotice(false);
    clearAuthError();

    const res = await sendEmailLink(cleanEmail);
    setSubmittingAction(null);

    if (res.ok) {
      setEmail(cleanEmail);
      setStep("sent");
      setCountdown(60);
    } else {
      const msg = res.error || t.auth.errSendFailed;
      setErrorMessage(msg);
      trackFailureEvent({
        context: "auth_email",
        message: `${msg} (${cleanEmail})`,
      });
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || isSubmitting) return;
    setSubmittingAction("email");
    setErrorMessage(null);
    setResentNotice(false);
    clearAuthError();
    const cleanEmail = email.trim().toLowerCase();
    const res = await sendEmailLink(cleanEmail);
    setSubmittingAction(null);

    if (res.ok) {
      setCountdown(60);
      setResentNotice(true);
    } else {
      const msg = res.error || t.auth.errResendFailed;
      setErrorMessage(msg);
      trackFailureEvent({
        context: "auth_email",
        message: `${msg} (${cleanEmail})`,
      });
    }
  };

  return (
    <div
      onClick={closeAuthModal}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
    >
      <div
        className="relative w-full max-w-md bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-[var(--mist)] text-[var(--ink)] my-auto transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={closeAuthModal}
          className="absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper)] transition active:scale-95 touch-manipulation cursor-pointer"
          aria-label={t.common.close}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="text-center mb-5 pt-1 sm:pt-0">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[var(--paper)] text-[var(--moss)] mb-3 shadow-xs">
            {step === "sent" ? (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            )}
          </div>
          <h2 id="auth-modal-title" className="text-2xl font-bold font-display text-[var(--ink)] tracking-tight">
            {step === "sent" ? t.auth.sentTitle : t.auth.title}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ink-soft)] mt-1.5 leading-relaxed">
            {step === "sent" ? t.auth.sentSubtitle : t.auth.subtitle}
          </p>
        </div>

        {displayedError && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm leading-relaxed flex items-start gap-2">
            <svg className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>{displayedError}</span>
          </div>
        )}

        {step === "google" && (
          <div className="space-y-3.5">
            <button
              onClick={handleGoogleClick}
              disabled={isSubmitting}
              type="button"
              className="w-full flex items-center justify-center gap-3 h-12 px-4 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] text-white font-semibold text-sm sm:text-[15px] transition shadow-md shadow-[var(--moss)]/20 active:scale-[0.99] touch-manipulation disabled:opacity-50 cursor-pointer"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white shadow-2xs">
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
              </span>
              <span>
                {submittingAction === "google"
                  ? t.auth.googleRedirecting
                  : t.auth.googleBtn}
              </span>
            </button>

            <div className="relative flex py-0.5 items-center">
              <div className="flex-grow border-t border-[var(--mist)]"></div>
              <span className="flex-shrink mx-3 text-xs text-[var(--ink-soft)] font-medium">
                {t.auth.orEmailDivider}
              </span>
              <div className="flex-grow border-t border-[var(--mist)]"></div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setErrorMessage(null);
                clearAuthError();
                setStep("email");
              }}
              className="w-full flex items-center justify-center h-11 px-4 rounded-xl border border-[var(--mist)] bg-[var(--paper)]/55 hover:bg-[var(--paper)] text-[var(--ink-soft)] hover:text-[var(--ink)] text-sm font-medium transition active:scale-[0.99] touch-manipulation cursor-pointer"
            >
              <span>{t.auth.otherMethodBtn}</span>
            </button>
          </div>
        )}

        {step === "email" && (
          <div className="space-y-4">
            <form onSubmit={handleSendEmail} className="space-y-3.5">
              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  {t.auth.emailLabel}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-soft)]">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.206" />
                    </svg>
                  </span>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoFocus
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 h-12 text-base sm:text-sm rounded-xl border border-[var(--mist)] focus:border-[var(--moss)] focus:ring-2 focus:ring-[var(--moss)]/20 outline-none transition bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !email.trim()}
                className="w-full h-12 px-4 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] text-white text-sm sm:text-base font-semibold transition shadow-sm active:scale-[0.99] touch-manipulation disabled:opacity-50 cursor-pointer"
              >
                {submittingAction === "email" ? t.auth.sending : t.auth.sendLinkBtn}
              </button>
            </form>

            <div className="text-center">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setErrorMessage(null);
                  clearAuthError();
                  setStep("google");
                }}
                className="text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] transition cursor-pointer"
              >
                {t.auth.backToGoogle}
              </button>
            </div>
          </div>
        )}

        {step === "sent" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-center">
              <p className="text-xs font-medium text-emerald-800">
                {resentNotice ? t.auth.resentTo : t.auth.sentTo}
              </p>
              <p className="mt-0.5 text-sm font-bold text-emerald-950 break-all">
                {email}
              </p>
            </div>

            <div className="rounded-2xl bg-[var(--paper)] px-4 py-3.5 text-xs sm:text-[13px] text-[var(--ink-soft)] leading-relaxed flex items-start gap-2.5">
              <svg className="w-4 h-4 text-[var(--moss)] shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>
                {t.auth.sentInstructionsPrefix}{" "}
                <strong className="text-[var(--ink)]">{t.auth.sentActionText}</strong>{" "}
                {t.auth.sentInstructionsMiddle}{" "}
                <strong className="text-[var(--ink)]">Spam</strong>{" "}
                {t.auth.sentInstructionsSuffix}
              </span>
            </div>

            {isGmail && (
              <a
                href="https://mail.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-[var(--moss)] hover:bg-[var(--leaf)] text-white text-sm sm:text-base font-semibold transition shadow-md shadow-[var(--moss)]/15 active:scale-[0.99] touch-manipulation"
              >
                <span>{t.auth.openGmail}</span>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            )}

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setErrorMessage(null);
                  setResentNotice(false);
                  clearAuthError();
                }}
                className="text-[var(--ink-soft)] hover:text-[var(--ink)] underline transition cursor-pointer"
              >
                {t.auth.changeEmail}
              </button>

              <button
                type="button"
                disabled={countdown > 0 || isSubmitting}
                onClick={handleResend}
                className="text-[var(--moss)] hover:underline disabled:text-[var(--ink-soft)] disabled:no-underline transition font-semibold cursor-pointer disabled:cursor-default"
              >
                {countdown > 0
                  ? t.auth.resendIn.replace("{sec}", String(countdown))
                  : t.auth.resend}
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-[var(--mist)]/60 text-center">
          <p className="text-[11px] text-[var(--ink-soft)] flex items-center justify-center gap-1.5">
            <svg className="w-3.5 h-3.5 text-emerald-600" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 1.944A11.954 11.954 0 012.166 5C2.056 5.649 2 6.319 2 7c0 5.225 3.34 9.67 8 11.317C14.66 16.67 18 12.225 18 7c0-.682-.057-1.35-.166-2.001A11.954 11.954 0 0110 1.944zM11 14a1 1 0 11-2 0 1 1 0 012 0zm0-7a1 1 0 10-2 0v3a1 1 0 102 0V7z" clipRule="evenodd" />
            </svg>
            <span>{t.auth.securityFooter}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
