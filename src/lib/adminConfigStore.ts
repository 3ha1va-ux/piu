import "server-only";

import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { supabaseAdmin } from "@/lib/supabase";

const CONFIG_USER_EMAIL = "system-config@internal.piu.ge";
const LOCAL_CONFIG_PATH = path.join(process.cwd(), "data", "admin-config.json");
const CACHE_TTL_MS = 15_000;
const MAX_AUDIT_ENTRIES = 50;

export type AdminAuditEntry = {
  id: string;
  at: string;
  action: string;
  details: string;
};

export type BlockedIpEntry = {
  ip: string;
  reason?: string;
  userId?: string;
  blockedAt: string;
};

export type BlockedEmailEntry = {
  email: string;
  reason?: string;
  blockedAt: string;
};

export type AdminConfig = {
  /** Master switch: hide all 3,000 static demo listings from public site/map/search/sitemap */
  hideDemoListings: boolean;
  /** Individual static demo listing IDs hidden by admin */
  hiddenDemoIds: string[];
  /** Blocked IP addresses (prevented from posting/editing/uploading) */
  blockedIps: BlockedIpEntry[];
  /** Blocked email addresses (prevented from posting/editing/uploading) */
  blockedEmails: BlockedEmailEntry[];
  /** Custom admin username (overrides ADMIN_USER env when set) */
  adminUsername?: string;
  /** Salted scrypt password hash: "scrypt:<saltHex>:<hashHex>" */
  adminPasswordHash?: string;
  /** Rolling log of recent admin actions */
  auditLog: AdminAuditEntry[];
  updatedAt?: string;
};

const DEFAULT_CONFIG: AdminConfig = {
  hideDemoListings: false,
  hiddenDemoIds: [],
  blockedIps: [],
  blockedEmails: [],
  auditLog: [],
};

let cachedConfig: AdminConfig | null = null;
let cachedAt = 0;
let lastForcedConfigAt = 0;
let configUserIdCache: string | null = null;

export function isSystemConfigEmail(email?: string | null): boolean {
  return (email || "").toLowerCase() === CONFIG_USER_EMAIL;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordHash(plain: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function normalizeConfig(raw: unknown): AdminConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CONFIG };
  const obj = raw as Record<string, unknown>;
  return {
    hideDemoListings: Boolean(obj.hideDemoListings),
    hiddenDemoIds: Array.isArray(obj.hiddenDemoIds)
      ? obj.hiddenDemoIds.filter((x): x is string => typeof x === "string")
      : [],
    blockedIps: Array.isArray(obj.blockedIps)
      ? (obj.blockedIps as BlockedIpEntry[]).filter(
          (x) => Boolean(x) && typeof x.ip === "string" && x.ip.trim().length > 0,
        )
      : [],
    blockedEmails: Array.isArray(obj.blockedEmails)
      ? (obj.blockedEmails as BlockedEmailEntry[]).filter(
          (x) =>
            Boolean(x) &&
            typeof x.email === "string" &&
            x.email.trim().length > 0,
        )
      : [],
    adminUsername:
      typeof obj.adminUsername === "string" && obj.adminUsername.trim()
        ? obj.adminUsername.trim()
        : undefined,
    adminPasswordHash:
      typeof obj.adminPasswordHash === "string" &&
      obj.adminPasswordHash.startsWith("scrypt:")
        ? obj.adminPasswordHash
        : undefined,
    auditLog: Array.isArray(obj.auditLog)
      ? (obj.auditLog as AdminAuditEntry[]).slice(0, MAX_AUDIT_ENTRIES)
      : [],
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : undefined,
  };
}

function readLocalConfig(): AdminConfig | null {
  try {
    if (!existsSync(LOCAL_CONFIG_PATH)) return null;
    const raw = readFileSync(LOCAL_CONFIG_PATH, "utf8");
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalConfig(config: AdminConfig): void {
  try {
    const dir = path.dirname(LOCAL_CONFIG_PATH);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(LOCAL_CONFIG_PATH, JSON.stringify(config, null, 2), "utf8");
  } catch {
    // Ignore on read-only serverless filesystem
  }
}

async function findConfigUser(): Promise<{
  id: string;
  config: AdminConfig | null;
} | null> {
  try {
    if (configUserIdCache) {
      const { data, error } = await supabaseAdmin.auth.admin.getUserById(
        configUserIdCache,
      );
      if (!error && data?.user) {
        const meta = data.user.app_metadata as Record<string, unknown> | undefined;
        return {
          id: data.user.id,
          config: meta?.piu_admin_config
            ? normalizeConfig(meta.piu_admin_config)
            : null,
        };
      }
      configUserIdCache = null;
    }

    // Scan auth users pages to find our private config user
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error || !data?.users?.length) break;
      const match = data.users.find((u) => isSystemConfigEmail(u.email));
      if (match) {
        configUserIdCache = match.id;
        const meta = match.app_metadata as Record<string, unknown> | undefined;
        return {
          id: match.id,
          config: meta?.piu_admin_config
            ? normalizeConfig(meta.piu_admin_config)
            : null,
        };
      }
      if (data.users.length < 200) break;
    }
  } catch (err) {
    console.warn("Admin config lookup fallback:", err);
  }
  return null;
}

export async function getAdminConfig(
  forceFreshOrMinTs: boolean | number = false,
): Promise<AdminConfig> {
  const now = Date.now();
  const forceBool = forceFreshOrMinTs === true;
  const needsFreshForMutation =
    typeof forceFreshOrMinTs === "number" &&
    cachedAt < forceFreshOrMinTs &&
    now - lastForcedConfigAt >= 1_000;

  if (
    !forceBool &&
    !needsFreshForMutation &&
    cachedConfig &&
    now - cachedAt < CACHE_TTL_MS
  ) {
    return cachedConfig;
  }

  if (needsFreshForMutation) {
    lastForcedConfigAt = now;
  }

  const remote = await findConfigUser();
  if (remote?.config) {
    cachedConfig = remote.config;
    cachedAt = Date.now();
    return remote.config;
  }

  const local = readLocalConfig();
  const resolved = local ?? { ...DEFAULT_CONFIG };
  cachedConfig = resolved;
  cachedAt = Date.now();
  return resolved;
}

export async function updateAdminConfig(
  mutator: (current: AdminConfig) => AdminConfig,
  audit?: { action: string; details: string },
): Promise<AdminConfig> {
  const current = await getAdminConfig(true);
  const next = normalizeConfig(mutator({ ...current }));
  next.updatedAt = new Date().toISOString();

  if (audit) {
    const entry: AdminAuditEntry = {
      id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      at: next.updatedAt,
      action: audit.action,
      details: audit.details,
    };
    next.auditLog = [entry, ...next.auditLog].slice(0, MAX_AUDIT_ENTRIES);
  }

  // Persist to private Supabase Auth app_metadata (100% unreachable by public anon key)
  try {
    const existing = await findConfigUser();
    if (existing) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(
        existing.id,
        {
          app_metadata: { piu_admin_config: next },
        },
      );
      if (error) {
        console.error("Failed to update Supabase admin config:", error.message);
      }
    } else {
      const randomPass = crypto.randomBytes(32).toString("hex");
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: CONFIG_USER_EMAIL,
        password: randomPass,
        email_confirm: false,
        ban_duration: "876000h", // Permanently unloginable internal storage record
        app_metadata: { piu_admin_config: next },
      });
      if (!error && data?.user) {
        configUserIdCache = data.user.id;
      } else if (error) {
        console.error("Failed to create Supabase admin config record:", error.message);
      }
    }
  } catch (err) {
    console.error("Admin config remote persistence error:", err);
  }

  writeLocalConfig(next);
  cachedConfig = next;
  cachedAt = Date.now();
  return next;
}

export function invalidateAdminConfigCache(): void {
  cachedConfig = null;
  cachedAt = 0;
}

/**
 * Verify admin login credentials against persisted scrypt hash (if password was
 * changed in the Admin Panel) or fall back to ADMIN_USER / ADMIN_PASSWORD env vars.
 */
export async function verifyAdminCredentials(
  username: string,
  password: string,
): Promise<boolean> {
  if (!username || !password) return false;
  const config = await getAdminConfig();
  const expectedUser = config.adminUsername || process.env.ADMIN_USER || "admin";
  if (username !== expectedUser) return false;

  if (config.adminPasswordHash) {
    return verifyPasswordHash(password, config.adminPasswordHash);
  }

  const expectedPass = process.env.ADMIN_PASSWORD || "piu2026";
  const a = Buffer.from(password);
  const b = Buffer.from(expectedPass);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Check if a static demo listing is currently hidden from public view. */
export function isDemoListingHidden(id: string, config: AdminConfig): boolean {
  if (config.hideDemoListings) return true;
  if (config.hiddenDemoIds.length === 0) return false;
  return config.hiddenDemoIds.includes(id);
}

export function extractClientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1"
  );
}

export function isIpBlocked(ip: string, config: AdminConfig): boolean {
  const clean = ip.trim();
  if (!clean) return false;
  return config.blockedIps.some((entry) => entry.ip === clean);
}

export function isEmailBlocked(
  email: string | null | undefined,
  config: AdminConfig,
): boolean {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return false;
  return config.blockedEmails.some(
    (entry) => entry.email.toLowerCase() === clean,
  );
}
