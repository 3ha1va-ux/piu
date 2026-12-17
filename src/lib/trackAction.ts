"use client";

import { supabase } from "@/lib/supabase";

export type SiteActionEvent =
  | "call_click"
  | "share_click"
  | "poster_open"
  | "route_click";

export type ClientFailureContext =
  | "listing_submit"
  | "photo_process"
  | "video_upload"
  | "auth_google"
  | "auth_email"
  | "auth_callback"
  | "listing_edit";

const recentFailureCache = new Map<string, number>();

/**
 * Fire-and-forget client helper for high-value conversion funnel actions.
 * Never blocks navigation or UI interaction.
 */
export function trackSiteAction(event: SiteActionEvent, page?: string): void {
  if (typeof window === "undefined") return;
  try {
    fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "event",
        event,
        page: page || window.location.pathname || "/",
      }),
      keepalive: true,
    }).catch(() => {
      // ignore network errors
    });
  } catch {
    // ignore
  }
}

/**
 * Fire-and-forget failure/error reporter so admin can diagnose real user
 * upload/auth issues without disrupting UX. Deduped per 5s window.
 */
export function trackFailureEvent(params: {
  context: ClientFailureContext;
  message: string;
  page?: string;
  status?: number;
}): void {
  if (typeof window === "undefined") return;
  const cleanMsg = (params.message || "").trim().slice(0, 180);
  if (!cleanMsg) return;

  const dedupeKey = `${params.context}|${params.status ?? ""}|${cleanMsg}`;
  const now = Date.now();
  const prevAt = recentFailureCache.get(dedupeKey);
  if (prevAt && now - prevAt < 5_000) return;
  recentFailureCache.set(dedupeKey, now);
  if (recentFailureCache.size > 40) {
    recentFailureCache.clear();
  }

  void (async () => {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      try {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          headers.Authorization = `Bearer ${data.session.access_token}`;
        }
      } catch {
        // send unauthenticated
      }

      await fetch("/api/telemetry", {
        method: "POST",
        headers,
        body: JSON.stringify({
          type: "error",
          context: params.context,
          message: cleanMsg,
          status: params.status,
          page: params.page || window.location.pathname || "/",
        }),
        keepalive: true,
      });
    } catch {
      // never disrupt user flow
    }
  })();
}

/** Optional Meta Pixel custom/standard event helper (no-op unless Pixel ID is configured). */
export function trackMetaPixelEvent(
  eventName: "Lead" | "CompleteRegistration" | "Contact",
  params?: Record<string, string | number>,
): void {
  if (typeof window === "undefined") return;
  const fbq = (
    window as unknown as {
      fbq?: (
        cmd: string,
        name: string,
        data?: Record<string, string | number>,
      ) => void;
    }
  ).fbq;
  if (typeof fbq === "function") {
    try {
      fbq("track", eventName, params);
    } catch {
      // ignore
    }
  }
}
