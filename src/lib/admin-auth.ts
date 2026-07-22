/**
 * Deploy-anywhere admin auth.
 * Works on Vercel · Railway · Render · Docker · Cloudflare (Node runtime).
 * Env: ADMIN_PASSWORD (required for admin) · ADMIN_SECRET (optional signing key)
 */

import { createHmac, timingSafeEqual, randomBytes } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "epic_admin_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

/** Cookie signing — never reuse PIXIO_API_KEY or other third-party keys */
function secret(): string {
  const s =
    process.env.ADMIN_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "";
  if (s) return s;
  // Dev-only fallback — never a real API key
  if (process.env.NODE_ENV !== "production") {
    return "epic-os-dev-admin-change-me";
  }
  // Production without secret: still works if ADMIN_PASSWORD set (used above)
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

/** Create signed session token */
export function createAdminSession(): string {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SEC;
  const nonce = randomBytes(8).toString("hex");
  const payload = `v1.${exp}.${nonce}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminSession(token: string | undefined | null): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 4) return false;
  const [v, expStr, nonce, sig] = parts;
  if (v !== "v1" || !expStr || !nonce || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const payload = `${v}.${expStr}.${nonce}`;
  const expected = sign(payload);
  return safeEqual(sig, expected);
}

export function verifyAdminPassword(password: string): boolean {
  const expected = expectedAdminPassword();
  if (!expected) {
    // Dev convenience: if no password set, allow "admin" only in non-production
    if (process.env.NODE_ENV !== "production") {
      return password === "admin" || password === "epic";
    }
    return false;
  }
  return safeEqual(password.trim(), expected);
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
    sameSite: "lax" as const,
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
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
  };
}

/** Redacted runtime snapshot for admin dashboard */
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
