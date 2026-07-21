import { NextResponse } from "next/server";
import {
  adminPasswordConfigured,
  createAdminSession,
  sessionCookieOptions,
  verifyAdminPassword,
} from "@/lib/admin-auth";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      password?: string;
      token?: string;
    };
    const password = (body.password || body.token || "").trim();
    if (!password) {
      return NextResponse.json(
        { ok: false, error: "Password required" },
        { status: 400 },
      );
    }

    if (!adminPasswordConfigured() && process.env.NODE_ENV === "production") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Set ADMIN_PASSWORD (or ADMIN_TOKEN) in your host env before using admin in production.",
        },
        { status: 503 },
      );
    }

    if (!verifyAdminPassword(password)) {
      return NextResponse.json(
        { ok: false, error: "Wrong password" },
        { status: 401 },
      );
    }

    const token = createAdminSession();
    const res = NextResponse.json({ ok: true, admin: true });
    const opts = sessionCookieOptions(token);
    res.cookies.set(opts.name, opts.value, {
      httpOnly: opts.httpOnly,
      secure: opts.secure,
      sameSite: opts.sameSite,
      path: opts.path,
      maxAge: opts.maxAge,
    });
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "login failed" },
      { status: 500 },
    );
  }
}
