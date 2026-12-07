import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAuthenticatedServer } from "@/lib/adminAuth";
import {
  getAdminConfig,
  isEmailBlocked,
  isIpBlocked,
  isSystemConfigEmail,
  updateAdminConfig,
} from "@/lib/adminConfigStore";
import {
  supabaseAdmin,
  dbRowToPetListing,
  type DbListingRow,
} from "@/lib/supabase";
import { normalizeUserTelemetry } from "@/lib/userTelemetry";
import { invalidateUserListingsCache } from "@/lib/userListingsStore";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const userId = decodeURIComponent(id).trim();
    if (!userId) {
      return NextResponse.json({ error: "არასწორი ID" }, { status: 400 });
    }

    const [userRes, listingsRes, adminConfig] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(userId),
      supabaseAdmin
        .from("listings")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      getAdminConfig(true),
    ]);

    if (
      userRes.error ||
      !userRes.data?.user ||
      isSystemConfigEmail(userRes.data.user.email)
    ) {
      return NextResponse.json(
        { error: "მომხმარებელი ვერ მოიძებნა" },
        { status: 404 },
      );
    }

    const u = userRes.data.user;
    const meta = (u.user_metadata || {}) as Record<string, unknown>;
    const appMeta = (u.app_metadata || {}) as Record<string, unknown>;
    const telemetry = normalizeUserTelemetry(appMeta.piu_telemetry);

    const listings = Array.isArray(listingsRes.data)
      ? (listingsRes.data as DbListingRow[]).map(dbRowToPetListing)
      : [];

    const phones = Array.from(
      new Set(
        listings
          .map((l) => (l.contactPhone || "").trim())
          .filter(Boolean),
      ),
    );
    const socials = Array.from(
      new Set(
        listings
          .map((l) => (l.contactSocial || "").trim())
          .filter(Boolean),
      ),
    );

    const bannedUntil = u.banned_until ? new Date(u.banned_until).getTime() : 0;
    const banned = Number.isFinite(bannedUntil) && bannedUntil > Date.now();

    const name =
      (typeof meta.full_name === "string" && meta.full_name.trim()) ||
      (typeof meta.name === "string" && meta.name.trim()) ||
      (u.email ? u.email.split("@")[0] : "მომხმარებელი");

    const avatarUrl =
      (typeof meta.avatar_url === "string" && meta.avatar_url) ||
      (typeof meta.picture === "string" && meta.picture) ||
      null;

    const provider =
      (typeof appMeta.provider === "string" && appMeta.provider) || "email";

    const providers = Array.isArray(appMeta.providers)
      ? appMeta.providers.filter((x): x is string => typeof x === "string")
      : [provider];

    const ipsWithStatus = telemetry.ips.map((entry) => ({
      ...entry,
      blocked: isIpBlocked(entry.ip, adminConfig),
    }));

    return NextResponse.json({
      user: {
        id: u.id,
        email: u.email || "",
        emailConfirmedAt: u.email_confirmed_at || null,
        phone: u.phone || null,
        name,
        avatarUrl,
        provider,
        providers,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at || null,
        banned,
        bannedUntil: u.banned_until || null,
        emailBlocked: isEmailBlocked(u.email, adminConfig),
        phones,
        socials,
      },
      telemetry: {
        ips: ipsWithStatus,
        devices: telemetry.devices,
        events: telemetry.events,
        lastUpdatedAt: telemetry.lastUpdatedAt || null,
      },
      listings,
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "შეცდომა მომხმარებლის ჩატვირთვისას";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const userId = decodeURIComponent(id).trim();
    const body = (await request.json()) as {
      action?:
        | "block_ip"
        | "unblock_ip"
        | "block_email"
        | "unblock_email"
        | "ban"
        | "unban"
        | "hide_listings"
        | "unhide_listings";
      ip?: string;
      email?: string;
      reason?: string;
    };

    const action = body?.action;
    if (!action) {
      return NextResponse.json({ error: "არასწორი მოქმედება" }, { status: 400 });
    }

    if (action === "block_ip" || action === "unblock_ip") {
      const ip = (body.ip || "").trim();
      if (!ip) {
        return NextResponse.json(
          { error: "მიუთითეთ IP მისამართი" },
          { status: 400 },
        );
      }
      const block = action === "block_ip";
      await updateAdminConfig(
        (cfg) => {
          const rest = cfg.blockedIps.filter((x) => x.ip !== ip);
          if (block) {
            rest.unshift({
              ip,
              reason: (body.reason || "").trim().slice(0, 140) || undefined,
              userId,
              blockedAt: new Date().toISOString(),
            });
          }
          return { ...cfg, blockedIps: rest };
        },
        {
          action: block ? "IP-ის დაბლოკვა" : "IP-ის განბლოკვა",
          details: `${ip}${body.email ? ` (${body.email})` : ""}`,
        },
      );
      return NextResponse.json({
        ok: true,
        message: block
          ? `IP მისამართი ${ip} დაიბლოკა`
          : `IP მისამართი ${ip} განიბლოკა`,
      });
    }

    if (action === "block_email" || action === "unblock_email") {
      const email = (body.email || "").trim().toLowerCase();
      if (!email) {
        return NextResponse.json(
          { error: "მიუთითეთ ელ-ფოსტა" },
          { status: 400 },
        );
      }
      const block = action === "block_email";
      await updateAdminConfig(
        (cfg) => {
          const rest = cfg.blockedEmails.filter(
            (x) => x.email.toLowerCase() !== email,
          );
          if (block) {
            rest.unshift({
              email,
              reason: (body.reason || "").trim().slice(0, 140) || undefined,
              blockedAt: new Date().toISOString(),
            });
          }
          return { ...cfg, blockedEmails: rest };
        },
        {
          action: block ? "მეილის დაბლოკვა" : "მეილის განბლოკვა",
          details: email,
        },
      );
      return NextResponse.json({
        ok: true,
        message: block
          ? `მეილი ${email} დაემატა ბლოკ-სიაში`
          : `მეილი ${email} ამოიღეს ბლოკ-სიიდან`,
      });
    }

    if (action === "ban" || action === "unban") {
      const ban = action === "ban";
      const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        ban_duration: ban ? "876000h" : "none",
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      await updateAdminConfig((cfg) => cfg, {
        action: ban ? "ანგარიშის დაბლოკვა" : "ანგარიშის განბლოკვა",
        details: body.email || userId,
      });
      return NextResponse.json({
        ok: true,
        message: ban ? "მომხმარებლის ანგარიში დაიბლოკა" : "ანგარიში განიბლოკა",
      });
    }

    if (action === "hide_listings" || action === "unhide_listings") {
      const hide = action === "hide_listings";
      const { error } = await supabaseAdmin
        .from("listings")
        .update({
          status: hide ? "hidden" : "active",
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .eq("status", hide ? "active" : "hidden");

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      await updateAdminConfig((cfg) => cfg, {
        action: hide
          ? "მომხმარებლის განცხადებების დამალვა"
          : "მომხმარებლის განცხადებების გამოჩენა",
        details: body.email || userId,
      });
      invalidateUserListingsCache();
      try {
        revalidatePath("/");
        revalidatePath("/dzieba");
        revalidatePath("/sitemap.xml");
      } catch {
        // ignore
      }
      return NextResponse.json({
        ok: true,
        message: hide
          ? "მომხმარებლის ყველა აქტიური განცხადება დაიმალა"
          : "მომხმარებლის დამალული განცხადებები გამოჩნდა",
      });
    }

    return NextResponse.json({ error: "უცნობი მოქმედება" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "შეცდომა ოპერაციისას";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
