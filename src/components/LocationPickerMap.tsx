"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import {
  GEORGIA_CENTER,
  GEORGIA_MAX_BOUNDS,
  GEORGIA_MAX_BOUNDS_VISCOSITY,
  GEORGIA_ZOOM,
} from "@/data/listings-types";
import { useClientReady } from "@/lib/useClientReady";
import { useI18n, type Locale } from "@/lib/i18n";
import "leaflet/dist/leaflet.css";

const COPY: Record<
  Locale,
  {
    outsideGeorgia: string;
    geoDenied: string;
    geoTimeout: string;
    geoFailed: string;
    locateAria: string;
    locating: string;
    expandMap: string;
    collapseMap: string;
    tapToPin: string;
    pinSelected: string;
    doneBtn: string;
    zoomIn: string;
    zoomOut: string;
  }
> = {
  ka: {
    outsideGeorgia:
      "თქვენი მიმდებარეობა საქართველოს ფარგლებს გარეთაა — მონიშნეთ წერტილი რუკაზე.",
    geoDenied:
      "ლოკაციაზე წვდომა დაბლოკილია — ჩართეთ ბრაუზერის პარამეტრებში ან მონიშნეთ რუკაზე ხელით.",
    geoTimeout:
      "ლოკაციის დადგენის დრო ამოიწურა — სცადეთ თავიდან ან მონიშნეთ რუკაზე.",
    geoFailed:
      "მიმდებარეობის დადგენა ვერ მოხერხდა — მონიშნეთ წერტილი რუკაზე.",
    locateAria: "ჩემი მდებარეობის მონიშვნა",
    locating: "იძებნება…",
    expandMap: "მთელ ეკრანზე გაშლა",
    collapseMap: "რუკის დაპატარავება",
    tapToPin: "დააჭირეთ რუკას წერტილის მოსანიშნად",
    pinSelected: "წერტილი მონიშნულია",
    doneBtn: "დასრულება",
    zoomIn: "მიახლოება",
    zoomOut: "დაშორება",
  },
  en: {
    outsideGeorgia:
      "Your location is outside Georgia — please pick a point on the map.",
    geoDenied:
      "Location access is blocked — enable it in browser settings or pick manually on the map.",
    geoTimeout:
      "Location request timed out — try again or pick a point on the map.",
    geoFailed:
      "Could not determine your location — please pick a point on the map.",
    locateAria: "Pin my current location",
    locating: "Locating…",
    expandMap: "Expand map fullscreen",
    collapseMap: "Exit fullscreen map",
    tapToPin: "Tap the map to pin location",
    pinSelected: "Location pinned",
    doneBtn: "Done",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
  },
  ru: {
    outsideGeorgia:
      "Ваше местоположение за пределами Грузии — отметьте точку на карте.",
    geoDenied:
      "Доступ к геолокации заблокирован — разрешите его в настройках браузера или укажите точку на карте вручную.",
    geoTimeout:
      "Время определения местоположения истекло — попробуйте ещё раз или укажите точку на карте.",
    geoFailed:
      "Не удалось определить местоположение — отметьте точку на карте.",
    locateAria: "Отметить моё местоположение",
    locating: "Поиск…",
    expandMap: "Развернуть на весь экран",
    collapseMap: "Свернуть карту",
    tapToPin: "Нажмите на карту, чтобы отметить точку",
    pinSelected: "Точка отмечена",
    doneBtn: "Готово",
    zoomIn: "Приблизить",
    zoomOut: "Отдалить",
  },
};

type LocationPickerMapProps = {
  lat: number | null;
  lng: number | null;
  onPick: (lat: number, lng: number) => void;
  onLocateError?: (message: string) => void;
};

function isInsideGeorgia(lat: number, lng: number): boolean {
  return lat >= 40.6 && lat <= 43.9 && lng >= 39.2 && lng <= 47.2;
}

const pickIcon = L.divIcon({
  className: "ipove-picker",
  iconSize: [28, 36],
  iconAnchor: [14, 34],
  html: `<div style="width:28px;height:36px;display:flex;align-items:flex-end;justify-content:center">
    <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 0C7.373 0 2 5.373 2 12c0 8.25 12 24 12 24s12-15.75 12-24C26 5.373 20.627 0 14 0z" fill="#1f4a3a"/>
      <circle cx="14" cy="12" r="5" fill="#eef4f0"/>
    </svg>
  </div>`,
});

function MapEventsBridge({
  onPick,
  onViewChange,
}: {
  onPick: (lat: number, lng: number) => void;
  onViewChange: (center: [number, number], zoom: number) => void;
}) {
  const map = useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
    moveend() {
      const c = map.getCenter();
      onViewChange([c.lat, c.lng], map.getZoom());
    },
    zoomend() {
      const c = map.getCenter();
      onViewChange([c.lat, c.lng], map.getZoom());
    },
  });
  return null;
}

function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const safeInvalidate = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore unmount
      }
    };
    safeInvalidate();
    const timer = window.setTimeout(safeInvalidate, 180);
    const container = map.getContainer();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => safeInvalidate())
        : null;
    if (ro && container) ro.observe(container);
    return () => {
      window.clearTimeout(timer);
      ro?.disconnect();
    };
  }, [map]);
  return null;
}

function FlyToSelection({
  lat,
  lng,
}: {
  lat: number | null;
  lng: number | null;
}) {
  const map = useMap();
  const prevRef = useRef<string | null>(
    lat != null && lng != null ? `${lat},${lng}` : null,
  );

  useEffect(() => {
    if (lat == null || lng == null) return;
    const key = `${lat},${lng}`;
    if (prevRef.current === key) return;
    prevRef.current = key;
    map.flyTo([lat, lng], Math.max(map.getZoom(), 14), { duration: 0.5 });
  }, [lat, lng, map]);

  return null;
}

function BottomRightControls({
  isFullscreen,
  onToggleFullscreen,
  expandLabel,
  collapseLabel,
  zoomInLabel,
  zoomOutLabel,
}: {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  expandLabel: string;
  collapseLabel: string;
  zoomInLabel: string;
  zoomOutLabel: string;
}) {
  const map = useMap();

  return (
    <div
      className="pointer-events-auto absolute bottom-3 right-3 z-[1000] flex flex-col gap-2"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="flex flex-col overflow-hidden rounded-xl border border-black/10 bg-white/95 shadow-[0_4px_14px_rgba(20,32,28,0.16)] backdrop-blur-xs">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          aria-label={zoomInLabel}
          title={zoomInLabel}
          className="flex h-9 w-9 items-center justify-center text-base font-bold text-[var(--ink)] transition hover:bg-[var(--paper)] active:scale-95 cursor-pointer"
        >
          +
        </button>
        <div className="h-px bg-black/10" />
        <button
          type="button"
          onClick={() => map.zoomOut()}
          aria-label={zoomOutLabel}
          title={zoomOutLabel}
          className="flex h-9 w-9 items-center justify-center text-base font-bold text-[var(--ink)] transition hover:bg-[var(--paper)] active:scale-95 cursor-pointer"
        >
          −
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleFullscreen}
        aria-label={isFullscreen ? collapseLabel : expandLabel}
        title={isFullscreen ? collapseLabel : expandLabel}
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 bg-white/95 text-[var(--moss)] shadow-[0_4px_14px_rgba(20,32,28,0.16)] backdrop-blur-xs transition hover:bg-[var(--moss)] hover:text-white active:scale-95 cursor-pointer touch-manipulation"
      >
        {isFullscreen ? (
          <svg
            className="h-4.5 w-4.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
            />
          </svg>
        ) : (
          <svg
            className="h-4.5 w-4.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
            />
          </svg>
        )}
      </button>
    </div>
  );
}

export default function LocationPickerMap({
  lat,
  lng,
  onPick,
  onLocateError,
}: LocationPickerMapProps) {
  const { locale, t } = useI18n();
  const copy = COPY[locale];
  const ready = useClientReady();
  const [locating, setLocating] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [restoredView, setRestoredView] = useState<{
    center: [number, number];
    zoom: number;
  } | null>(null);

  const liveViewRef = useRef<{ center: [number, number]; zoom: number } | null>(
    null,
  );

  const toggleFullscreen = () => {
    if (liveViewRef.current) {
      setRestoredView(liveViewRef.current);
    }
    setIsFullscreen((prev) => !prev);
  };

  const exitFullscreen = () => {
    if (liveViewRef.current) {
      setRestoredView(liveViewRef.current);
    }
    setIsFullscreen(false);
  };

  // Close fullscreen on Escape & prevent background scrolling
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (liveViewRef.current) {
          setRestoredView(liveViewRef.current);
        }
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen]);

  function handleLocateMe() {
    if (locating) return;
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      onLocateError?.(t.map.geoNotSupported);
      return;
    }

    setLocating(true);

    const applyPosition = (pos: GeolocationPosition) => {
      setLocating(false);
      const { latitude, longitude } = pos.coords;
      if (!isInsideGeorgia(latitude, longitude)) {
        onLocateError?.(copy.outsideGeorgia);
        return;
      }
      onPick(latitude, longitude);
    };

    const reportGeoFailure = (err: GeolocationPositionError) => {
      setLocating(false);
      if (err.code === err.PERMISSION_DENIED) {
        onLocateError?.(copy.geoDenied);
      } else if (err.code === err.TIMEOUT) {
        onLocateError?.(copy.geoTimeout);
      } else {
        onLocateError?.(copy.geoFailed);
      }
    };

    navigator.geolocation.getCurrentPosition(
      applyPosition,
      (err) => {
        if (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE) {
          navigator.geolocation.getCurrentPosition(
            applyPosition,
            reportGeoFailure,
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
          );
          return;
        }
        reportGeoFailure(err);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }

  if (!ready) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#d8e6df] text-sm text-moss">
        {t.map.loadingMap}
      </div>
    );
  }

  const initialCenter: [number, number] =
    restoredView?.center ??
    (lat != null && lng != null ? [lat, lng] : GEORGIA_CENTER);
  const initialZoom =
    restoredView?.zoom ??
    (lat != null && lng != null ? 14 : GEORGIA_ZOOM);

  const mapContent = (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-[2000] h-[100dvh] w-screen bg-[#d8e6df]"
          : "relative h-full w-full"
      }
    >
      <MapContainer
        key={isFullscreen ? "picker-fs" : "picker-inline"}
        center={initialCenter}
        zoom={initialZoom}
        className="h-full w-full"
        zoomControl={false}
        attributionControl={false}
        zoomSnap={0.1}
        zoomDelta={0.5}
        minZoom={6.0}
        maxZoom={19}
        maxBounds={GEORGIA_MAX_BOUNDS}
        maxBoundsViscosity={GEORGIA_MAX_BOUNDS_VISCOSITY}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          maxNativeZoom={19}
          keepBuffer={4}
          updateWhenZooming={false}
          eventHandlers={{
            tileerror: (e) => {
              const img = e.tile as HTMLImageElement | undefined;
              if (!img) return;
              const retries = Number(img.dataset.retries || "0");
              if (retries >= 2) return;
              img.dataset.retries = String(retries + 1);
              const baseSrc = img.src.split("?")[0];
              window.setTimeout(() => {
                img.src = `${baseSrc}?r=${retries + 1}&t=${Date.now()}`;
              }, retries === 0 ? 500 : 1500);
            },
          }}
        />
        <InvalidateOnResize />
        <MapEventsBridge
          onPick={onPick}
          onViewChange={(center, zoom) => {
            liveViewRef.current = { center, zoom };
          }}
        />
        <FlyToSelection lat={lat} lng={lng} />
        {lat != null && lng != null ? (
          <Marker position={[lat, lng]} icon={pickIcon} />
        ) : null}
        <BottomRightControls
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          expandLabel={copy.expandMap}
          collapseLabel={copy.collapseMap}
          zoomInLabel={copy.zoomIn}
          zoomOutLabel={copy.zoomOut}
        />
      </MapContainer>

      {isFullscreen ? (
        <div className="pointer-events-none absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 z-[1000] flex items-start justify-between gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-black/10 bg-white/95 px-3 py-2 text-xs font-semibold text-[var(--ink)] shadow-[0_4px_14px_rgba(20,32,28,0.16)] backdrop-blur-xs">
            {lat != null && lng != null ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>{copy.pinSelected}</span>
                <button
                  type="button"
                  onClick={exitFullscreen}
                  className="ml-1 rounded-lg bg-[var(--moss)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[var(--leaf)] cursor-pointer"
                >
                  {copy.doneBtn}
                </button>
              </>
            ) : (
              <span>{copy.tapToPin}</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            aria-label={copy.locateAria}
            className="pointer-events-auto inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-black/10 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[var(--moss)] shadow-[0_4px_14px_rgba(20,32,28,0.16)] backdrop-blur-xs transition hover:bg-white active:scale-95 disabled:opacity-70 touch-manipulation cursor-pointer"
          >
            {locating ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--moss)] border-t-transparent" />
            ) : (
              <svg
                className="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3" strokeLinecap="round" />
                <circle cx="12" cy="12" r="7" />
              </svg>
            )}
            <span>{locating ? copy.locating : t.create.locateBtn}</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          aria-label={copy.locateAria}
          className="absolute top-2.5 right-2.5 z-[1000] inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-black/10 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[var(--moss)] shadow-[0_4px_14px_rgba(20,32,28,0.16)] backdrop-blur-xs transition hover:bg-white active:scale-95 disabled:opacity-70 touch-manipulation cursor-pointer"
        >
          {locating ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--moss)] border-t-transparent" />
          ) : (
            <svg
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3m0 14v3M2 12h3m14 0h3" strokeLinecap="round" />
              <circle cx="12" cy="12" r="7" />
            </svg>
          )}
          <span>{locating ? copy.locating : t.create.locateBtn}</span>
        </button>
      )}
    </div>
  );

  if (isFullscreen && typeof document !== "undefined") {
    return (
      <>
        <div className="h-full w-full bg-[#d8e6df]" />
        {createPortal(mapContent, document.body)}
      </>
    );
  }

  return mapContent;
}
