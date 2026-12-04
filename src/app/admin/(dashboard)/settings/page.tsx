"use client";

import { useEffect, useState } from "react";

interface AuditEntry {
  id: string;
  at: string;
  action: string;
  details: string;
}

interface SettingsPayload {
  hideDemoListings: boolean;
  hiddenDemoCount: number;
  totalDemoCount: number;
  adminUsername: string;
  hasCustomPassword: boolean;
  auditLog: AuditEntry[];
  updatedAt: string | null;
  r2Enabled: boolean;
  stats: {
    totalUserListings: number;
    activeUserCount: number;
    hiddenUserCount: number;
    resolvedUserCount: number;
  };
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ka-GE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminSettingsPage() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    let ignore = false;
    fetch("/api/admin/settings")
      .then((res) => {
        if (!res.ok) throw new Error("პარამეტრების ჩატვირთვა ვერ მოხერხდა");
        return res.json() as Promise<SettingsPayload>;
      })
      .then((json) => {
        if (!ignore) {
          setData(json);
          setNewUsername(json.adminUsername || "admin");
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setNotice({
            kind: "err",
            text: err instanceof Error ? err.message : "შეცდომა",
          });
          setLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const reloadSettings = () => setReloadKey((k) => k + 1);

  const flashNotice = (kind: "ok" | "err", text: string) => {
    setNotice({ kind, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const handleToggleDemo = async (nextHide: boolean) => {
    setBusyAction("toggle_demo");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_demo",
          hideDemoListings: nextHide,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "შეცდომა");
      flashNotice("ok", json.message);
      reloadSettings();
    } catch (err: unknown) {
      flashNotice("err", err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSiteWideVisibility = async (hide: boolean) => {
    const confirmed = window.confirm(
      hide
        ? "დავმალოთ ყველა განცხადება (როგორც 3,000 დემო, ისე მომხმარებლების) საიტიდან? მოგვიანებით ერთი ღილაკით შეძლებთ აღდგენას."
        : "აღვადგინოთ ყველა დამალული განცხადება საიტზე?",
    );
    if (!confirmed) return;

    setBusyAction(hide ? "hide_all_site" : "unhide_all_site");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: hide ? "hide_all_site" : "unhide_all_site",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "შეცდომა");
      flashNotice("ok", json.message);
      reloadSettings();
    } catch (err: unknown) {
      flashNotice("err", err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      flashNotice("err", "ახალი პაროლი მინიმუმ 8 სიმბოლო უნდა იყოს.");
      return;
    }
    if (newPassword !== confirmPassword) {
      flashNotice("err", "ახალი პაროლები ერთმანეთს არ ემთხვევა.");
      return;
    }

    setBusyAction("change_password");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          currentPassword,
          newPassword,
          newUsername: newUsername.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "პაროლის შეცვლა ვერ მოხერხდა");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      flashNotice("ok", json.message);
      reloadSettings();
    } catch (err: unknown) {
      flashNotice("err", err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setBusyAction(null);
    }
  };

  const pwStrength =
    newPassword.length === 0
      ? 0
      : (newPassword.length >= 8 ? 1 : 0) +
        (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword) ? 1 : 0) +
        (/\d/.test(newPassword) ? 1 : 0) +
        (/[^A-Za-z0-9]/.test(newPassword) || newPassword.length >= 12 ? 1 : 0);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
          პარამეტრები და უსაფრთხოება
        </h1>
        <p className="text-sm text-[var(--ink-soft)] mt-1">
          მართეთ საიტის გაშვების რეჟიმი, დემო განცხადებების ხილვადობა და ადმინის პაროლი
        </p>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {notice.kind === "ok" ? "✓ " : "⚠ "}
          {notice.text}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-2xl border border-[var(--mist)] bg-white p-8 text-center text-sm text-[var(--ink-soft)]">
          იტვირთება...
        </div>
      ) : (
        <>
          {/* 1. Site Visibility & Launch Mode */}
          <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  საიტის ხილვადობა და გაშვების კონტროლი
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ink-soft)] mt-0.5">
                  სოციალურ ქსელებში გაშვებამდე შეგიძლიათ დამალოთ 3,000 დემო განცხადება — Google-ის sitemap-იდანაც ავტომატურად ამოიღებს.
                </p>
              </div>
              <span
                className={`self-start shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                  data.hideDemoListings
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {data.hideDemoListings
                  ? "გაშვების რეჟიმი (დემო დამალულია)"
                  : "სატესტო რეჟიმი (დემო ჩანს)"}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-[var(--paper)]/60 p-3 border border-[var(--mist)]/70">
                <p className="text-[var(--ink-soft)]">დემო განცხადებები</p>
                <p className="mt-1 text-lg font-bold text-[var(--ink)] tabular-nums">
                  {data.hideDemoListings ? "0 (დამალული)" : data.totalDemoCount}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--paper)]/60 p-3 border border-[var(--mist)]/70">
                <p className="text-[var(--ink-soft)]">აქტიური (რეალური)</p>
                <p className="mt-1 text-lg font-bold text-[var(--moss)] tabular-nums">
                  {data.stats.activeUserCount}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--paper)]/60 p-3 border border-[var(--mist)]/70">
                <p className="text-[var(--ink-soft)]">დამალული (რეალური)</p>
                <p className="mt-1 text-lg font-bold text-amber-700 tabular-nums">
                  {data.stats.hiddenUserCount}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--paper)]/60 p-3 border border-[var(--mist)]/70">
                <p className="text-[var(--ink-soft)]">Cloudflare R2</p>
                <p
                  className={`mt-1 text-lg font-bold ${
                    data.r2Enabled ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  {data.r2Enabled ? "აქტიური" : "ლოკალური"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleToggleDemo(!data.hideDemoListings)}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-semibold transition disabled:opacity-50 cursor-pointer ${
                  data.hideDemoListings
                    ? "border border-[var(--moss)] bg-white text-[var(--moss)] hover:bg-[var(--paper)]"
                    : "bg-[var(--moss)] text-white hover:bg-[var(--leaf)]"
                }`}
              >
                {data.hideDemoListings
                  ? `დემოების (${data.totalDemoCount}) გამოჩენა ტესტირებისთვის`
                  : `ყველა დემოს (${data.totalDemoCount}) დამალვა`}
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleSiteWideVisibility(true)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs sm:text-sm font-semibold text-amber-900 hover:bg-amber-100 transition disabled:opacity-50 cursor-pointer"
              >
                ყველა განცხადების დამალვა (დემო + რეალური)
              </button>

              {(data.hideDemoListings || data.stats.hiddenUserCount > 0) && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleSiteWideVisibility(false)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-xs sm:text-sm font-semibold text-emerald-900 hover:bg-emerald-100 transition disabled:opacity-50 cursor-pointer"
                >
                  ყველა დამალულის აღდგენა
                </button>
              )}
            </div>
          </section>

          {/* 2. Admin Password & Credentials */}
          <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  ადმინის პაროლის შეცვლა
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ink-soft)] mt-0.5">
                  პაროლი ინახება დაშიფრული სახით (`scrypt`) და ძალაში შედის მომენტალურად — Vercel-ის გადატვირთვა არ სჭირდება.
                </p>
              </div>
              {!data.hasCustomPassword && (
                <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-700">
                  ნაგულისხმევი პაროლი — შეცვალეთ!
                </span>
              )}
            </div>

            <form onSubmit={handlePasswordChange} className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  ადმინის მომხმარებელი
                </label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  required
                  minLength={3}
                  className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-sm outline-none focus:border-[var(--moss)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  მიმდინარე პაროლი *
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="შეიყვანეთ ძველი პაროლი"
                  className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-sm outline-none focus:border-[var(--moss)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  ახალი პაროლი (მინ. 8 სიმბოლო) *
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="მინიმუმ 8 სიმბოლო"
                  className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-sm outline-none focus:border-[var(--moss)]"
                />
                {newPassword.length > 0 && (
                  <div className="mt-1.5 flex gap-1">
                    {[1, 2, 3, 4].map((lvl) => (
                      <span
                        key={lvl}
                        className={`h-1 flex-1 rounded-full ${
                          pwStrength >= lvl
                            ? pwStrength <= 2
                              ? "bg-amber-400"
                              : "bg-emerald-500"
                            : "bg-neutral-200"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  გაიმეორეთ ახალი პაროლი *
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="გაიმეორეთ ახალი პაროლი"
                  className="h-10 w-full rounded-xl border border-[var(--mist)] bg-white px-3.5 text-sm outline-none focus:border-[var(--moss)]"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ink-soft)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showPasswords}
                    onChange={(e) => setShowPasswords(e.target.checked)}
                    className="rounded border-[var(--mist)]"
                  />
                  <span>პაროლების ჩვენება</span>
                </label>

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-[var(--moss)] px-5 text-sm font-semibold text-white hover:bg-[var(--leaf)] transition disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === "change_password"
                    ? "ინახება..."
                    : "პაროლის განახლება"}
                </button>
              </div>
            </form>
          </section>

          {/* 3. Audit Log */}
          <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 sm:p-6 shadow-2xs space-y-3">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              ადმინის მოქმედებების ისტორია (Audit Log)
            </h2>
            {data.auditLog.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">
                ისტორია ჯერ ცარიელია — ყველა მნიშვნელოვანი ცვლილება აქ ჩაიწერება.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--mist)]/60 text-xs">
                {data.auditLog.slice(0, 20).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2.5"
                  >
                    <div>
                      <span className="font-bold text-[var(--ink)]">
                        {entry.action}
                      </span>
                      <span className="mx-1.5 text-[var(--ink-soft)]">·</span>
                      <span className="text-[var(--ink-soft)]">
                        {entry.details}
                      </span>
                    </div>
                    <span className="shrink-0 tabular-nums text-[11px] text-[var(--ink-soft)]">
                      {formatDateTime(entry.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
