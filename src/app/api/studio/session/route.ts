import { NextResponse } from "next/server";
import {
  encodeSessionCookie,
  getSbSessionFromCookies,
  sbSessionCookieOptions,
  type SbSessionBlob,
} from "@/lib/supabase/auth-cookie";
import {
  deviceCookieOptions,
  mintDeviceToken,
} from "@/lib/supabase/device";
import {
  ensureProfileForDevice,
  ensureProfileForUser,
  pullHabitat,
} from "@/lib/supabase/db";
import { createAnonClient, getServiceSupabase } from "@/lib/supabase/server";
import { supabaseConfigured, supabaseServiceKey } from "@/lib/supabase/env";
import { normalizeHabitat } from "@/lib/seed";
import type { HabitatState, MediaItem } from "@/lib/types";

function mergeMedia(local: MediaItem[], remote: MediaItem[]): MediaItem[] {
  const byKey = new Map<string, MediaItem>();
  for (const m of remote) byKey.set(m.generationId || m.id, m);
  for (const m of local) {
    const key = m.generationId || m.id;
    const prev = byKey.get(key);
    if (!prev) byKey.set(key, m);
    else {
      const pt = new Date(prev.createdAt || 0).getTime();
      const lt = new Date(m.createdAt || 0).getTime();
      byKey.set(key, lt >= pt ? { ...prev, ...m } : { ...m, ...prev });
    }
  }
  return [...byKey.values()].sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function applyDeviceCookie(res: NextResponse, deviceId: string) {
  const dev = deviceCookieOptions(mintDeviceToken(deviceId));
  res.cookies.set(dev.name, dev.value, {
    httpOnly: dev.httpOnly,
    secure: dev.secure,
    sameSite: dev.sameSite,
    path: dev.path,
    maxAge: dev.maxAge,
  });
}

function applySessionCookies(
  res: NextResponse,
  session: SbSessionBlob,
  deviceId: string,
) {
  const sb = sbSessionCookieOptions(encodeSessionCookie(session));
  res.cookies.set(sb.name, sb.value, {
    httpOnly: sb.httpOnly,
    secure: sb.secure,
    sameSite: sb.sameSite,
    path: sb.path,
    maxAge: sb.maxAge,
  });
  applyDeviceCookie(res, deviceId);
}

/** Establish cloud session: prefer service-role device path, else anonymous auth */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      deviceId?: string;
      displayName?: string;
      localState?: Partial<HabitatState>;
    };

    const deviceId =
      (body.deviceId || "").trim() ||
      crypto.randomUUID().replace(/-/g, "");

    if (!supabaseConfigured()) {
      const res = NextResponse.json({
        ok: true,
        cloud: false,
        mode: "local",
        deviceId,
        message: "Local only — Supabase env not set",
      });
      applyDeviceCookie(res, deviceId);
      return res;
    }

    // ── Path B: service role + device_id (works without Anonymous auth) ──
    if (getServiceSupabase()) {
      const profile = await ensureProfileForDevice(
        deviceId,
        body.displayName,
      );
      if (!profile) {
        const res = NextResponse.json({
          ok: true,
          cloud: true,
          mode: "service",
          schemaReady: false,
          deviceId,
          message:
            "Service role OK — run SQL migration to create tables",
        });
        applyDeviceCookie(res, deviceId);
        return res;
      }

      const remote = await pullHabitat(profile.id, null);
      const localMedia = Array.isArray(body.localState?.media)
        ? body.localState!.media!
        : [];
      const mergedMedia = mergeMedia(localMedia, remote?.media || []);

      let habitat: HabitatState | null = null;
      if (remote?.state || body.localState) {
        habitat = normalizeHabitat({
          ...(body.localState || {}),
          ...(remote?.state || {}),
          media: mergedMedia,
          displayName:
            body.displayName ||
            remote?.state?.displayName ||
            body.localState?.displayName ||
            profile.display_name,
          onboarded:
            body.localState?.onboarded ||
            remote?.state?.onboarded ||
            profile.onboarded,
        });
      }

      const res = NextResponse.json({
        ok: true,
        cloud: true,
        mode: "service",
        schemaReady: true,
        deviceId,
        profileId: profile.id,
        displayName: profile.display_name,
        habitat,
        mediaCount: mergedMedia.length,
      });
      applyDeviceCookie(res, deviceId);
      return res;
    }

    // ── Path A: anonymous Supabase Auth + RLS ──
    const sb = createAnonClient();
    if (!sb) {
      return NextResponse.json(
        { ok: false, error: "Supabase client failed" },
        { status: 500 },
      );
    }

    let session = await getSbSessionFromCookies();
    let accessToken = session?.access_token;
    let userId = session?.user_id;
    let refreshToken = session?.refresh_token;

    if (accessToken && refreshToken) {
      const { data, error } = await sb.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error || !data.session) {
        session = null;
        accessToken = undefined;
        userId = undefined;
        refreshToken = undefined;
      } else {
        accessToken = data.session.access_token;
        refreshToken = data.session.refresh_token;
        userId = data.session.user.id;
        session = {
          access_token: accessToken,
          refresh_token: refreshToken,
          user_id: userId,
          expires_at: data.session.expires_at,
        };
      }
    }

    if (!session) {
      const { data, error } = await sb.auth.signInAnonymously();
      if (error || !data.session) {
        return NextResponse.json(
          {
            ok: false,
            cloud: false,
            mode: "anon",
            error:
              error?.message ||
              "Anonymous sign-in failed. Enable Anonymous in Auth → Providers, or set SUPABASE_SERVICE_ROLE_KEY.",
            setup: "/api/studio/setup",
          },
          { status: 503 },
        );
      }
      session = {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        user_id: data.session.user.id,
        expires_at: data.session.expires_at,
      };
      accessToken = session.access_token;
      userId = session.user_id;
    }

    if (!accessToken || !userId) {
      return NextResponse.json(
        { ok: false, error: "No auth session" },
        { status: 500 },
      );
    }

    const profile = await ensureProfileForUser(accessToken, userId, {
      deviceId,
      displayName: body.displayName,
    });

    if (!profile) {
      const res = NextResponse.json({
        ok: true,
        cloud: true,
        mode: "anon",
        schemaReady: false,
        deviceId,
        userId,
        message:
          "Auth OK — run SQL migration in Supabase SQL Editor to create tables",
        setup: "/api/studio/setup",
      });
      applySessionCookies(res, session, deviceId);
      return res;
    }

    const remote = await pullHabitat(profile.id, accessToken);
    const localMedia = Array.isArray(body.localState?.media)
      ? body.localState!.media!
      : [];
    const mergedMedia = mergeMedia(localMedia, remote?.media || []);

    let habitat: HabitatState | null = null;
    if (remote?.state || body.localState) {
      habitat = normalizeHabitat({
        ...(body.localState || {}),
        ...(remote?.state || {}),
        media: mergedMedia,
        displayName:
          body.displayName ||
          remote?.state?.displayName ||
          body.localState?.displayName ||
          profile.display_name,
        onboarded:
          body.localState?.onboarded ||
          remote?.state?.onboarded ||
          profile.onboarded,
      });
    }

    const res = NextResponse.json({
      ok: true,
      cloud: true,
      mode: "anon",
      schemaReady: true,
      deviceId,
      userId,
      profileId: profile.id,
      displayName: profile.display_name,
      habitat,
      mediaCount: mergedMedia.length,
    });
    applySessionCookies(res, session, deviceId);
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "session failed" },
      { status: 500 },
    );
  }
}

export async function GET() {
  const session = await getSbSessionFromCookies();
  return NextResponse.json({
    ok: true,
    cloud: supabaseConfigured(),
    hasServiceRole: !!supabaseServiceKey(),
    signedIn: !!session,
    userId: session?.user_id
      ? `${session.user_id.slice(0, 8)}…`
      : null,
    setup: "/api/studio/setup",
  });
}
