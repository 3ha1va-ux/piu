export interface ResolvedSocialLink {
  href: string;
  label: string;
  platform:
    | "facebook"
    | "messenger"
    | "instagram"
    | "telegram"
    | "whatsapp"
    | "viber"
    | "tiktok"
    | "x"
    | "web";
}

const KNOWN_DOMAINS =
  "(?:(?:www\\.|m\\.|web\\.)?(?:facebook\\.com|fb\\.com|fb\\.me|messenger\\.com|m\\.me|instagram\\.com|instagr\\.am|t\\.me|telegram\\.me|wa\\.me|api\\.whatsapp\\.com|whatsapp\\.com|viber\\.com|invite\\.viber\\.com|tiktok\\.com|vk\\.com|x\\.com|twitter\\.com|linkedin\\.com|youtube\\.com|youtu\\.be))";

const URL_IN_TEXT_REGEX = new RegExp(
  `(https?:\\/\\/[^\\s<>"'\\)]+|www\\.[^\\s<>"'\\)]+|${KNOWN_DOMAINS}(?:\\/[^\\s<>"'\\)]*)?)`,
  "i",
);

const URL_GLOBAL_REGEX = new RegExp(
  `(https?:\\/\\/[^\\s<>"'\\)]+|www\\.[^\\s<>"'\\)]+|${KNOWN_DOMAINS}(?:\\/[^\\s<>"'\\)]*)?)`,
  "gi",
);

function trimTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,;:!?)\]]+$/, "");
}

function toSafeHttpUrl(candidate: string): URL | null {
  const cleaned = trimTrailingPunctuation(candidate.trim());
  if (!cleaned) return null;
  const withScheme = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `https://${cleaned}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function detectPlatform(hostname: string): ResolvedSocialLink["platform"] {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (host === "m.me" || host.endsWith("messenger.com")) return "messenger";
  if (host.endsWith("facebook.com") || host === "fb.com" || host === "fb.me")
    return "facebook";
  if (host.endsWith("instagram.com") || host === "instagr.am")
    return "instagram";
  if (host === "t.me" || host.endsWith("telegram.me")) return "telegram";
  if (host === "wa.me" || host.endsWith("whatsapp.com")) return "whatsapp";
  if (host.endsWith("viber.com")) return "viber";
  if (host.endsWith("tiktok.com")) return "tiktok";
  if (host === "x.com" || host.endsWith("twitter.com")) return "x";
  return "web";
}

function formatPlatformLabel(
  platform: ResolvedSocialLink["platform"],
  url: URL,
): string {
  switch (platform) {
    case "facebook":
      return "Facebook";
    case "messenger":
      return "Messenger";
    case "instagram":
      return "Instagram";
    case "telegram":
      return "Telegram";
    case "whatsapp":
      return "WhatsApp";
    case "viber":
      return "Viber";
    case "tiktok":
      return "TikTok";
    case "x":
      return "X / Twitter";
    default:
      return url.hostname.replace(/^www\./, "");
  }
}

/**
 * Safely resolves a user-entered social contact string (e.g. "facebook.com/john",
 * "https://fb.com/...", "t.me/user", "Telegram: @user") into a verified http(s) link.
 * Returns null if the string is plain text without a valid link.
 */
export function resolveSocialContact(raw?: string | null): ResolvedSocialLink | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Direct URL or URL embedded inside text
  const urlMatch = trimmed.match(URL_IN_TEXT_REGEX);
  if (urlMatch?.[1]) {
    const parsed = toSafeHttpUrl(urlMatch[1]);
    if (parsed) {
      const platform = detectPlatform(parsed.hostname);
      return {
        href: parsed.toString(),
        label: formatPlatformLabel(platform, parsed),
        platform,
      };
    }
  }

  // 2. Explicit Telegram or Instagram handle like "Telegram @user" / "ig: @user"
  const tgHandle = trimmed.match(/(?:telegram|tg)[\s:]*@([a-zA-Z0-9_]{3,32})/i);
  if (tgHandle?.[1]) {
    return {
      href: `https://t.me/${tgHandle[1]}`,
      label: `Telegram (@${tgHandle[1]})`,
      platform: "telegram",
    };
  }
  const igHandle = trimmed.match(/(?:instagram|insta|ig)[\s:]*@([a-zA-Z0-9_.]{2,30})/i);
  if (igHandle?.[1]) {
    return {
      href: `https://instagram.com/${igHandle[1]}`,
      label: `Instagram (@${igHandle[1]})`,
      platform: "instagram",
    };
  }

  return null;
}

export type TextSegment =
  | { kind: "text"; value: string }
  | { kind: "link"; value: string; href: string };

/**
 * Splits plain text (e.g. listing description) into safe text and http(s) link
 * segments so pasted Facebook/social links become 1-click clickable without HTML injection.
 */
export function splitTextWithLinks(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(URL_GLOBAL_REGEX)) {
    const rawMatched = match[0];
    const start = match.index ?? 0;
    const cleaned = trimTrailingPunctuation(rawMatched);
    const parsed = toSafeHttpUrl(cleaned);

    if (!parsed) continue;

    if (start > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, start) });
    }
    segments.push({
      kind: "link",
      value: cleaned,
      href: parsed.toString(),
    });
    lastIndex = start + cleaned.length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ kind: "text", value: text }];
}
