"use client";

import { useEffect } from "react";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import type { AnimalType, ListingTone } from "@/data/listings-types";
import { mapPinHtml, toneColor } from "@/lib/markerStyles";
import { useI18n } from "@/lib/i18n";
import "leaflet/dist/leaflet.css";

function InvalidateOnMount() {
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
    const t = setTimeout(safeInvalidate, 250);
    const container = map.getContainer();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => safeInvalidate())
        : null;
    if (ro && container) ro.observe(container);
    return () => {
      clearTimeout(t);
      ro?.disconnect();
    };
  }, [map]);
  return null;
}

export default function ListingMiniMap({
  lat,
  lng,
  animal,
  tone,
  name,
  place,
  photoUrl,
  zoom = 15,
}: {
  lat: number;
  lng: number;
  animal: AnimalType;
  tone: ListingTone;
  name?: string;
  place?: string;
  photoUrl?: string;
  zoom?: number;
}) {
  const { t, caption } = useI18n();
  const { html, width, height, tipY } = mapPinHtml(animal, tone, true);
  const icon = L.divIcon({
    className: "ipove-marker cursor-pointer",
    iconSize: [width, height],
    iconAnchor: [width / 2, tipY],
    popupAnchor: [0, -tipY + 6],
    html,
  });

  const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  return (
    <MapContainer
      center={[lat, lng]}
      zoom={zoom}
      className="h-full w-full"
      zoomControl={false}
      attributionControl={false}
      scrollWheelZoom={true}
      minZoom={7}
      maxZoom={18}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        maxNativeZoom={19}
        keepBuffer={3}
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
      <ZoomControl position="topright" />
      <InvalidateOnMount />
      <Marker position={[lat, lng]} icon={icon} interactive={true}>
        <Popup className="ipove-popup-wrap" closeButton={true} maxWidth={250} minWidth={210}>
          <div className="p-2.5 font-sans">
            <div className="flex items-center gap-2.5">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoUrl}
                  alt={name || ""}
                  className="h-11 w-11 shrink-0 rounded-lg object-cover bg-mist"
                />
              ) : null}
              <div className="min-w-0 flex-1 pr-3">
                <p
                  className="truncate text-[10px] font-bold uppercase tracking-wide"
                  style={{ color: toneColor(tone) }}
                >
                  {caption(animal, tone)}
                </p>
                {name ? (
                  <p className="truncate text-sm font-bold text-ink leading-tight">
                    {name}
                  </p>
                ) : null}
                {place ? (
                  <p className="truncate text-[11px] text-ink-soft mt-0.5">
                    {place}
                  </p>
                ) : null}
              </div>
            </div>
            <a
              href={navUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-moss px-3 text-xs font-semibold !text-white transition hover:bg-leaf"
            >
              <svg
                className="h-3.5 w-3.5 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <polygon points="3 11 22 2 13 21 11 13 3 11" />
              </svg>
              <span>{t.map.routeTitle} ↗</span>
            </a>
          </div>
        </Popup>
      </Marker>
    </MapContainer>
  );
}
