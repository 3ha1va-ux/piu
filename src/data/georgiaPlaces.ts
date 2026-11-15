/** Common Georgia places for instant address suggestions */
export type GeorgiaPlace = {
  label: string;
  place: string;
  lat: number;
  lng: number;
  /** Leaflet zoom — city ≈ 12, district ≈ 14.5 */
  zoom: number;
  /** Optional [west, south, east, north] for fitBounds */
  bbox?: [number, number, number, number];
};

const CITY = 12;
const DISTRICT = 14.5;

export const GEORGIA_PLACES: GeorgiaPlace[] = [
  {
    label: "თბილისი",
    place: "თბილისი",
    lat: 41.7151,
    lng: 44.8271,
    zoom: CITY,
    bbox: [44.7, 41.65, 44.95, 41.84],
  },
  {
    label: "ავლაბარი",
    place: "თბილისი · ავლაბარი",
    lat: 41.6915,
    lng: 44.8165,
    zoom: DISTRICT,
    bbox: [44.8, 41.68, 44.835, 41.705],
  },
  {
    label: "ვაკე",
    place: "თბილისი · ვაკე",
    lat: 41.7085,
    lng: 44.758,
    zoom: DISTRICT,
    bbox: [44.73, 41.69, 44.78, 41.73],
  },
  {
    label: "საბურთალო",
    place: "თბილისი · საბურთალო",
    lat: 41.722,
    lng: 44.748,
    zoom: DISTRICT,
    bbox: [44.72, 41.7, 44.78, 41.75],
  },
  {
    label: "ისანი",
    place: "თბილისი · ისანი",
    lat: 41.688,
    lng: 44.852,
    zoom: DISTRICT,
  },
  {
    label: "გლდანი",
    place: "თბილისი · გლდანი",
    lat: 41.798,
    lng: 44.825,
    zoom: DISTRICT,
  },
  {
    label: "დიდუბე",
    place: "თბილისი · დიდუბე",
    lat: 41.755,
    lng: 44.79,
    zoom: DISTRICT,
  },
  {
    label: "ნაძალადევი",
    place: "თბილისი · ნაძალადევი",
    lat: 41.735,
    lng: 44.775,
    zoom: DISTRICT,
  },
  {
    label: "ვარკეთილი",
    place: "თბილისი · ვარკეთილი",
    lat: 41.685,
    lng: 44.88,
    zoom: DISTRICT,
  },
  {
    label: "დიღომი",
    place: "თბილისი · დიღომი",
    lat: 41.77,
    lng: 44.74,
    zoom: DISTRICT,
  },
  {
    label: "ორთაჭალა",
    place: "თბილისი · ორთაჭალა",
    lat: 41.678,
    lng: 44.825,
    zoom: DISTRICT,
  },
  {
    label: "მთაწმინდა",
    place: "თბილისი · მთაწმინდა",
    lat: 41.696,
    lng: 44.79,
    zoom: DISTRICT,
  },
  {
    label: "ვერა",
    place: "თბილისი · ვერა",
    lat: 41.705,
    lng: 44.78,
    zoom: DISTRICT,
  },
  {
    label: "ჩუღურეთი",
    place: "თბილისი · ჩუღურეთი",
    lat: 41.71,
    lng: 44.81,
    zoom: DISTRICT,
  },
  {
    label: "სამგორი",
    place: "თბილისი · სამგორი",
    lat: 41.68,
    lng: 44.9,
    zoom: DISTRICT,
  },
  {
    label: "ლილო",
    place: "თბილისი · ლილო",
    lat: 41.69,
    lng: 44.96,
    zoom: DISTRICT,
  },
  {
    label: "ქუთაისი",
    place: "ქუთაისი",
    lat: 42.2679,
    lng: 42.6946,
    zoom: CITY,
    bbox: [42.62, 42.22, 42.78, 42.32],
  },
  {
    label: "ბათუმი",
    place: "ბათუმი",
    lat: 41.6168,
    lng: 41.6367,
    zoom: CITY,
    bbox: [41.58, 41.58, 41.68, 41.67],
  },
  {
    label: "რუსთავი",
    place: "რუსთავი",
    lat: 41.5495,
    lng: 44.9932,
    zoom: CITY,
  },
  {
    label: "ზუგდიდი",
    place: "ზუგდიდი",
    lat: 42.5088,
    lng: 41.8709,
    zoom: CITY,
  },
  {
    label: "გორი",
    place: "გორი",
    lat: 41.9842,
    lng: 44.1158,
    zoom: CITY,
  },
  {
    label: "ფოთი",
    place: "ფოთი",
    lat: 42.146,
    lng: 41.672,
    zoom: CITY,
  },
  {
    label: "თელავი",
    place: "თელავი",
    lat: 41.9198,
    lng: 45.4732,
    zoom: CITY,
  },
  {
    label: "მცხეთა",
    place: "მცხეთა",
    lat: 41.8451,
    lng: 44.72,
    zoom: DISTRICT,
  },
  {
    label: "ქობულეთი",
    place: "ქობულეთი",
    lat: 41.8214,
    lng: 41.7753,
    zoom: CITY,
  },
  {
    label: "ახალციხე",
    place: "ახალციხე",
    lat: 41.639,
    lng: 42.986,
    zoom: CITY,
  },
  {
    label: "მარნეული",
    place: "მარნეული",
    lat: 41.4756,
    lng: 44.8108,
    zoom: CITY,
  },
  {
    label: "სენაკი",
    place: "სენაკი",
    lat: 42.2706,
    lng: 42.0678,
    zoom: CITY,
  },
  {
    label: "ოზურგეთი",
    place: "ოზურგეთი",
    lat: 41.9244,
    lng: 42.0058,
    zoom: CITY,
  },
  {
    label: "ხაშური",
    place: "ხაშური",
    lat: 41.994,
    lng: 43.599,
    zoom: CITY,
  },
  {
    label: "ბორჯომი",
    place: "ბორჯომი",
    lat: 41.844,
    lng: 43.383,
    zoom: CITY,
  },
  {
    label: "წყალტუბო",
    place: "წყალტუბო",
    lat: 42.326,
    lng: 42.599,
    zoom: CITY,
  },
  {
    label: "საგარეჯო",
    place: "საგარეჯო",
    lat: 41.7338,
    lng: 45.3315,
    zoom: CITY,
  },
  {
    label: "გურჯაანი",
    place: "გურჯაანი",
    lat: 41.7429,
    lng: 45.789,
    zoom: CITY,
  },
  {
    label: "ქარელი",
    place: "ქარელი",
    lat: 42.0217,
    lng: 43.8969,
    zoom: CITY,
  },
  {
    label: "კასპი",
    place: "კასპი",
    lat: 41.9252,
    lng: 44.4257,
    zoom: CITY,
  },
  {
    label: "დუშეთი",
    place: "დუშეთი",
    lat: 42.0842,
    lng: 44.6969,
    zoom: CITY,
  },
  {
    label: "ზესტაფონი",
    place: "ზესტაფონი",
    lat: 42.1105,
    lng: 43.0528,
    zoom: CITY,
  },
  {
    label: "სამტრედია",
    place: "სამტრედია",
    lat: 42.1611,
    lng: 42.3414,
    zoom: CITY,
  },
  {
    label: "ჭიათურა",
    place: "ჭიათურა",
    lat: 42.2981,
    lng: 43.2989,
    zoom: CITY,
  },
  {
    label: "საჩხერე",
    place: "საჩხერე",
    lat: 42.3453,
    lng: 43.4194,
    zoom: CITY,
  },
  {
    label: "ბოლნისი",
    place: "ბოლნისი",
    lat: 41.4481,
    lng: 44.5381,
    zoom: CITY,
  },
  {
    label: "გარდაბანი",
    place: "გარდაბანი",
    lat: 41.4606,
    lng: 45.0928,
    zoom: CITY,
  },
  {
    label: "თეთრიწყარო",
    place: "თეთრიწყარო",
    lat: 41.5453,
    lng: 44.4614,
    zoom: CITY,
  },
  {
    label: "ახალქალაქი",
    place: "ახალქალაქი",
    lat: 41.4056,
    lng: 43.4861,
    zoom: CITY,
  },
  {
    label: "სიღნაღი",
    place: "სიღნაღი",
    lat: 41.6186,
    lng: 45.9219,
    zoom: DISTRICT,
  },
  {
    label: "ლაგოდეხი",
    place: "ლაგოდეხი",
    lat: 41.8267,
    lng: 46.2767,
    zoom: CITY,
  },
  {
    label: "ყვარელი",
    place: "ყვარელი",
    lat: 41.9531,
    lng: 45.8153,
    zoom: CITY,
  },
  {
    label: "ახმეტა",
    place: "ახმეტა",
    lat: 42.0311,
    lng: 45.2075,
    zoom: CITY,
  },
  {
    label: "დედოფლისწყარო",
    place: "დედოფლისწყარო",
    lat: 41.4653,
    lng: 46.1039,
    zoom: CITY,
  },
  {
    label: "ლანჩხუთი",
    place: "ლანჩხუთი",
    lat: 42.0903,
    lng: 42.0325,
    zoom: CITY,
  },
  {
    label: "ჩოხატაური",
    place: "ჩოხატაური",
    lat: 42.0192,
    lng: 42.2389,
    zoom: CITY,
  },
  {
    label: "აბაშა",
    place: "აბაშა",
    lat: 42.2042,
    lng: 42.2014,
    zoom: CITY,
  },
  {
    label: "მარტვილი",
    place: "მარტვილი",
    lat: 42.4144,
    lng: 42.3792,
    zoom: CITY,
  },
  {
    label: "ხობი",
    place: "ხობი",
    lat: 42.3156,
    lng: 41.8989,
    zoom: CITY,
  },
  {
    label: "ხონი",
    place: "ხონი",
    lat: 42.3228,
    lng: 42.4208,
    zoom: CITY,
  },
  {
    label: "ტყიბული",
    place: "ტყიბული",
    lat: 42.3503,
    lng: 42.9983,
    zoom: CITY,
  },
  {
    label: "ამბროლაური",
    place: "ამბროლაური",
    lat: 42.5211,
    lng: 43.1622,
    zoom: CITY,
  },
  {
    label: "მესტია",
    place: "მესტია",
    lat: 43.0458,
    lng: 42.7278,
    zoom: DISTRICT,
  },
  {
    label: "სტეფანწმინდა",
    place: "სტეფანწმინდა",
    lat: 42.6567,
    lng: 44.6433,
    zoom: DISTRICT,
  },
  {
    label: "ბაკურიანი",
    place: "ბაკურიანი",
    lat: 41.7497,
    lng: 43.5325,
    zoom: DISTRICT,
  },
  {
    label: "გუდაური",
    place: "გუდაური",
    lat: 42.4769,
    lng: 44.4761,
    zoom: DISTRICT,
  },
];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestLocalPlace(
  lat: number,
  lng: number,
): { label: string; place: string; distanceKm: number } {
  let best = GEORGIA_PLACES[0];
  let bestDist = Infinity;
  for (const candidate of GEORGIA_PLACES) {
    const d = haversineKm(lat, lng, candidate.lat, candidate.lng);
    if (d < bestDist) {
      bestDist = d;
      best = candidate;
    }
  }
  const exactThresholdKm = best.zoom >= DISTRICT ? 4 : 6;
  const place =
    bestDist <= exactThresholdKm ? best.place : `${best.place} (მიმდებარედ)`;
  return {
    label: best.label,
    place,
    distanceKm: bestDist,
  };
}

export function searchLocalPlaces(query: string, limit = 8): GeorgiaPlace[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return GEORGIA_PLACES.filter(
    (p) =>
      p.label.toLowerCase().includes(q) || p.place.toLowerCase().includes(q),
  ).slice(0, limit);
}
