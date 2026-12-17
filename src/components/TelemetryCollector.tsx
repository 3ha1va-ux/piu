"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useUserAuth } from "@/lib/userAuthContext";

const VISITOR_ID_KEY = "piu_vid_v1";
const SESSION_ATTRIB_KEY = "piu_attrib_v1";

function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_ID_KEY, generated);
    return generated;
  } catch {
    return "";
  }
}

function resolveSessionAttribution(): {
  utmSource?: string;
  utmCampaign?: string;
  referrer: string;
} {
  let utmSource: string | undefined;
  let utmCampaign: string | undefined;
  let referrer = document.referrer || "direct";

  try {
    const params = new URLSearchParams(window.location.search);
    const rawSource = params.get("utm_source")?.trim();
    const rawCampaign = params.get("utm_campaign")?.trim();
    const fbclid = params.get("fbclid");
    const gclid = params.get("gclid");
    const ttclid = params.get("ttclid");

    if (rawSource) utmSource = rawSource;
    else if (fbclid) utmSource = "facebook";
    else if (gclid) utmSource = "google";
    else if (ttclid) utmSource = "tiktok";

    if (rawCampaign) utmCampaign = rawCampaign;

    const cachedRaw = sessionStorage.getItem(SESSION_ATTRIB_KEY);
    if (utmSource || utmCampaign || (referrer && referrer !== "direct" && !referrer.includes(window.location.hostname))) {
      sessionStorage.setItem(
        SESSION_ATTRIB_KEY,
        JSON.stringify({ utmSource, utmCampaign, referrer }),
      );
    } else if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as {
        utmSource?: string;
        utmCampaign?: string;
        referrer?: string;
      };
      utmSource = utmSource || parsed.utmSource;
      utmCampaign = utmCampaign || parsed.utmCampaign;
      if ((!referrer || referrer === "direct") && parsed.referrer) {
        referrer = parsed.referrer;
      }
    }
  } catch {
    // ignore storage errors
  }

  return { utmSource, utmCampaign, referrer };
}

export default function TelemetryCollector() {
  const pathname = usePathname();
  const { user } = useUserAuth();
  const lastSentRef = useRef<{ key: string; at: number } | null>(null);
  const userIdRef = useRef<string | undefined>(user?.id);

  useEffect(() => {
    userIdRef.current = user?.id;
  }, [user?.id]);

  useEffect(() => {
    // Do not track admin dashboard visits to keep visitor stats clean
    if (pathname.startsWith("/admin")) return;

    let isCancelled = false;

    async function sendTelemetry(options?: {
      overridePage?: string;
      isStepProgress?: boolean;
    }) {
      try {
        const uid = userIdRef.current || "anon";
        const resolvedPage =
          options?.overridePage ||
          (pathname === "/gancxadeba" && typeof window !== "undefined" && window.location.search
            ? `${pathname}${window.location.search}`
            : pathname || "/");
        const reportKey = `${uid}:${resolvedPage}`;
        const now = Date.now();

        // Prevent StrictMode / rapid duplicate sends for the exact same page + user within 15s
        if (
          lastSentRef.current &&
          lastSentRef.current.key === reportKey &&
          now - lastSentRef.current.at < 15_000
        ) {
          return;
        }
        lastSentRef.current = { key: reportKey, at: now };

        let batteryLevel: number | null = null;
        let batteryCharging: boolean | null = null;
        let batteryProtected = false;

        if (typeof navigator !== "undefined" && "getBattery" in navigator) {
          try {
            const batteryManager = await (
              navigator as unknown as {
                getBattery: () => Promise<{ level: number; charging: boolean }>;
              }
            ).getBattery();
            batteryLevel = Math.round(batteryManager.level * 100);
            batteryCharging = Boolean(batteryManager.charging);
          } catch {
            batteryProtected = true;
          }
        } else {
          batteryProtected = true;
        }

        if (isCancelled) return;

        const width = window.screen.width;
        const isMobile =
          /iphone|ipod|android.*mobile|blackberry|opera mini|iemobile/i.test(
            navigator.userAgent,
          ) || width < 768;
        const isTablet =
          /ipad|android(?!.*mobile)/i.test(navigator.userAgent) ||
          (width >= 768 && width <= 1024);
        const deviceType: "mobile" | "tablet" | "desktop" = isTablet
          ? "tablet"
          : isMobile
          ? "mobile"
          : "desktop";

        const visitorId = getOrCreateVisitorId();
        const { utmSource, utmCampaign, referrer } = resolveSessionAttribution();

        const payload = {
          visitorId,
          screenResolution: `${window.screen.width}x${window.screen.height}`,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          deviceType,
          language: navigator.language || "ka",
          batteryLevel,
          batteryCharging,
          batteryProtected,
          page: resolvedPage,
          isStepProgress: Boolean(options?.isStepProgress),
          referrer,
          utmSource,
          utmCampaign,
          connectionType:
            (
              navigator as unknown as {
                connection?: { effectiveType?: string };
              }
            ).connection?.effectiveType || undefined,
        };

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (userIdRef.current) {
          try {
            const { data } = await supabase.auth.getSession();
            if (data.session?.access_token) {
              headers.Authorization = `Bearer ${data.session.access_token}`;
            }
          } catch {
            // ignore
          }
        }

        fetch("/api/telemetry", {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch(() => {
          // ignore network errors
        });
      } catch {
        // non-blocking
      }
    }

    const timer = setTimeout(() => {
      void sendTelemetry();
    }, 300);

    const onStepChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ page?: string; isStepProgress?: boolean }>)
        .detail;
      if (!detail?.page) return;
      void sendTelemetry({
        overridePage: detail.page,
        isStepProgress: detail.isStepProgress ?? true,
      });
    };

    window.addEventListener("piu:step-change", onStepChange);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      window.removeEventListener("piu:step-change", onStepChange);
    };
  }, [pathname, user?.id]);

  return null;
}
