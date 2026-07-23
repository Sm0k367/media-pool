/**
 * Supabase session cookie (access + refresh) for browser cloud library.
 * Separate from owner admin cookie.
 */

import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const SB_SESSION_COOKIE = "epic_sb_session_v1";
const MAX_AGE_SEC = 60 * 60 * 24 * 30;

export type SbSessionBlob = {
  access_token: string;
  refresh_token: string;
  user_id: string;
  expires_at?: number;
};

function secret(): string {
  return (
    process.env.DEVICE_SECRET?.trim() ||
    process.env.ADMIN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()?.slice(0, 48) ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()?.slice(0, 32) ||
    process.env.ADMIN_PASSWORD?.trim() ||
    (process.env.NODE_ENV !== "production"
      ? "epic-os-dev-sb-session"
      : "epic-os-sb-session-misconfigured")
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

export function encodeSessionCookie(session: SbSessionBlob): string {
  const body = Buffer.from(JSON.stringify(session), "utf8").toString(
    "base64url",
  );
  return `${body}.${sign(body)}`;
}

export function decodeSessionCookie(
  token: string | undefined | null,
): SbSessionBlob | null {
  if (!token || typeof token !== "string") return null;
  const i = token.lastIndexOf(".");
  if (i < 1) return null;
  const body = token.slice(0, i);
  const sig = token.slice(i + 1);
  if (!safeEqual(sig, sign(body))) return null;
  try {
    const j = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as SbSessionBlob;
    if (!j.access_token || !j.refresh_token || !j.user_id) return null;
    return j;
  } catch {
    return null;
  }
}

export async function getSbSessionFromCookies(): Promise<SbSessionBlob | null> {
  try {
    const jar = await cookies();
    return decodeSessionCookie(jar.get(SB_SESSION_COOKIE)?.value);
  } catch {
    return null;
  }
}

export function sbSessionCookieOptions(value: string) {
  return {
    name: SB_SESSION_COOKIE,
    value,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE_SEC,
  };
}

export function clearSbSessionCookieOptions() {
  return {
    name: SB_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
  };
}
