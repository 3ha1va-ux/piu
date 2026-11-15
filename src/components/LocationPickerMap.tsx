"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  ZoomControl,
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
import "leaflet/dist/leaflet.css";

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

function ClickHandler({
  onPick,
}: {
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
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

  useEffect(() => {
    if (lat == null || lng == null) return;
    map.flyTo([lat, lng], Math.max(map.getZoom(), 14), { duration: 0.55 });
  }, [lat, lng, map]);

  return null;
}

export default function LocationPickerMap({
  lat,
  lng,
  onPick,
  onLocateError,
}: LocationPickerMapProps) {
  const ready = useClientReady();
  const [locating, setLocating] = useState(false);

  function handleLocateMe() {
    if (locating) return;
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      onLocateError?.("თქვენს მოწყობილობას არ აქვს GPS / ლოკაციის მხარდაჭერა.");
      return;
    }

    setLocating(true);

    const applyPosition = (pos: GeolocationPosition) => {
      setLocating(false);
      const { latitude, longitude } = pos.coords;
      if (!isInsideGeorgia(latitude, longitude)) {
        onLocateError?.(
          "თქვენი მიმდებარეობა საქართველოს ფარგლებს გარეთაა — მონიშნეთ წერტილი რუკაზე.",
        );
        return;
      }
      onPick(latitude, longitude);
    };

    const reportGeoFailure = (err: GeolocationPositionError) => {
      setLocating(false);
      if (err.code === err.PERMISSION_DENIED) {
        onLocateError?.(
          "ლოკაციაზე წვდომა დაბლოკილია — ჩართეთ ბრაუზერის პარამეტრებში ან მონიშნეთ რუკაზე ხელით.",
        );
      } else if (err.code === err.TIMEOUT) {
        onLocateError?.("ლოკაციის დადგენის დრო ამოიწურა — სცადეთ თავიდან ან მონიშნეთ რუკაზე.");
      } else {
        onLocateError?.("მიმდებარეობის დადგენა ვერ მოხერხდა — მონიშნეთ წერტილი რუკაზე.");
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
        რუკა იტვირთება…
      </div>
    );
  }

  const center: [number, number] =
    lat != null && lng != null ? [lat, lng] : GEORGIA_CENTER;
  const zoom = lat != null && lng != null ? 14 : GEORGIA_ZOOM;

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={center}
        zoom={zoom}
        className="h-full w-full"
        zoomControl={false}
        minZoom={6.5}
        maxZoom={19}
        maxBounds={GEORGIA_MAX_BOUNDS}
        maxBoundsViscosity={GEORGIA_MAX_BOUNDS_VISCOSITY}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          subdomains={["a", "b", "c"]}
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        <ZoomControl position="bottomright" />
        <ClickHandler onPick={onPick} />
        <FlyToSelection lat={lat} lng={lng} />
        {lat != null && lng != null ? (
          <Marker position={[lat, lng]} icon={pickIcon} />
        ) : null}
      </MapContainer>

      <button
        type="button"
        onClick={handleLocateMe}
        disabled={locating}
        aria-label="ჩემი მდებარეობის მონიშვნა"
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
        <span>{locating ? "იძებნება…" : "ჩემი მდებარეობა"}</span>
      </button>
    </div>
  );
}
