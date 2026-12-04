import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAuthenticatedServer } from "@/lib/adminAuth";
import { isSystemConfigEmail, updateAdminConfig } from "@/lib/adminConfigStore";
import { supabaseAdmin } from "@/lib/supabase";
import { invalidateUserListingsCache } from "@/lib/userListingsStore";

export const runtime = "nodejs";

type UserListingPreview = {
  id: string;
  name: string;
  tone: string;
  animal: string;
  status: string;
  place: string;
  createdAt: string;
};

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  provider: string;
  createdAt: string;
  lastSignInAt: string | null;
  banned: boolean;
  totalListings: number;
  activeListings: number;
  hiddenListings: number;
  resolvedListings: number;
  recentListings: UserListingPreview[];
};

export async function GET(request: Request) {
  const isAuth = await isAuthenticatedServer();
  if (!isAuth) {
    return NextResponse.json({ error: "უნებართვო წვდომა" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").toLowerCase().trim();
    const filter = searchParams.get("filter") || "all"; // all | with_listings | no_listings | banned
    const sort = searchParams.get("sort") || "newest"; // newest | most_listings | last_active

    // Fetch all registered auth users (up to 1,000 across 5 pages)
    const rawUsers = [];
    for (let page = 1; page <= 5; page++) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error || !data?.users?.length) break;
      rawUsers.push(...data.users);
      if (data.users.length < 200) break;
    }

    // Fetch listings metadata grouped by user_id
    const { data: listingRows } = await supabaseAdmin
      .from("listings")
      .select("id, user_id, name, tone, animal, status, place, created_at, contact_phone")
      .order("created_at", { ascending: false });

    const listingsByUser = new Map<
      string,
      Array<{
        id: string;
        name: string;
        tone: string;
        animal: string;
        status: string;
        place: string;
        created_at: string;
        contact_phone?: string;
      }>
    >();

    if (Array.isArray(listingRows)) {
      for (const row of listingRows) {
        if (!row.user_id) continue;
        const arr = listingsByUser.get(row.user_id) ?? [];
        arr.push(row);
        listingsByUser.set(row.user_id, arr);
      }
    }

    const now = Date.now();
    const allUsers: AdminUserRow[] = rawUsers
      .filter((u) => !isSystemConfigEmail(u.email))
      .map((u) => {
        const meta = (u.user_metadata || {}) as Record<string, unknown>;
        const appMeta = (u.app_metadata || {}) as Record<string, unknown>;
        const userListings = listingsByUser.get(u.id) ?? [];
        const bannedUntil = u.banned_until ? new Date(u.banned_until).getTime() : 0;
        const isBanned = Number.isFinite(bannedUntil) && bannedUntil > now;

        const activeListings = userListings.filter((l) => l.status === "active").length;
        const hiddenListings = userListings.filter((l) => l.status === "hidden").length;
        const resolvedListings = userListings.filter(
          (l) => l.status === "resolved" || l.status === "adopted",
        ).length;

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

        return {
          id: u.id,
          email: u.email || "—",
          name,
          avatarUrl,
          provider,
          createdAt: u.created_at,
          lastSignInAt: u.last_sign_in_at || null,
          banned: isBanned,
          totalListings: userListings.length,
          activeListings,
          hiddenListings,
          resolvedListings,
          recentListings: userListings.slice(0, 5).map((l) => ({
            id: l.id,
            name: l.name,
            tone: l.tone,
            animal: l.animal,
            status: l.status,
            place: l.place,
            createdAt: l.created_at,
          })),
        };
      });

    let filtered = allUsers;
    if (filter === "with_listings") {
      filtered = filtered.filter((u) => u.totalListings > 0);
    } else if (filter === "no_listings") {
      filtered = filtered.filter((u) => u.totalListings === 0);
    } else if (filter === "banned") {
      filtered = filtered.filter((u) => u.banned);
    }

    if (q) {
      filtered = filtered.filter((u) => {
        if (u.email.toLowerCase().includes(q)) return true;
        if (u.name.toLowerCase().includes(q)) return true;
        if (u.id.toLowerCase().includes(q)) return true;
        const phones = (listingsByUser.get(u.id) ?? []).map(
          (l) => l.contact_phone || "",
        );
        return phones.some((p) => p.toLowerCase().includes(q));
      });
    }

    if (sort === "most_listings") {
      filtered.sort(
        (a, b) =>
          b.totalListings - a.totalListings ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else if (sort === "last_active") {
      filtered.sort(
        (a, b) =>
          new Date(b.lastSignInAt || b.createdAt).getTime() -
          new Date(a.lastSignInAt || a.createdAt).getTime(),
      );
    } else {
      filtered.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }

    return NextResponse.json({
      users: filtered,
      summary: {
        totalUsers: allUsers.length,
        usersWithListings: allUsers.filter((u) => u.totalListings > 0).length,
        bannedUsers: allUsers.filter((u) => u.banned).length,
        totalUserListings: Array.isArray(listingRows) ? listingRows.length : 0,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "შეცდომა მომხმარებლების ჩატვირთვისას";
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
      userId?: string;
      email?: string;
      action?: "ban" | "unban" | "hide_listings" | "unhide_listings";
    };

    const userId = (body?.userId || "").trim();
    const action = body?.action;
    const label = (body?.email || userId).trim();

    if (!userId || !action) {
      return NextResponse.json(
        { error: "არასწორი მოთხოვნა" },
        { status: 400 },
      );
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
        action: ban ? "მომხმარებლის დაბლოკვა" : "მომხმარებლის განბლოკვა",
        details: label,
      });
      return NextResponse.json({
        ok: true,
        message: ban ? "მომხმარებელი დაიბლოკა" : "მომხმარებელი განიბლოკა",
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
        details: label,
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
