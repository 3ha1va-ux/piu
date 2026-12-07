import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  createSessionToken,
  isAuthenticatedServer,
  setSessionCookie,
} from "@/lib/adminAuth";
import {
  getAdminConfig,
  hashPassword,
  updateAdminConfig,
  verifyAdminCredentials,
} from "@/lib/adminConfigStore";
import { isR2Enabled } from "@/lib/mediaStorage";
import { petListings } from "@/data/listings-data";
import { supabaseAdmin } from "@/lib/supabase";
import { invalidateUserListingsCache } from "@/lib/userListingsStore";

export const runtime = "nodejs";

export async function GET() {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const [config, listingsRes] = await Promise.all([
      getAdminConfig(true),
      supabaseAdmin.from("listings").select("id, status"),
    ]);

    const rows = Array.isArray(listingsRes.data) ? listingsRes.data : [];
    const activeUserCount = rows.filter((r) => r.status === "active").length;
    const hiddenUserCount = rows.filter((r) => r.status === "hidden").length;
    const resolvedUserCount = rows.filter(
      (r) => r.status === "resolved" || r.status === "adopted",
    ).length;

    return NextResponse.json({
      hideDemoListings: config.hideDemoListings,
      hiddenDemoCount: config.hideDemoListings
        ? petListings.length
        : config.hiddenDemoIds.length,
      totalDemoCount: petListings.length,
      adminUsername: config.adminUsername || process.env.ADMIN_USER || "admin",
      hasCustomPassword: Boolean(config.adminPasswordHash),
      blockedIps: config.blockedIps,
      blockedEmails: config.blockedEmails,
      auditLog: config.auditLog,
      updatedAt: config.updatedAt || null,
      r2Enabled: isR2Enabled(),
      stats: {
        totalUserListings: rows.length,
        activeUserCount,
        hiddenUserCount,
        resolvedUserCount,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "შეცდომა პარამეტრების ჩატვირთვისას";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?:
        | "change_password"
        | "toggle_demo"
        | "hide_all_site"
        | "unhide_all_site"
        | "block_ip"
        | "unblock_ip"
        | "block_email"
        | "unblock_email";
      currentPassword?: string;
      newPassword?: string;
      newUsername?: string;
      hideDemoListings?: boolean;
      ip?: string;
      email?: string;
      reason?: string;
    };

    const action = body?.action;

    if (action === "change_password") {
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      const newUsername = String(body.newUsername || "").trim();

      if (!currentPassword || !newPassword) {
        return NextResponse.json(
          { error: "შეიყვანეთ მიმდინარე და ახალი პაროლი" },
          { status: 400 },
        );
      }

      if (newPassword.length < 8) {
        return NextResponse.json(
          { error: "ახალი პაროლი უნდა შეიცავდეს მინიმუმ 8 სიმბოლოს" },
          { status: 400 },
        );
      }

      if (newUsername && (newUsername.length < 3 || newUsername.length > 40)) {
        return NextResponse.json(
          { error: "მომხმარებლის სახელი უნდა იყოს 3–40 სიმბოლო" },
          { status: 400 },
        );
      }

      const currentConfig = await getAdminConfig(true);
      const currentUser =
        currentConfig.adminUsername || process.env.ADMIN_USER || "admin";
      const valid = await verifyAdminCredentials(currentUser, currentPassword);
      if (!valid) {
        return NextResponse.json(
          { error: "მიმდინარე პაროლი არასწორია" },
          { status: 401 },
        );
      }

      const nextHash = hashPassword(newPassword);
      const finalUsername = newUsername || currentUser;

      await updateAdminConfig(
        (cfg) => ({
          ...cfg,
          adminUsername: finalUsername,
          adminPasswordHash: nextHash,
        }),
        {
          action: "პაროლის შეცვლა",
          details:
            finalUsername !== currentUser
              ? `შეიცვალა ადმინის სახელი (${finalUsername}) და პაროლი`
              : "შეიცვალა ადმინის პაროლი",
        },
      );

      // Issue a fresh JWT cookie for the active admin session
      const freshToken = await createSessionToken(finalUsername);
      const res = NextResponse.json({
        ok: true,
        adminUsername: finalUsername,
        message: "ადმინის პაროლი წარმატებით შეიცვალა",
      });
      setSessionCookie(res, freshToken);
      return res;
    }

    if (action === "toggle_demo") {
      const hide = Boolean(body.hideDemoListings);
      await updateAdminConfig(
        (cfg) => ({
          ...cfg,
          hideDemoListings: hide,
          hiddenDemoIds: hide ? cfg.hiddenDemoIds : [],
        }),
        {
          action: hide ? "დემო განცხადებების დამალვა" : "დემო განცხადებების გამოჩენა",
          details: hide
            ? `საიტიდან დაიმალა ყველა (${petListings.length}) დემო განცხადება`
            : `საიტზე გამოჩნდა ყველა (${petListings.length}) დემო განცხადება`,
        },
      );

      try {
        revalidatePath("/");
        revalidatePath("/dzieba");
        revalidatePath("/sitemap.xml");
      } catch {
        // ignore
      }

      return NextResponse.json({
        ok: true,
        hideDemoListings: hide,
        message: hide
          ? `ყველა (${petListings.length}) დემო განცხადება დაიმალა საიტიდან`
          : `ყველა (${petListings.length}) დემო განცხადება ისევ ჩანს საიტზე`,
      });
    }

    if (action === "hide_all_site" || action === "unhide_all_site") {
      const hide = action === "hide_all_site";
      await supabaseAdmin
        .from("listings")
        .update({
          status: hide ? "hidden" : "active",
          updated_at: new Date().toISOString(),
        })
        .eq("status", hide ? "active" : "hidden");

      await updateAdminConfig(
        (cfg) => ({
          ...cfg,
          hideDemoListings: hide,
          hiddenDemoIds: hide ? cfg.hiddenDemoIds : [],
        }),
        {
          action: hide ? "მთლიანი საიტის გასუფთავება (დამალვა)" : "ყველა განცხადების აღდგენა",
          details: hide
            ? "დაიმალა ყველა დემო და მომხმარებლის განცხადება"
            : "აღდგა ყველა დამალული დემო და მომხმარებლის განცხადება",
        },
      );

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
          ? "ყველა განცხადება დაიმალა — საიტი სუფთაა გაშვებისთვის"
          : "ყველა დამალული განცხადება ისევ გამოჩნდა",
      });
    }

    if (action === "block_ip") {
      const ip = String(body.ip || "").trim();
      const reason = String(body.reason || "").trim().slice(0, 140) || undefined;
      if (!ip || ip.length < 3 || ip.length > 64 || /\s/.test(ip)) {
        return NextResponse.json(
          { error: "შეიყვანეთ სწორი IP მისამართი" },
          { status: 400 },
        );
      }

      await updateAdminConfig(
        (cfg) => {
          if (cfg.blockedIps.some((b) => b.ip === ip)) return cfg;
          return {
            ...cfg,
            blockedIps: [
              { ip, reason, blockedAt: new Date().toISOString() },
              ...cfg.blockedIps,
            ].slice(0, 500),
          };
        },
        {
          action: "IP დაბლოკვა",
          details: reason ? `${ip} (${reason})` : ip,
        },
      );

      return NextResponse.json({
        ok: true,
        message: `IP ${ip} დაიბლოკა`,
      });
    }

    if (action === "unblock_ip") {
      const ip = String(body.ip || "").trim();
      if (!ip) {
        return NextResponse.json({ error: "IP აუცილებელია" }, { status: 400 });
      }

      await updateAdminConfig(
        (cfg) => ({
          ...cfg,
          blockedIps: cfg.blockedIps.filter((b) => b.ip !== ip),
        }),
        {
          action: "IP განბლოკვა",
          details: ip,
        },
      );

      return NextResponse.json({
        ok: true,
        message: `IP ${ip} განიბლოკა`,
      });
    }

    if (action === "block_email") {
      const email = String(body.email || "").trim().toLowerCase();
      const reason = String(body.reason || "").trim().slice(0, 140) || undefined;
      if (!email || !email.includes("@") || email.length > 160) {
        return NextResponse.json(
          { error: "შეიყვანეთ სწორი ელ-ფოსტა" },
          { status: 400 },
        );
      }

      await updateAdminConfig(
        (cfg) => {
          if (cfg.blockedEmails.some((b) => b.email === email)) return cfg;
          return {
            ...cfg,
            blockedEmails: [
              { email, reason, blockedAt: new Date().toISOString() },
              ...cfg.blockedEmails,
            ].slice(0, 500),
          };
        },
        {
          action: "ელ-ფოსტის დაბლოკვა",
          details: reason ? `${email} (${reason})` : email,
        },
      );

      return NextResponse.json({
        ok: true,
        message: `${email} დაიბლოკა`,
      });
    }

    if (action === "unblock_email") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!email) {
        return NextResponse.json({ error: "ელ-ფოსტა აუცილებელია" }, { status: 400 });
      }

      await updateAdminConfig(
        (cfg) => ({
          ...cfg,
          blockedEmails: cfg.blockedEmails.filter((b) => b.email !== email),
        }),
        {
          action: "ელ-ფოსტის განბლოკვა",
          details: email,
        },
      );

      return NextResponse.json({
        ok: true,
        message: `${email} განიბლოკა`,
      });
    }

    return NextResponse.json({ error: "უცნობი მოქმედება" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "შეცდომა ოპერაციისას";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
