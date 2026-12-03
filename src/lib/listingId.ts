import type { AnimalType, ListingTone } from "@/data/listings-types";

const KA_MAP: Record<string, string> = {
  ა: "a",
  ბ: "b",
  გ: "g",
  დ: "d",
  ე: "e",
  ვ: "v",
  ზ: "z",
  თ: "t",
  ი: "i",
  კ: "k",
  ლ: "l",
  მ: "m",
  ნ: "n",
  ო: "o",
  პ: "p",
  ჟ: "zh",
  რ: "r",
  ს: "s",
  ტ: "t",
  უ: "u",
  ფ: "f",
  ქ: "q",
  ღ: "gh",
  ყ: "y",
  შ: "sh",
  ჩ: "ch",
  ც: "ts",
  ძ: "dz",
  წ: "ts",
  ჭ: "ch",
  ხ: "kh",
  ჯ: "j",
  ჰ: "h",
};

const RU_MAP: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

const UNKNOWN_NAMES = new Set([
  "უცნობი",
  "unknown",
  "неизвестно",
  "ucnobi",
  "utsnobi",
]);

/** Convert Georgian, Russian, or Latin text into a clean ASCII URL slug. */
export function transliterateToSlug(input: string, maxLen = 28): string {
  const lower = input.trim().toLowerCase();
  if (!lower) return "";
  let out = "";
  for (const ch of lower) {
    if (KA_MAP[ch] !== undefined) {
      out += KA_MAP[ch];
    } else if (RU_MAP[ch] !== undefined) {
      out += RU_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
}

/**
 * Generate an SEO-friendly Latin slug ID ending in a unique 5-digit code.
 * Examples:
 * - "dakarguli-dzagli-jeka-48291"
 * - "napovni-kata-73914"
 * - "chuqdeba-dzagli-laqi-51820"
 */
export function generateListingSlugId(params?: {
  tone?: ListingTone;
  animal?: AnimalType;
  name?: string;
}): string {
  const code = String(Math.floor(10000 + Math.random() * 90000));
  if (!params?.tone || !params?.animal) {
    return `gancxadeba-${code}`;
  }

  const toneSlug =
    params.tone === "lost"
      ? "dakarguli"
      : params.tone === "found"
      ? "napovni"
      : "chuqdeba";
  const animalSlug = params.animal === "კატა" ? "kata" : "dzagli";

  const rawName = (params.name ?? "").trim();
  const isUnknown = !rawName || UNKNOWN_NAMES.has(rawName.toLowerCase());
  const nameSlug = isUnknown ? "" : transliterateToSlug(rawName, 24);

  const parts = [toneSlug, animalSlug, nameSlug, code].filter(Boolean);
  return parts.join("-");
}

/**
 * Extract the short human-readable Listing ID for display on cards, detail page,
 * A4 street posters, and search matching.
 * - "dakarguli-dzagli-jeka-48291" -> "#48291"
 * - "2539" -> "#2539"
 * - "u-mw3vdw2s-wg1v9" -> "#WG1V9"
 */
export function getListingDisplayId(id: string): string {
  const trimmed = (id || "").trim();
  if (!trimmed) return "";
  if (/^\d+$/.test(trimmed)) return `#${trimmed}`;
  const numTail = trimmed.match(/-(\d{4,6})$/);
  if (numTail) return `#${numTail[1]}`;
  const legacyTail = trimmed.match(/-([a-z0-9]{4,8})$/i);
  if (legacyTail) return `#${legacyTail[1].toUpperCase()}`;
  return `#${trimmed.slice(-6).toUpperCase()}`;
}

/** Raw code without the leading '#' (for search matching). */
export function getListingRawCode(id: string): string {
  return getListingDisplayId(id).replace(/^#/, "").toLowerCase();
}
