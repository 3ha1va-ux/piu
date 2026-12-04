"use client";

import { useEffect } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import type { AnimalType, ListingTone } from "@/data/listings-types";
import { mapPinHtml } from "@/lib/markerStyles";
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
  zoom = 15,
}: {
  lat: number;
  lng: number;
  animal: AnimalType;
  tone: ListingTone;
  zoom?: number;
}) {
  const { t } = useI18n();
  const { html, width, height, tipY } = mapPinHtml(animal, tone, true);
  const icon = L.divIcon({
    className: "ipove-marker cursor-pointer",
    iconSize: [width, height],
    iconAnchor: [width / 2, tipY],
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
      <Marker
        position={[lat, lng]}
        icon={icon}
        interactive={true}
        eventHandlers={{
          click: () => {
            window.open(navUrl, "_blank", "noopener,noreferrer");
          },
        }}
      >
        <Tooltip direction="top" offset={[0, -tipY + 4]}>
          <span className="text-xs font-semibold text-ink">
            {t.map.routeTitle} ↗
          </span>
        </Tooltip>
      </Marker>
    </MapContainer>
  );
}
