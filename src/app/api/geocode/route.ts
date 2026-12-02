import { NextResponse } from "next/server";
import { findNearestLocalPlace, searchLocalPlaces } from "@/data/georgiaPlaces";

export const runtime = "nodejs";

const NOMINATIM_HEADERS = {
  Accept: "application/json",
  "User-Agent": "PiuGePetMap/1.0 (https://piu.ge; support@piu.ge)",
};

export type GeocodeHit = {
  label: string;
  place: string;
  lat: number;
  lng: number;
  zoom: number;
  /** [west, south, east, north] when known */
  bbox?: [number, number, number, number];
  source: "local" | "osm";
};

type NominatimItem = {
  display_name?: string;
  lat?: string;
  lon?: string;
  name?: string;
  type?: string;
  class?: string;
  boundingbox?: [string, string, string, string];
  address?: {
    house_number?: string;
    road?: string;
    pedestrian?: string;
    footway?: string;
    park?: string;
    leisure?: string;
    quarter?: string;
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    country_code?: string;
  };
};

function isWithinGeorgia(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 40.6 &&
    lat <= 43.9 &&
    lng >= 39.2 &&
    lng <= 47.2
  );
}

function isConciseGeoName(value?: string): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 42 && !trimmed.includes("—");
}

function formatPlace(item: NominatimItem): string {
  const a = item.address ?? {};
  const district =
    a.suburb || a.neighbourhood || a.village || a.town || item.name || "";
  const city = a.city || a.town || a.county || a.state || "საქართველო";
  if (district && city && district !== city) return `${city} · ${district}`;
  return district || city || item.display_name || "საქართველო";
}

function formatReversePlace(item: NominatimItem): string | null {
  const a = item.address;
  if (!a) return null;
  if (a.country_code && a.country_code !== "ge") return null;

  const city = (a.city || a.town || a.county || a.state || "").trim();
  const rawDistrict = (
    a.neighbourhood ||
    a.quarter ||
    a.village ||
    a.town ||
    a.suburb ||
    a.city_district ||
    ""
  ).trim();
  const district = rawDistrict && rawDistrict !== city ? rawDistrict : "";

  const streetCandidate = a.road || a.pedestrian || a.footway || a.park || a.leisure;
  const street =
    isConciseGeoName(streetCandidate) &&
    streetCandidate.trim() !== city &&
    streetCandidate.trim() !== district
      ? streetCandidate.trim()
      : "";

  const landmarkFallback =
    !district && !street && isConciseGeoName(item.name) && item.name.trim() !== city
      ? item.name.trim()
      : "";

  const baseParts = [city, district || landmarkFallback].filter(Boolean);
  const base = baseParts.join(" · ");

  if (base && street && !base.includes(street)) {
    return `${base}, ${street}`;
  }
  return base || street || null;
}

function zoomFromBBox(bbox: [number, number, number, number]): number {
  const [west, south, east, north] = bbox;
  const latSpan = Math.abs(north - south);
  const lngSpan = Math.abs(east - west);
  const span = Math.max(latSpan, lngSpan);
  if (span > 0.45) return 11;
  if (span > 0.2) return 12;
  if (span > 0.08) return 13;
  if (span > 0.04) return 14;
  if (span > 0.02) return 15;
  return 16;
}

function zoomFromOsmType(item: NominatimItem): number {
  const t = `${item.class ?? ""}:${item.type ?? ""}`;
  if (t.includes("city") || t.includes("state")) return 12;
  if (t.includes("town") || t.includes("municipality")) return 13;
  if (t.includes("suburb") || t.includes("neighbourhood") || t.includes("quarter"))
    return 14.5;
  if (t.includes("village") || t.includes("hamlet")) return 14;
  if (t.includes("residential") || t.includes("pedestrian")) return 16;
  return 14;
}

function parseBBox(
  raw?: [string, string, string, string],
): [number, number, number, number] | undefined {
  if (!raw || raw.length !== 4) return undefined;
  // Nominatim: [south, north, west, east]
  const south = Number(raw[0]);
  const north = Number(raw[1]);
  const west = Number(raw[2]);
  const east = Number(raw[3]);
  if (![south, north, west, east].every(Number.isFinite)) return undefined;
  return [west, south, east, north];
}

async function reverseGeocode(lat: number, lng: number) {
  const nearest = findNearestLocalPlace(lat, lng);
  // Round to ~11m cells so nearby taps share cached Nominatim responses.
  const roundedLat = lat.toFixed(4);
  const roundedLng = lng.toFixed(4);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", roundedLat);
    url.searchParams.set("lon", roundedLng);
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("zoom", "18");
    url.searchParams.set("accept-language", "ka,en;q=0.8");

    const res = await fetch(url.toString(), {
      headers: NOMINATIM_HEADERS,
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(3500),
    });

    if (res.ok) {
      const data = (await res.json()) as NominatimItem;
      const place = formatReversePlace(data);
      if (place) {
        const hit: GeocodeHit = {
          label: place,
          place,
          lat,
          lng,
          zoom: 16,
          source: "osm",
        };
        return NextResponse.json(
          { hit },
          {
            headers: {
              "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
            },
          },
        );
      }
    }
  } catch {
    /* fallback to nearest Georgian municipality below */
  }

  const fallbackHit: GeocodeHit = {
    label: nearest.label,
    place: nearest.place,
    lat,
    lng,
    zoom: 14,
    source: "local",
  };
  return NextResponse.json(
    { hit: fallbackHit },
    { headers: { "Cache-Control": "public, s-maxage=60" } },
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");

  if (latParam !== null && lngParam !== null) {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (!isWithinGeorgia(lat, lng)) {
      return NextResponse.json(
        { error: "კოორდინატები საქართველოს ფარგლებს გარეთაა" },
        { status: 400 },
      );
    }
    return reverseGeocode(lat, lng);
  }

  const q = (searchParams.get("q") ?? "").trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [] as GeocodeHit[] });
  }

  const local = searchLocalPlaces(q, 8).map(
    (p): GeocodeHit => ({
      label: p.label,
      place: p.place,
      lat: p.lat,
      lng: p.lng,
      zoom: p.zoom,
      bbox: p.bbox,
      source: "local",
    }),
  );

  const results: GeocodeHit[] = [...local];
  const seen = new Set(local.map((p) => `${p.lat.toFixed(3)}:${p.lng.toFixed(3)}`));

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", `${q}, Georgia`);
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "6");
    url.searchParams.set("countrycodes", "ge");
    url.searchParams.set("accept-language", "ka,en;q=0.8");

    const res = await fetch(url.toString(), {
      headers: NOMINATIM_HEADERS,
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(3500),
    });

    if (res.ok) {
      const data = (await res.json()) as NominatimItem[];
      for (const item of data) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!isWithinGeorgia(lat, lng)) continue;
        const key = `${lat.toFixed(3)}:${lng.toFixed(3)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const place = formatPlace(item);
        const bbox = parseBBox(item.boundingbox);
        const zoom = bbox ? zoomFromBBox(bbox) : zoomFromOsmType(item);
        results.push({
          label: item.name || place,
          place,
          lat,
          lng,
          zoom,
          bbox,
          source: "osm",
        });
      }
    }
  } catch {
    /* local suggestions still returned */
  }

  return NextResponse.json(
    { results: results.slice(0, 10) },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
