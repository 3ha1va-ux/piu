"use client";

export type SiteActionEvent =
  | "call_click"
  | "share_click"
  | "poster_open"
  | "route_click";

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
