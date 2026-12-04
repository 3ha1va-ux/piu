"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { PetListing, ListingTone, AnimalType } from "@/data/listings-types";
import { getListingDisplayId } from "@/lib/listingId";
import { listingIconUrl } from "@/lib/listingMedia";

type EnrichedListing = PetListing & {
  isUserSubmitted: boolean;
  isHidden: boolean;
  userId?: string | null;
};

interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface CountsData {
  totalAll: number;
  userCount: number;
  demoCount: number;
  hiddenCount: number;
  hiddenUserCount: number;
  hiddenDemoCount: number;
}

function AdminListingsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const userIdFilter = searchParams.get("userId") || "";

  const [items, setItems] = useState<EnrichedListing[]>([]);
  const [pagination, setPagination] = useState<PaginationData>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [counts, setCounts] = useState<CountsData>({
    totalAll: 0,
    userCount: 0,
    demoCount: 0,
    hiddenCount: 0,
    hiddenUserCount: 0,
    hiddenDemoCount: 0,
  });
  const [hideDemoListings, setHideDemoListings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [toneFilter, setToneFilter] = useState<string>("all");
  const [animalFilter, setAnimalFilter] = useState<string>("all");
  const [sortFilter, setSortFilter] = useState<string>("newest");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  // Editing state
  const [editingItem, setEditingItem] = useState<EnrichedListing | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    place: "",
    tone: "lost" as ListingTone,
    animal: "ძაღლი" as AnimalType,
    contactPhone: "",
    description: "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    params.set("page", page.toString());
    params.set("limit", "25");
    if (sourceFilter !== "all") params.set("source", sourceFilter);
    if (visibilityFilter !== "all") params.set("visibility", visibilityFilter);
    if (toneFilter !== "all") params.set("tone", toneFilter);
    if (animalFilter !== "all") params.set("animal", animalFilter);
    if (sortFilter) params.set("sort", sortFilter);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (userIdFilter) params.set("userId", userIdFilter);

    fetch(`/api/admin/listings?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("მონაცემების ჩატვირთვა ვერ მოხერხდა");
        return res.json();
      })
      .then((data) => {
        if (!ignore) {
          setItems(data.items || []);
          setPagination(
            data.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 },
          );
          setCounts(
            data.counts || {
              totalAll: 0,
              userCount: 0,
              demoCount: 0,
              hiddenCount: 0,
              hiddenUserCount: 0,
              hiddenDemoCount: 0,
            },
          );
          setHideDemoListings(Boolean(data.hideDemoListings));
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
  }, [
    page,
    sourceFilter,
    visibilityFilter,
    toneFilter,
    animalFilter,
    sortFilter,
    searchQuery,
    userIdFilter,
    reloadKey,
  ]);

  const showToast = (msg: string) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 4000);
  };

  const triggerReload = () => {
    setSelectedIds(new Set());
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  // Selection helpers
  const allOnPageSelected =
    items.length > 0 && items.every((item) => selectedIds.has(item.id));

  const toggleSelectAllOnPage = () => {
    if (allOnPageSelected) {
      const next = new Set(selectedIds);
      for (const item of items) next.delete(item.id);
      setSelectedIds(next);
    } else {
      const next = new Set(selectedIds);
      for (const item of items) next.add(item.id);
      setSelectedIds(next);
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  // Bulk / Scope action caller
  const runBulkAction = async (payload: {
    action: "hide" | "unhide" | "resolve" | "delete";
    scope?: "selected" | "all" | "all_demo" | "all_user";
    ids?: string[];
  }) => {
    if (payload.action === "delete") {
      const ok = window.confirm(
        `ნამდვილად წავშალოთ მონიშნული მომხმარებლის განცხადებები? წაშლილი ფოტოები და ვიდეოებიც სამუდამოდ წაიშლება Cloudflare R2-დან.`,
      );
      if (!ok) return;
    }
    if (payload.scope === "all" && payload.action === "hide") {
      const ok = window.confirm(
        "დავმალოთ აბსოლუტურად ყველა განცხადება (3,000 დემო + ყველა მომხმარებლის) საიტიდან? მოგვიანებით ერთი ღილაკით შეძლებთ აღდგენას.",
      );
      if (!ok) return;
    }

    setBulkBusy(true);
    try {
      const res = await fetch("/api/admin/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ოპერაცია ვერ შესრულდა");
      showToast(data.message || "შესრულდა");
      triggerReload();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setBulkBusy(false);
    }
  };

  // Export current page / filtered view to CSV
  const handleExportCsv = () => {
    const headers = [
      "ID",
      "სახელი",
      "ცხოველი",
      "ტიპი",
      "სტატუსი",
      "წყარო",
      "ლოკაცია",
      "ტელეფონი",
      "ნახვები",
      "თარიღი",
    ];
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = items.map((i) =>
      [
        i.id,
        i.name,
        i.animal,
        i.tone,
        i.isHidden ? "დამალული" : i.status || "active",
        i.isUserSubmitted ? "მომხმარებელი" : "დემო",
        i.place,
        i.contactPhone || "",
        i.views || 0,
        i.createdAt || "",
      ]
        .map(escapeCsv)
        .join(","),
    );
    const bom = "\uFEFF";
    const blob = new Blob([bom + [headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `piu-listings-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Single Edit
  const openEditModal = (item: EnrichedListing) => {
    setEditingItem(item);
    setEditForm({
      name: item.name || "",
      place: item.place || "",
      tone: item.tone || "lost",
      animal: item.animal || "ძაღლი",
      contactPhone: item.contactPhone || "",
      description: item.description || "",
    });
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/listings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingItem.id,
          updates: editForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "რედაქტირება ვერ მოხერხდა");
      setEditingItem(null);
      showToast("განცხადება წარმატებით განახლდა");
      triggerReload();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setIsSaving(false);
    }
  };

  // Single Delete
  const handleDelete = async (id: string) => {
    setIsDeleting(true);
    try {
      const res = await fetch("/api/admin/listings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "წაშლა ვერ მოხერხდა");
      setDeleteConfirmId(null);
      showToast("განცხადება სამუდამოდ წაიშალა");
      triggerReload();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "შეცდომა");
    } finally {
      setIsDeleting(false);
    }
  };

  const toneMeta: Record<string, { label: string; color: string; bg: string }> = {
    lost: { label: "დაკარგული", color: "text-red-800", bg: "bg-red-100" },
    found: { label: "ნაპოვნი", color: "text-emerald-800", bg: "bg-emerald-100" },
    gift: { label: "ჩუქდება", color: "text-amber-900", bg: "bg-amber-100" },
  };

  const selectedArray = Array.from(selectedIds);

  return (
    <div className="space-y-5">
      {/* Header + Quick Global Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            განცხადებების მართვა
          </h1>
          <p className="text-sm text-[var(--ink-soft)] mt-1">
            სულ {counts.totalAll.toLocaleString()} განცხადება ({counts.userCount} მომხმარებლის,{" "}
            {counts.demoCount.toLocaleString()} დემო ·{" "}
            <span className="font-semibold text-amber-800">
              {counts.hiddenCount.toLocaleString()} დამალული
            </span>
            )
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() =>
              runBulkAction({
                action: hideDemoListings ? "unhide" : "hide",
                scope: "all_demo",
              })
            }
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
              hideDemoListings
                ? "border border-[var(--moss)] bg-white text-[var(--moss)] hover:bg-[var(--paper)]"
                : "bg-[var(--moss)] text-white hover:bg-[var(--leaf)]"
            }`}
          >
            {hideDemoListings
              ? `დემოების (${counts.demoCount}) გამოჩენა`
              : `ყველა დემოს (${counts.demoCount}) დამალვა`}
          </button>

          <button
            type="button"
            disabled={bulkBusy}
            onClick={() =>
              runBulkAction({ action: "hide", scope: "all" })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition disabled:opacity-50 cursor-pointer"
          >
            ყველას დამალვა
          </button>

          {counts.hiddenCount > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                runBulkAction({ action: "unhide", scope: "all" })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition disabled:opacity-50 cursor-pointer"
            >
              ყველას გამოჩენა
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--mist)] bg-white px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)] transition disabled:opacity-50 cursor-pointer"
          >
            CSV ექსპორტი
          </button>
        </div>
      </div>

      {/* User ID Filter Banner */}
      {userIdFilter && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-900">
          <span>ნაჩვენებია მხოლოდ არჩეული მომხმარებლის განცხადებები ({userIdFilter.slice(0, 8)}…)</span>
          <button
            type="button"
            onClick={() => router.push("/admin/listings")}
            className="rounded-lg bg-white px-2.5 py-1 text-blue-800 hover:bg-blue-100 cursor-pointer"
          >
            ფილტრის მოხსნა ✕
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          ✓ {actionSuccess}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-2xl border border-[var(--mist)] bg-white p-4 shadow-2xs grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(1);
          }}
          placeholder="ძებნა (სახელი, ID, ტელეფონი)..."
          className="h-9 rounded-xl border border-[var(--mist)] bg-[var(--paper)]/40 px-3 text-xs sm:text-sm outline-none focus:border-[var(--moss)] focus:bg-white"
        />

        <select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-xs sm:text-sm outline-none focus:border-[var(--moss)]"
        >
          <option value="all">ყველა წყარო ({counts.totalAll})</option>
          <option value="user">მომხმარებლის ({counts.userCount})</option>
          <option value="demo">დემო ({counts.demoCount})</option>
        </select>

        <select
          value={visibilityFilter}
          onChange={(e) => {
            setVisibilityFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-xs sm:text-sm outline-none focus:border-[var(--moss)]"
        >
          <option value="all">ყველა ხილვადობა</option>
          <option value="visible">მხოლოდ ხილული (აქტიური)</option>
          <option value="hidden">დამალული ({counts.hiddenCount})</option>
          <option value="resolved">დასრულებული</option>
        </select>

        <select
          value={toneFilter}
          onChange={(e) => {
            setToneFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-xs sm:text-sm outline-none focus:border-[var(--moss)]"
        >
          <option value="all">ყველა ტიპი</option>
          <option value="lost">დაკარგული</option>
          <option value="found">ნაპოვნი</option>
          <option value="gift">ჩუქდება</option>
        </select>

        <select
          value={animalFilter}
          onChange={(e) => {
            setAnimalFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-xs sm:text-sm outline-none focus:border-[var(--moss)]"
        >
          <option value="all">ყველა ცხოველი</option>
          <option value="ძაღლი">ძაღლი</option>
          <option value="კატა">კატა</option>
        </select>

        <select
          value={sortFilter}
          onChange={(e) => {
            setSortFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--mist)] bg-white px-2.5 text-xs sm:text-sm outline-none focus:border-[var(--moss)]"
        >
          <option value="newest">უახლესი პირველად</option>
          <option value="oldest">უძველესი პირველად</option>
          <option value="views_desc">მეტი ნახვა</option>
          <option value="reward">ჯილდოიანი პირველად</option>
        </select>
      </div>

      {/* Sticky Bulk Action Bar */}
      {selectedArray.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--moss)]/30 bg-[#14201c] px-4 py-3 text-white shadow-xl">
          <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
            <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-emerald-500 px-2 text-xs font-bold text-white tabular-nums">
              {selectedArray.length}
            </span>
            <span>მონიშნული განცხადება</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs font-normal text-white/70 hover:text-white underline cursor-pointer"
            >
              მონიშვნის მოხსნა
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                runBulkAction({ action: "hide", ids: selectedArray })
              }
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-400 transition disabled:opacity-50 cursor-pointer"
            >
              დამალვა
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                runBulkAction({ action: "unhide", ids: selectedArray })
              }
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-400 transition disabled:opacity-50 cursor-pointer"
            >
              გამოჩენა
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                runBulkAction({ action: "resolve", ids: selectedArray })
              }
              className="rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-400 transition disabled:opacity-50 cursor-pointer"
            >
              დასრულებული
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                runBulkAction({ action: "delete", ids: selectedArray })
              }
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 transition disabled:opacity-50 cursor-pointer"
            >
              წაშლა
            </button>
          </div>
        </div>
      )}

      {/* Listings Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--mist)] bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--mist)] bg-[var(--paper)]/70 text-xs font-semibold uppercase text-[var(--ink-soft)]">
              <tr>
                <th className="w-10 px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllOnPage}
                    aria-label="ყველას მონიშვნა ამ გვერდზე"
                    className="h-4 w-4 rounded border-[var(--mist)] accent-[var(--moss)] cursor-pointer"
                  />
                </th>
                <th className="px-3 py-3">სურათი</th>
                <th className="px-3 py-3">სახელი / ID</th>
                <th className="px-3 py-3">სტატუსი</th>
                <th className="px-3 py-3">ხილვადობა</th>
                <th className="px-3 py-3">წყარო</th>
                <th className="px-3 py-3">ლოკაცია / კონტაქტი</th>
                <th className="px-3 py-3 text-right">მოქმედება</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--mist)]/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[var(--ink-soft)]">
                    იტვირთება...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[var(--ink-soft)]">
                    განცხადებები არ მოიძებნა
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const thumb = listingIconUrl(item);
                  const tm = toneMeta[item.tone] || toneMeta.lost;
                  const checked = selectedIds.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`transition hover:bg-[var(--paper)]/35 ${
                        checked ? "bg-emerald-50/40" : ""
                      } ${item.isHidden ? "opacity-65" : ""}`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`მონიშვნა ${item.name}`}
                          className="h-4 w-4 rounded border-[var(--mist)] accent-[var(--moss)] cursor-pointer"
                        />
                      </td>

                      <td className="px-3 py-2.5">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt=""
                            className="h-11 w-11 rounded-xl object-cover bg-[var(--mist)]"
                          />
                        ) : (
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--mist)] text-xs font-bold text-[var(--moss)]">
                            {item.animal.slice(0, 1)}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[var(--ink)]">
                          {item.name}
                        </div>
                        <div className="text-xs text-[var(--ink-soft)]">
                          {item.animal}
                          {item.breed ? ` · ${item.breed}` : ""} ·{" "}
                          <span className="tabular-nums font-medium">
                            {getListingDisplayId(item.id)}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-lg px-2 py-0.5 text-xs font-semibold ${tm.bg} ${tm.color}`}
                        >
                          {tm.label}
                        </span>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-soft)] tabular-nums">
                          👁 {item.views || 0}
                        </div>
                      </td>

                      <td className="px-3 py-2.5">
                        {item.isHidden ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-neutral-200 px-2 py-0.5 text-xs font-semibold text-neutral-700">
                            დამალული
                          </span>
                        ) : item.status === "resolved" || item.status === "adopted" ? (
                          <span className="inline-flex rounded-lg bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                            დასრულებული
                          </span>
                        ) : (
                          <span className="inline-flex rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                            ხილული
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-lg px-2 py-0.5 text-xs font-semibold ${
                            item.isUserSubmitted
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          {item.isUserSubmitted ? "მომხმარებელი" : "დემო"}
                        </span>
                      </td>

                      <td className="px-3 py-2.5 text-xs text-[var(--ink-soft)] max-w-[200px]">
                        <div className="truncate font-medium text-[var(--ink)]">
                          {item.place}
                        </div>
                        <div className="truncate">
                          {item.contactPhone || "—"}
                          {item.contactName ? ` · ${item.contactName}` : ""}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {!item.isHidden && (
                            <Link
                              href={`/gancxadeba/${encodeURIComponent(item.id)}`}
                              target="_blank"
                              title="საიტზე ნახვა"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--paper)] hover:text-[var(--ink)] transition"
                            >
                              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                            </Link>
                          )}

                          <button
                            type="button"
                            disabled={bulkBusy || (!item.isUserSubmitted && hideDemoListings)}
                            onClick={() =>
                              runBulkAction({
                                action: item.isHidden ? "unhide" : "hide",
                                ids: [item.id],
                              })
                            }
                            title={
                              !item.isUserSubmitted && hideDemoListings
                                ? "ყველა დემო დამალულია — ჯერ ჩართეთ დემოები ზემოდან"
                                : item.isHidden
                                ? "გამოჩენა"
                                : "დამალვა"
                            }
                            className={`inline-flex h-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition disabled:opacity-40 cursor-pointer ${
                              item.isHidden
                                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                            }`}
                          >
                            {item.isHidden ? "გამოჩენა" : "დამალვა"}
                          </button>

                          {item.isUserSubmitted && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                title="რედაქტირება"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--paper)] hover:text-[var(--ink)] transition cursor-pointer"
                              >
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(item.id)}
                                title="წაშლა"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-500 hover:bg-red-50 hover:text-red-700 transition cursor-pointer"
                              >
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--mist)] px-4 py-3 text-xs text-[var(--ink-soft)]">
          <span>
            გვერდი {pagination.page} / {pagination.totalPages} (სულ{" "}
            {pagination.total.toLocaleString()})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-[var(--mist)] bg-white px-3 py-1.5 font-semibold text-[var(--ink)] hover:bg-[var(--paper)] disabled:opacity-40 cursor-pointer"
            >
              ← წინა
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
              className="rounded-lg border border-[var(--mist)] bg-white px-3 py-1.5 font-semibold text-[var(--ink)] hover:bg-[var(--paper)] disabled:opacity-40 cursor-pointer"
            >
              შემდეგი →
            </button>
          </div>
        </div>
      </div>

      {/* Quick Edit Modal */}
      {editingItem && (
        <div
          onClick={() => setEditingItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              განცხადების რედაქტირება
            </h2>
            <form onSubmit={saveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  სახელი
                </label>
                <input
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                  className="h-9 w-full rounded-xl border border-[var(--mist)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  ლოკაცია
                </label>
                <input
                  value={editForm.place}
                  onChange={(e) =>
                    setEditForm({ ...editForm, place: e.target.value })
                  }
                  className="h-9 w-full rounded-xl border border-[var(--mist)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  ტელეფონი
                </label>
                <input
                  value={editForm.contactPhone}
                  onChange={(e) =>
                    setEditForm({ ...editForm, contactPhone: e.target.value })
                  }
                  className="h-9 w-full rounded-xl border border-[var(--mist)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1">
                  აღწერა
                </label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                  className="w-full rounded-xl border border-[var(--mist)] p-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-xl border border-[var(--mist)] px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  გაუქმება
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-[var(--moss)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--leaf)] disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? "ინახება..." : "შენახვა"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Delete Confirm Modal */}
      {deleteConfirmId && (
        <div
          onClick={() => setDeleteConfirmId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-red-700">
              განცხადების წაშლა
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-soft)]">
              დარწმუნებული ხართ? განცხადება და მისი ფოტო/ვიდეო სამუდამოდ წაიშლება ბაზიდან და Cloudflare R2-დან.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="rounded-xl border border-[var(--mist)] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                გაუქმება
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => handleDelete(deleteConfirmId)}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? "იშლება..." : "წაშლა"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminListingsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[var(--mist)] bg-white p-8 text-center text-sm text-[var(--ink-soft)]">
          იტვირთება...
        </div>
      }
    >
      <AdminListingsContent />
    </Suspense>
  );
}
