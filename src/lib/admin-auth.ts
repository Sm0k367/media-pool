/**
 * OWNER-ONLY admin auth.
 * Only the site operator (you) with ADMIN_PASSWORD can sign in.
 * Regular studio users never get admin access.
 *
 * Env: ADMIN_PASSWORD (required in production) · ADMIN_SECRET (cookie signing)
 */

import { createHmac, timingSafeEqual, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { supabaseConfigured, supabaseServerReady } from "@/lib/supabase/env";

export const ADMIN_COOKIE = "epic_admin_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

/** In-memory login rate limit (per isolate; good enough for owner gate) */
const loginHits = new Map<string, { n: number; t: number }>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;

function secret(): string {
  const s =
    process.env.ADMIN_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "";
  if (s) return s;
  if (process.env.NODE_ENV !== "production") {
    return "epic-os-dev-admin-change-me";
  }
  return "epic-os-production-misconfigured-set-ADMIN_SECRET";
}

export function adminPasswordConfigured(): boolean {
  return !!(
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.ADMIN_TOKEN?.trim()
  );
}

export function expectedAdminPassword(): string | null {
  return (
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.ADMIN_TOKEN?.trim() ||
    null
  );
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export function createAdminSession(): string {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SEC;
  const nonce = randomBytes(8).toString("hex");
  // Owner claim baked into token
  const payload = `v1.owner.${exp}.${nonce}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminSession(token: string | undefined | null): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  // v1.owner.exp.nonce.sig
  if (parts.length !== 5) return false;
  const [v, role, expStr, nonce, sig] = parts;
  if (v !== "v1" || role !== "owner" || !expStr || !nonce || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const payload = `${v}.${role}.${expStr}.${nonce}`;
  return safeEqual(sig, sign(payload));
}

export function verifyAdminPassword(password: string): boolean {
  const expected = expectedAdminPassword();
  if (!expected) {
    // Dev only — never open admin without password in production
    if (process.env.NODE_ENV !== "production") {
      return password === "admin" || password === "epic";
    }
    return false;
  }
  return safeEqual(password.trim(), expected);
}

/** Rate-limit login attempts by IP key */
export function checkLoginRateLimit(ip: string): {
  ok: boolean;
  retryAfterSec?: number;
} {
  const key = ip || "unknown";
  const now = Date.now();
  const row = loginHits.get(key);
  if (!row || now - row.t > WINDOW_MS) {
    loginHits.set(key, { n: 1, t: now });
    return { ok: true };
  }
  if (row.n >= MAX_ATTEMPTS) {
    return {
      ok: false,
      retryAfterSec: Math.ceil((WINDOW_MS - (now - row.t)) / 1000),
    };
  }
  row.n += 1;
  return { ok: true };
}

export function clearLoginRateLimit(ip: string): void {
  loginHits.delete(ip || "unknown");
}

export async function isAdminAuthenticated(): Promise<boolean> {
  try {
    const jar = await cookies();
    const token = jar.get(ADMIN_COOKIE)?.value;
    return verifyAdminSession(token);
  } catch {
    return false;
  }
}

export function sessionCookieOptions(token: string) {
  return {
    name: ADMIN_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: MAX_AGE_SEC,
  };
}

export function clearSessionCookieOptions() {
  return {
    name: ADMIN_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: 0,
  };
}

export function getDeploySnapshot() {
  const platform =
    process.env.VERCEL === "1"
      ? "vercel"
      : process.env.RAILWAY_ENVIRONMENT
        ? "railway"
        : process.env.RENDER === "true"
          ? "render"
          : process.env.CF_PAGES === "1"
            ? "cloudflare-pages"
            : process.env.FLY_APP_NAME
              ? "fly"
              : process.env.NODE_ENV === "production"
                ? "production"
                : "local";

  const pixio = !!(
    process.env.PIXIO_API_KEY?.trim() &&
    process.env.EPIC_LOCAL_ONLY !== "1" &&
    process.env.EPIC_LOCAL_ONLY !== "true"
  );

  return {
    ok: true,
    app: "media-pool",
    version: process.env.npm_package_version || "1.0.0",
    platform,
    nodeEnv: process.env.NODE_ENV || "development",
    localOnly:
      process.env.EPIC_LOCAL_ONLY === "1" ||
      process.env.EPIC_LOCAL_ONLY === "true",
    pixioConfigured: pixio,
    pixioBase: process.env.PIXIO_BASE_URL || "https://beta.pixio.myapps.ai",
    adminConfigured: adminPasswordConfigured(),
    adminOwnerOnly: true,
    supabaseConfigured: supabaseConfigured(),
    supabaseServerReady: supabaseServerReady(),
    commit:
      process.env.VERCEL_GIT_COMMIT_SHA ||
      process.env.RAILWAY_GIT_COMMIT_SHA ||
      process.env.RENDER_GIT_COMMIT ||
      process.env.CF_PAGES_COMMIT_SHA ||
      null,
    region:
      process.env.VERCEL_REGION ||
      process.env.RAILWAY_REGION ||
      process.env.FLY_REGION ||
      null,
    uptimeSec: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
