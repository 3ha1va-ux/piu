"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminUserRow } from "@/app/api/admin/users/route";

interface UsersSummary {
  totalUsers: number;
  usersWithListings: number;
  bannedUsers: number;
  totalUserListings: number;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [summary, setSummary] = useState<UsersSummary>({
    totalUsers: 0,
    usersWithListings: 0,
    bannedUsers: 0,
    totalUserListings: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [reloadKey, setReloadKey] = useState(0);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (filter !== "all") params.set("filter", filter);
    if (sort) params.set("sort", sort);

    fetch(`/api/admin/users?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("მომხმარებლების ჩატვირთვა ვერ მოხერხდა");
        return res.json();
      })
      .then((data) => {
        if (!ignore) {
          setUsers(data.users || []);
          setSummary(
            data.summary || {
              totalUsers: 0,
              usersWithListings: 0,
              bannedUsers: 0,
              totalUserListings: 0,
            },
          );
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
  }, [q, filter, sort, reloadKey]);

  const runUserAction = async (
    user: AdminUserRow,
    action: "ban" | "unban" | "hide_listings" | "unhide_listings",
  ) => {
    if (action === "ban") {
      const ok = window.confirm(
        `დავბლოკოთ მომხმარებელი ${user.email}? იგი ვეღარ შევა სისტემაში.`,
      );
      if (!ok) return;
    }
    setBusyUserId(user.id);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, email: user.email, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ოპერაცია ვერ შესრულდა");
      setToast(data.message || "შესრულდა");
      setReloadKey((k) => k + 1);
      setTimeout(() => setToast(null), 3500);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            მომხმარებლები
          </h1>
          <p className="text-sm text-[var(--ink-soft)] mt-1">
            რეგისტრირებული მომხმარებლების აღრიცხვა, მათი განცხადებები და მოდერაცია
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setReloadKey((k) => k + 1);
          }}
          className="self-start sm:self-auto inline-flex items-center gap-2 rounded-xl border border-[var(--mist)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)] transition cursor-pointer"
        >
          <svg className="h-4 w-4 text-[var(--moss)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>განახლება</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          ✓ {toast}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[var(--mist)] bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-[var(--ink-soft)]">სულ მომხმარებელი</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--ink)] tabular-nums">
            {summary.totalUsers}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--mist)] bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-[var(--ink-soft)]">განცხადების მქონე</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--moss)] tabular-nums">
            {summary.usersWithListings}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--mist)] bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-[var(--ink-soft)]">სულ განცხადებები</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--ink)] tabular-nums">
            {summary.totalUserListings}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--mist)] bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-[var(--ink-soft)]">დაბლოკილი</p>
          <p className="mt-1.5 text-2xl font-bold text-red-600 tabular-nums">
            {summary.bannedUsers}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[var(--mist)] bg-white p-4 shadow-2xs grid gap-3 sm:grid-cols-3">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ძებნა სახელით, მეილით ან ტელეფონით..."
          className="h-10 rounded-xl border border-[var(--mist)] bg-[var(--paper)]/40 px-3.5 text-sm outline-none focus:border-[var(--moss)] focus:bg-white"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-sm outline-none focus:border-[var(--moss)]"
        >
          <option value="all">ყველა მომხმარებელი</option>
          <option value="with_listings">მხოლოდ განცხადებების მქონე</option>
          <option value="no_listings">უგანცხადებო</option>
          <option value="banned">დაბლოკილი</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-10 rounded-xl border border-[var(--mist)] bg-white px-3 text-sm outline-none focus:border-[var(--moss)]"
        >
          <option value="newest">უახლესი რეგისტრაცია</option>
          <option value="most_listings">ყველაზე მეტი განცხადება</option>
          <option value="last_active">ბოლო აქტივობა</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Users Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--mist)] bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--mist)] bg-[var(--paper)]/70 text-xs font-semibold uppercase text-[var(--ink-soft)]">
              <tr>
                <th className="px-4 py-3">მომხმარებელი</th>
                <th className="px-4 py-3">ავტორიზაცია</th>
                <th className="px-4 py-3">განცხადებები</th>
                <th className="px-4 py-3">რეგისტრაცია / ბოლო შესვლა</th>
                <th className="px-4 py-3 text-right">მოქმედებები</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--mist)]/60">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[var(--ink-soft)]">
                    იტვირთება...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[var(--ink-soft)]">
                    მომხმარებლები არ მოიძებნა
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const expanded = expandedUserId === u.id;
                  const busy = busyUserId === u.id;
                  return (
                    <tr
                      key={u.id}
                      className={`transition hover:bg-[var(--paper)]/35 ${
                        u.banned ? "bg-red-50/40" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/users/${encodeURIComponent(u.id)}`}
                          className="group flex items-center gap-3 rounded-xl -mx-1.5 px-1.5 py-1 transition hover:bg-[var(--paper)]/80"
                        >
                          {u.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={u.avatarUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[var(--mist)] group-hover:ring-[var(--moss)] transition"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--moss)] text-xs font-bold text-white uppercase group-hover:bg-[var(--leaf)] transition">
                              {(u.name || u.email).slice(0, 2)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-semibold text-[var(--ink)] group-hover:text-[var(--moss)] group-hover:underline">
                                {u.name}
                              </p>
                              {u.banned && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                  დაბლოკილი
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-[var(--ink-soft)]">
                              {u.email}
                            </p>
                          </div>
                        </Link>

                        {expanded && u.recentListings.length > 0 && (
                          <div className="mt-2.5 ml-12 space-y-1.5 rounded-xl border border-[var(--mist)] bg-[var(--paper)]/50 p-2.5">
                            {u.recentListings.map((l) => (
                              <div
                                key={l.id}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <Link
                                  href={`/gancxadeba/${encodeURIComponent(l.id)}`}
                                  target="_blank"
                                  className="truncate font-semibold text-[var(--moss)] hover:underline"
                                >
                                  {l.name} ({l.animal}) · {l.place}
                                </Link>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    l.status === "hidden"
                                      ? "bg-neutral-200 text-neutral-700"
                                      : l.status === "resolved" || l.status === "adopted"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-blue-100 text-blue-800"
                                  }`}
                                >
                                  {l.status === "hidden"
                                    ? "დამალული"
                                    : l.status === "resolved" || l.status === "adopted"
                                    ? "დასრულებული"
                                    : "აქტიური"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-lg border border-[var(--mist)] bg-[var(--paper)] px-2 py-0.5 text-xs font-medium capitalize text-[var(--ink-soft)]">
                          {u.provider}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedUserId(expanded ? null : u.id)
                            }
                            disabled={u.totalListings === 0}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--paper)] px-2.5 py-1 text-xs font-bold text-[var(--ink)] hover:bg-[var(--mist)]/70 disabled:opacity-50 cursor-pointer"
                          >
                            <span>სულ: {u.totalListings}</span>
                            {u.totalListings > 0 && (
                              <span className="text-[10px] text-[var(--ink-soft)]">
                                {expanded ? "▲" : "▼"}
                              </span>
                            )}
                          </button>
                          {u.activeListings > 0 && (
                            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              {u.activeListings} აქტიური
                            </span>
                          )}
                          {u.hiddenListings > 0 && (
                            <span className="rounded-md bg-neutral-200 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
                              {u.hiddenListings} დამალული
                            </span>
                          )}
                          {u.resolvedListings > 0 && (
                            <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                              {u.resolvedListings} დასრ.
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-[var(--ink-soft)] tabular-nums">
                        <div>რეგ: {formatDateTime(u.createdAt)}</div>
                        <div className="mt-0.5 opacity-80">
                          ბოლო: {formatDateTime(u.lastSignInAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Link
                            href={`/admin/users/${encodeURIComponent(u.id)}`}
                            className="rounded-lg border border-[var(--moss)]/30 bg-[var(--moss)]/10 px-2.5 py-1.5 text-xs font-semibold text-[var(--moss)] hover:bg-[var(--moss)] hover:text-white transition"
                          >
                            დეტალები
                          </Link>
                          {u.totalListings > 0 && (
                            <Link
                              href={`/admin/listings?userId=${encodeURIComponent(u.id)}`}
                              className="rounded-lg border border-[var(--mist)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)] transition"
                            >
                              განცხადებები
                            </Link>
                          )}
                          {u.activeListings > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runUserAction(u, "hide_listings")}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition disabled:opacity-50 cursor-pointer"
                            >
                              დამალე ყველა
                            </button>
                          )}
                          {u.hiddenListings > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runUserAction(u, "unhide_listings")}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition disabled:opacity-50 cursor-pointer"
                            >
                              გამოაჩინე
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runUserAction(u, u.banned ? "unban" : "ban")
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                              u.banned
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                            }`}
                          >
                            {u.banned ? "განბლოკვა" : "დაბლოკვა"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
