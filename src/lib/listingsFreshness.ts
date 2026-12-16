/**
 * Zero-cost cache-freshness coordination between listing mutations and public
 * Edge-cached map/search endpoints.
 *
 * Normal visitors never have a dirty marker set, so 99.9% of public traffic
 * hits Vercel Edge CDN (`s-maxage=30, stale-while-revalidate=120`) at $0 cost.
 *
 * Right after a user or admin creates/edits/deletes/hides a listing, we record
 * a short-lived timestamp in localStorage (shared across tabs). For the next
 * 3 minutes (covering the full 30s + 120s SWR window), that browser appends
 * `&_t=<ts>` to map/search requests so changes appear immediately without a
 * manual page refresh.
 */

const DIRTY_STORAGE_KEY = "piu_listings_dirty_ts";
const DIRTY_WINDOW_MS = 180_000;

export function markListingsDirty(): void {
  if (typeof window === "undefined") return;
  const ts = String(Date.now());
  try {
    window.localStorage.setItem(DIRTY_STORAGE_KEY, ts);
  } catch {
    // ignore private mode / quota errors
  }
  try {
    window.sessionStorage.setItem(DIRTY_STORAGE_KEY, ts);
  } catch {
    // ignore
  }
}

export function getListingsFreshToken(): string | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(DIRTY_STORAGE_KEY);
  } catch {
    // ignore
  }
  if (!raw) {
    try {
      raw = window.sessionStorage.getItem(DIRTY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  if (!raw) return null;

  const ts = Number(raw);
  const now = Date.now();
  if (!Number.isFinite(ts) || ts > now + 60_000 || now - ts > DIRTY_WINDOW_MS) {
    try {
      window.localStorage.removeItem(DIRTY_STORAGE_KEY);
    } catch {
      // ignore
    }
    try {
      window.sessionStorage.removeItem(DIRTY_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }

  return String(Math.trunc(ts));
}

/**
 * Server-safe parser for the `_t` query parameter.
 * Accepts only recent timestamps (within 5 minutes) and clamps to `now` so
 * malicious callers cannot pass future timestamps to defeat cache reuse.
 */
export function parseFreshTimestamp(raw: string | null): number | undefined {
  if (!raw) return undefined;
  if (!/^\d{12,15}$/.test(raw.trim())) return undefined;
  const ts = Number(raw.trim());
  const now = Date.now();
  if (!Number.isFinite(ts)) return undefined;
  if (now - ts > 5 * 60_000) return undefined;
  return Math.min(ts, now);
}
