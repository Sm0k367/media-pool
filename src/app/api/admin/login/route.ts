import { NextResponse } from "next/server";
import {
  adminPasswordConfigured,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createAdminSession,
  sessionCookieOptions,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { adminAudit } from "@/lib/supabase/db";

function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

/** Owner-only admin login — regular users cannot authenticate */
export async function POST(req: Request) {
  const ip = clientIp(req);
  const ua = req.headers.get("user-agent");

  try {
    const limit = checkLoginRateLimit(ip);
    if (!limit.ok) {
      void adminAudit({
        action: "admin_login_rate_limited",
        ok: false,
        ip,
        userAgent: ua,
      });
      return NextResponse.json(
        {
          ok: false,
          error: `Too many attempts. Try again in ${limit.retryAfterSec}s.`,
        },
        { status: 429 },
      );
    }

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
            "Owner admin not configured. Set ADMIN_PASSWORD in host env (you only).",
        },
        { status: 503 },
      );
    }

    if (!verifyAdminPassword(password)) {
      void adminAudit({
        action: "admin_login_failed",
        ok: false,
        ip,
        userAgent: ua,
      });
      // Constant-ish delay against brute force
      await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
      return NextResponse.json(
        { ok: false, error: "Access denied — owner only" },
        { status: 401 },
      );
    }

    clearLoginRateLimit(ip);
    const token = createAdminSession();
    const res = NextResponse.json({
      ok: true,
      admin: true,
      role: "owner",
      message: "Owner session active",
    });
    const opts = sessionCookieOptions(token);
    res.cookies.set(opts.name, opts.value, {
      httpOnly: opts.httpOnly,
      secure: opts.secure,
      sameSite: opts.sameSite,
      path: opts.path,
      maxAge: opts.maxAge,
    });
    void adminAudit({
      action: "admin_login_ok",
      ok: true,
      ip,
      userAgent: ua,
    });
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "login failed" },
      { status: 500 },
    );
  }
}
