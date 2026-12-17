"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import type { PetListing } from "@/data/listings-types";
import EditListingModal from "@/components/EditListingModal";
import { getListingDisplayId } from "@/lib/listingId";
import { listingIconUrl } from "@/lib/listingMedia";

interface UserIpRow {
  ip: string;
  city?: string;
  country?: string;
  firstSeen: string;
  lastSeen: string;
  hits: number;
  blocked: boolean;
}

interface UserDeviceRow {
  key: string;
  deviceType: "mobile" | "desktop" | "tablet";
  os: string;
  browser: string;
  screenResolution?: string;
  viewport?: string;
  language?: string;
  connectionType?: string;
  batteryLevel?: number | null;
  batteryCharging?: boolean | null;
  userAgent?: string;
  lastSeen: string;
}

interface UserEventRow {
  at: string;
  action: "visit" | "create_listing" | "edit_listing" | "error";
  ip: string;
  city?: string;
  country?: string;
  page?: string;
  deviceType?: "mobile" | "desktop" | "tablet";
  os?: string;
  browser?: string;
  details?: string;
}

interface UserDossierPayload {
  user: {
    id: string;
    email: string;
    emailConfirmedAt: string | null;
    phone: string | null;
    name: string;
    avatarUrl: string | null;
    provider: string;
    providers: string[];
    createdAt: string;
    lastSignInAt: string | null;
    banned: boolean;
    bannedUntil: string | null;
    emailBlocked: boolean;
    phones: string[];
    socials: string[];
  };
  telemetry: {
    ips: UserIpRow[];
    devices: UserDeviceRow[];
    events: UserEventRow[];
    lastUpdatedAt: string | null;
  };
  listings: PetListing[];
}

function fmtDate(iso?: string | null): string {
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

function actionLabel(action: UserEventRow["action"]): { label: string; cls: string } {
  if (action === "error") {
    return { label: "შეცდომა", cls: "bg-red-100 text-red-800" };
  }
  if (action === "create_listing") {
    return { label: "განცხადების დამატება", cls: "bg-emerald-100 text-emerald-800" };
  }
  if (action === "edit_listing") {
    return { label: "რედაქტირება", cls: "bg-amber-100 text-amber-900" };
  }
  return { label: "ვიზიტი", cls: "bg-blue-50 text-blue-800" };
}

export default function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<UserDossierPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editingListing, setEditingListing] = useState<PetListing | null>(null);

  useEffect(() => {
    let ignore = false;
    fetch(`/api/admin/users/${encodeURIComponent(id)}`)
      .then((res) => {
        if (!res.ok) throw new Error("მომხმარებლის მონაცემები ვერ ჩაიტვირთა");
        return res.json() as Promise<UserDossierPayload>;
      })
      .then((json) => {
        if (!ignore) {
          setData(json);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "შეცდომა");
          setLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, [id, reloadKey]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const runAction = async (payload: {
    action:
      | "block_ip"
      | "unblock_ip"
      | "block_email"
      | "unblock_email"
      | "ban"
      | "unban"
      | "hide_listings"
      | "unhide_listings";
    ip?: string;
    email?: string;
    reason?: string;
  }) => {
    if (payload.action === "ban") {
      if (!window.confirm("დავბლოკოთ ეს ანგარიში? მომხმარებელი ვეღარ შევა სისტემაში.")) {
        return;
      }
    }
    if (payload.action === "block_ip") {
      if (
        !window.confirm(
          `დავბლოკოთ IP მისამართი ${payload.ip}? ამ IP-დან განცხადების დამატება/რედაქტირება აიკრძალება.`,
        )
      ) {
        return;
      }
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "შეცდომა");
      showToast(json.message || "შესრულდა");
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setBusy(false);
    }
  };

  const toggleListingVisibility = async (listing: PetListing) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: listing.status === "hidden" ? "unhide" : "hide",
          ids: [listing.id],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "შეცდომა");
      showToast(json.message);
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--mist)] bg-white p-10 text-center text-sm text-[var(--ink-soft)]">
        იტვირთება მომხმარებლის სრული დოსიე...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--moss)] hover:underline"
        >
          ← მომხმარებლებზე დაბრუნება
        </Link>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error || "მომხმარებელი ვერ მოიძებნა"}
        </div>
      </div>
    );
  }

  const { user, telemetry, listings } = data;
  const activeCount = listings.filter((l) => l.status === "active").length;
  const hiddenCount = listings.filter((l) => l.status === "hidden").length;

  return (
    <div className="space-y-6">
      {/* Back Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--moss)] hover:underline"
        >
          ← ყველა მომხმარებელი
        </Link>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="rounded-xl border border-[var(--mist)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)] transition cursor-pointer"
        >
          განახლება
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          ✓ {toast}
        </div>
      )}

      {/* 1. Identity & Security Controls Header Card */}
      <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatarUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-2 ring-[var(--mist)]"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--moss)] text-lg font-bold text-white uppercase">
                {(user.name || user.email).slice(0, 2)}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--ink)]">
                  {user.name}
                </h1>
                <span className="rounded-lg border border-[var(--mist)] bg-[var(--paper)] px-2 py-0.5 text-xs font-semibold capitalize text-[var(--ink-soft)]">
                  {user.providers.join(" + ")}
                </span>
                {user.banned && (
                  <span className="rounded-lg bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                    ანგარიში დაბლოკილია
                  </span>
                )}
                {user.emailBlocked && (
                  <span className="rounded-lg bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                    მეილი ბლოკ-სიაშია
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-medium text-[var(--ink-soft)] break-all">
                {user.email}
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-[var(--ink-soft)]/80">
                UUID: {user.id}
              </p>
            </div>
          </div>

          {/* Moderation Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction({
                  action: user.banned ? "unban" : "ban",
                  email: user.email,
                })
              }
              className={`h-9 rounded-xl px-3.5 text-xs font-bold transition disabled:opacity-50 cursor-pointer ${
                user.banned
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              {user.banned ? "ანგარიშის განბლოკვა" : "ანგარიშის დაბლოკვა"}
            </button>

            {user.email && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction({
                    action: user.emailBlocked ? "unblock_email" : "block_email",
                    email: user.email,
                  })
                }
                className={`h-9 rounded-xl px-3.5 text-xs font-semibold border transition disabled:opacity-50 cursor-pointer ${
                  user.emailBlocked
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                    : "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
                }`}
              >
                {user.emailBlocked ? "მეილის განბლოკვა" : "მეილის დაბლოკვა"}
              </button>
            )}

            {activeCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction({ action: "hide_listings", email: user.email })
                }
                className="h-9 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition disabled:opacity-50 cursor-pointer"
              >
                ყველა განცხადების დამალვა ({activeCount})
              </button>
            )}

            {hiddenCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction({ action: "unhide_listings", email: user.email })
                }
                className="h-9 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition disabled:opacity-50 cursor-pointer"
              >
                დამალულების გამოჩენა ({hiddenCount})
              </button>
            )}
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--mist)]/60 text-xs">
          <div className="rounded-xl bg-[var(--paper)]/60 p-3">
            <p className="text-[var(--ink-soft)]">რეგისტრაცია</p>
            <p className="mt-1 font-semibold text-[var(--ink)] tabular-nums">
              {fmtDate(user.createdAt)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--paper)]/60 p-3">
            <p className="text-[var(--ink-soft)]">ბოლო შესვლა</p>
            <p className="mt-1 font-semibold text-[var(--ink)] tabular-nums">
              {fmtDate(user.lastSignInAt)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--paper)]/60 p-3">
            <p className="text-[var(--ink-soft)]">გამოყენებული ტელეფონები</p>
            <p className="mt-1 font-semibold text-[var(--ink)] break-all">
              {user.phones.length > 0 ? user.phones.join(", ") : "—"}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--paper)]/60 p-3">
            <p className="text-[var(--ink-soft)]">სოციალური ბმულები</p>
            <p className="mt-1 font-semibold text-[var(--ink)] break-all">
              {user.socials.length > 0 ? user.socials.join(", ") : "—"}
            </p>
          </div>
        </div>
      </section>

      {/* 2. IP Addresses + Devices Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Known IP Addresses */}
        <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                IP მისამართები ({telemetry.ips.length})
              </h2>
              <p className="text-[11px] text-[var(--ink-soft)] mt-0.5">
                შენიშვნა: მობილური ოპერატორების IP-ები პერიოდულად იცვლება ან საზიაროა — სპამერზე პირველ რიგში დაბლოკეთ ანგარიში/მეილი.
              </p>
            </div>
          </div>

          {telemetry.ips.length === 0 ? (
            <p className="rounded-xl bg-[var(--paper)]/50 p-4 text-xs text-[var(--ink-soft)]">
              ჯერ IP ისტორია არ დაფიქსირებულა (ჩაიწერება მომხმარებლის მომდევნო ვიზიტზე ან განცხადების დამატებაზე).
            </p>
          ) : (
            <div className="space-y-2">
              {telemetry.ips.map((row) => (
                <div
                  key={row.ip}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                    row.blocked
                      ? "border-red-200 bg-red-50/60"
                      : "border-[var(--mist)]/70 bg-[var(--paper)]/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[var(--ink)]">
                        {row.ip}
                      </span>
                      {(row.city || row.country) && (
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-soft)] border border-[var(--mist)]">
                          {[row.city, row.country].filter(Boolean).join(", ")}
                        </span>
                      )}
                      {row.blocked && (
                        <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          დაბლოკილია
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--ink-soft)] tabular-nums">
                      შესვლები: {row.hits} · ბოლო: {fmtDate(row.lastSeen)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction({
                        action: row.blocked ? "unblock_ip" : "block_ip",
                        ip: row.ip,
                        email: user.email,
                      })
                    }
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                      row.blocked
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-red-200 bg-white text-red-700 hover:bg-red-50"
                    }`}
                  >
                    {row.blocked ? "IP განბლოკვა" : "IP დაბლოკვა"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Devices & Hardware Fingerprints */}
        <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 shadow-2xs space-y-3">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            მოწყობილობები და ბრაუზერები ({telemetry.devices.length})
          </h2>

          {telemetry.devices.length === 0 ? (
            <p className="rounded-xl bg-[var(--paper)]/50 p-4 text-xs text-[var(--ink-soft)]">
              მოწყობილობების მონაცემები ჯერ არ არის დაფიქსირებული.
            </p>
          ) : (
            <div className="space-y-2.5">
              {telemetry.devices.map((dev) => (
                <div
                  key={dev.key}
                  className="rounded-xl border border-[var(--mist)]/70 bg-[var(--paper)]/40 p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--ink)]">
                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] border border-[var(--mist)] capitalize">
                        {dev.deviceType}
                      </span>
                      <span>
                        {dev.os} · {dev.browser}
                      </span>
                    </div>
                    <span className="text-[11px] text-[var(--ink-soft)] tabular-nums">
                      {fmtDate(dev.lastSeen)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--ink-soft)]">
                    {dev.screenResolution && (
                      <span>ეკრანი: {dev.screenResolution}</span>
                    )}
                    {dev.viewport && <span>ფანჯარა: {dev.viewport}</span>}
                    {dev.language && <span>ენა: {dev.language}</span>}
                    {dev.connectionType && (
                      <span>ქსელი: {dev.connectionType.toUpperCase()}</span>
                    )}
                    {typeof dev.batteryLevel === "number" && (
                      <span>
                        ბატარეა: {dev.batteryLevel}%
                        {dev.batteryCharging ? " ⚡" : ""}
                      </span>
                    )}
                  </div>

                  {dev.userAgent && (
                    <p className="truncate font-mono text-[10px] text-[var(--ink-soft)]/70">
                      {dev.userAgent}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3. User's Listings */}
      <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            მომხმარებლის განცხადებები ({listings.length})
          </h2>
        </div>

        {listings.length === 0 ? (
          <p className="rounded-xl bg-[var(--paper)]/50 p-4 text-xs text-[var(--ink-soft)]">
            ამ მომხმარებელს განცხადება ჯერ არ დაუმატებია.
          </p>
        ) : (
          <div className="divide-y divide-[var(--mist)]/60">
            {listings.map((item) => {
              const thumb = listingIconUrl(item);
              const isHidden = item.status === "hidden";
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumb}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-xl object-cover bg-[var(--mist)]"
                      />
                    ) : (
                      <div className="h-12 w-12 shrink-0 rounded-xl bg-[var(--mist)]" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/gancxadeba/${encodeURIComponent(item.id)}`}
                          target="_blank"
                          className="font-bold text-sm text-[var(--ink)] hover:text-[var(--moss)] hover:underline"
                        >
                          {item.name}
                        </Link>
                        <span className="text-[11px] text-[var(--ink-soft)] tabular-nums">
                          {getListingDisplayId(item.id)}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isHidden
                              ? "bg-neutral-200 text-neutral-700"
                              : item.status === "resolved" || item.status === "adopted"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {isHidden
                            ? "დამალული"
                            : item.status === "resolved" || item.status === "adopted"
                            ? "დასრულებული"
                            : "ხილული"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-soft)] truncate">
                        {item.kind} {item.animal} · {item.place} · 📞{" "}
                        {item.contactPhone || "—"} · 👁 {item.views || 0}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleListingVisibility(item)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        isHidden
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      {isHidden ? "გამოჩენა" : "დამალვა"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingListing(item)}
                      className="rounded-lg border border-[var(--mist)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)] transition cursor-pointer"
                    >
                      რედაქტირება
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Live Activity & Visit Log for this User */}
      <section className="rounded-2xl border border-[var(--mist)] bg-white p-5 shadow-2xs space-y-3">
        <h2 className="font-display text-lg font-bold text-[var(--ink)]">
          მომხმარებლის აქტივობის და ვიზიტების ჟურნალი ({telemetry.events.length})
        </h2>

        {telemetry.events.length === 0 ? (
          <p className="rounded-xl bg-[var(--paper)]/50 p-4 text-xs text-[var(--ink-soft)]">
            აქტივობის ჩანაწერები ჯერ ცარიელია.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--mist)] text-[11px] uppercase text-[var(--ink-soft)]">
                <tr>
                  <th className="py-2 pr-3">დრო</th>
                  <th className="py-2 pr-3">მოქმედება</th>
                  <th className="py-2 pr-3">IP / ქალაქი</th>
                  <th className="py-2 pr-3">მოწყობილობა</th>
                  <th className="py-2">გვერდი / დეტალი</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mist)]/50">
                {telemetry.events.map((ev, i) => {
                  const badge = actionLabel(ev.action);
                  return (
                    <tr
                      key={`${ev.at}-${i}`}
                      className={ev.action === "error" ? "bg-red-50/50" : undefined}
                    >
                      <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-[var(--ink-soft)]">
                        {fmtDate(ev.at)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-[var(--ink)]">
                          {ev.ip}
                        </span>
                        {(ev.city || ev.country) && (
                          <span className="ml-1.5 text-[var(--ink-soft)]">
                            ({[ev.city, ev.country].filter(Boolean).join(", ")})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--ink-soft)]">
                        {[ev.deviceType, ev.os, ev.browser]
                          .filter(Boolean)
                          .join(" · ")}
                      </td>
                      <td className="py-2.5 text-[var(--ink-soft)]">
                        {ev.details || ev.page || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editingListing && (
        <EditListingModal
          listing={editingListing}
          mode="admin"
          onClose={() => setEditingListing(null)}
          onSaved={() => {
            setEditingListing(null);
            showToast("განცხადება განახლდა");
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
