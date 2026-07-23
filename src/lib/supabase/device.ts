/**
 * Device identity cookie — ties browser library to a Supabase profile.
 * Not an admin session. Users get a signed device token; admin is separate.
 */

import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const DEVICE_COOKIE = "epic_device_v1";
const MAX_AGE_SEC = 60 * 60 * 24 * 400; // ~13 months

function secret(): string {
  return (
    process.env.DEVICE_SECRET?.trim() ||
    process.env.ADMIN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()?.slice(0, 48) ||
    process.env.ADMIN_PASSWORD?.trim() ||
    (process.env.NODE_ENV !== "production"
      ? "epic-os-dev-device-secret"
      : "epic-os-device-misconfigured")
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

export function mintDeviceToken(deviceId: string): string {
  const id = deviceId.trim() || randomBytes(16).toString("hex");
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SEC;
  const payload = `d1.${id}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyDeviceToken(
  token: string | undefined | null,
): string | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [v, id, expStr, sig] = parts;
  if (v !== "d1" || !id || !expStr || !sig) return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  const payload = `${v}.${id}.${expStr}`;
  if (!safeEqual(sig, sign(payload))) return null;
  return id;
}

export async function getDeviceIdFromCookies(): Promise<string | null> {
  try {
    const jar = await cookies();
    return verifyDeviceToken(jar.get(DEVICE_COOKIE)?.value);
  } catch {
    return null;
  }
}

export function deviceCookieOptions(token: string) {
  return {
    name: DEVICE_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE_SEC,
  };
}

/** Client-side stable id (localStorage) — server signs it into cookie */
export const CLIENT_DEVICE_KEY = "epic-os-device-id";
