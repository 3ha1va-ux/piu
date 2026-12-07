import { NextResponse } from "next/server";
import { createSessionToken, setSessionCookie } from "@/lib/adminAuth";
import { verifyAdminCredentials } from "@/lib/adminConfigStore";

export const runtime = "nodejs";

/** Per-IP sliding-window brute-force protection: max 5 failed logins per 15 min. */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const failedAttemptsByIp = new Map<string, number[]>();

function getClientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isIpLockedOut(ip: string): boolean {
  const now = Date.now();
  const recent = (failedAttemptsByIp.get(ip) ?? []).filter(
    (ts) => now - ts < WINDOW_MS,
  );
  if (recent.length === 0) {
    failedAttemptsByIp.delete(ip);
    return false;
  }
  failedAttemptsByIp.set(ip, recent);
  return recent.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  if (failedAttemptsByIp.size > 1500) {
    for (const [k, list] of failedAttemptsByIp.entries()) {
      const fresh = list.filter((ts) => now - ts < WINDOW_MS);
      if (fresh.length === 0) failedAttemptsByIp.delete(k);
      else failedAttemptsByIp.set(k, fresh);
    }
  }
  const recent = (failedAttemptsByIp.get(ip) ?? []).filter(
    (ts) => now - ts < WINDOW_MS,
  );
  recent.push(now);
  failedAttemptsByIp.set(ip, recent);
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (isIpLockedOut(ip)) {
      return NextResponse.json(
        { error: "ზედმეტად ბევრი წარუმატებელი მცდელობა. სცადეთ 15 წუთში." },
        { status: 429 },
      );
    }

    const body = await request.json();
    const { username, password } = body ?? {};

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username ||
      !password
    ) {
      return NextResponse.json(
        { error: "გთხოვთ შეიყვანოთ მომხმარებელი და პაროლი" },
        { status: 400 },
      );
    }

    const isValid = await verifyAdminCredentials(username, password);
    if (!isValid) {
      recordFailedAttempt(ip);
      return NextResponse.json(
        { error: "მომხმარებელი ან პაროლი არასწორია" },
        { status: 401 },
      );
    }

    failedAttemptsByIp.delete(ip);
    const token = await createSessionToken(username);
    const response = NextResponse.json({ ok: true, user: username });
    setSessionCookie(response, token);
    return response;
  } catch {
    return NextResponse.json(
      { error: "სისტემური შეცდომა ავტორიზაციისას" },
      { status: 500 },
    );
  }
}
