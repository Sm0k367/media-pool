import { NextResponse } from "next/server";
import {
  encodeSessionCookie,
  getSbSessionFromCookies,
  sbSessionCookieOptions,
} from "@/lib/supabase/auth-cookie";
import {
  getDeviceIdFromCookies,
  mintDeviceToken,
  deviceCookieOptions,
} from "@/lib/supabase/device";
import {
  ensureProfileForDevice,
  ensureProfileForUser,
  pullHabitat,
  pushHabitat,
  upsertMediaItems,
} from "@/lib/supabase/db";
import { createAnonClient, getServiceSupabase } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/env";
import { normalizeHabitat } from "@/lib/seed";
import type { HabitatState, MediaItem } from "@/lib/types";

async function resolveAccess(): Promise<{
  mode: "service" | "anon";
  accessToken: string | null;
  userId: string | null;
  refreshToken: string | null;
  expires_at?: number;
  deviceId: string | null;
} | null> {
  const deviceId = await getDeviceIdFromCookies();

  if (getServiceSupabase() && deviceId) {
    return {
      mode: "service",
      accessToken: null,
      userId: null,
      refreshToken: null,
      deviceId,
    };
  }

  const blob = await getSbSessionFromCookies();
  if (!blob) return deviceId
    ? {
        mode: "service",
        accessToken: null,
        userId: null,
        refreshToken: null,
        deviceId,
      }
    : null;

  const sb = createAnonClient();
  if (!sb) return null;

  const { data, error } = await sb.auth.setSession({
    access_token: blob.access_token,
    refresh_token: blob.refresh_token,
  });
  if (error || !data.session) return null;

  return {
    mode: "anon",
    accessToken: data.session.access_token,
    userId: data.session.user.id,
    refreshToken: data.session.refresh_token,
    expires_at: data.session.expires_at,
    deviceId,
  };
}

function attachAuth(
  res: NextResponse,
  auth: NonNullable<Awaited<ReturnType<typeof resolveAccess>>>,
) {
  if (auth.mode === "anon" && auth.accessToken && auth.refreshToken && auth.userId) {
    const opts = sbSessionCookieOptions(
      encodeSessionCookie({
        access_token: auth.accessToken,
        refresh_token: auth.refreshToken,
        user_id: auth.userId,
        expires_at: auth.expires_at,
      }),
    );
    res.cookies.set(opts.name, opts.value, {
      httpOnly: opts.httpOnly,
      secure: opts.secure,
      sameSite: opts.sameSite,
      path: opts.path,
      maxAge: opts.maxAge,
    });
  }
  if (auth.deviceId) {
    const dev = deviceCookieOptions(mintDeviceToken(auth.deviceId));
    res.cookies.set(dev.name, dev.value, {
      httpOnly: dev.httpOnly,
      secure: dev.secure,
      sameSite: dev.sameSite,
      path: dev.path,
      maxAge: dev.maxAge,
    });
  }
}

export async function POST(req: Request) {
  if (!supabaseConfigured()) {
    return NextResponse.json(
      { ok: false, cloud: false, error: "Supabase not configured" },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      deviceId?: string;
      state?: HabitatState;
      mediaOnly?: MediaItem[];
    };

    let auth = await resolveAccess();
    // Allow body deviceId when service role present
    if ((!auth || !auth.deviceId) && body.deviceId && getServiceSupabase()) {
      auth = {
        mode: "service",
        accessToken: null,
        userId: null,
        refreshToken: null,
        deviceId: body.deviceId.trim(),
      };
    }

    if (!auth) {
      return NextResponse.json(
        {
          ok: false,
          error: "No cloud session — call /api/studio/session first",
          setup: "/api/studio/setup",
        },
        { status: 401 },
      );
    }

    let profile =
      auth.mode === "service" && auth.deviceId
        ? await ensureProfileForDevice(
            auth.deviceId,
            body.state?.displayName,
          )
        : auth.userId && auth.accessToken
          ? await ensureProfileForUser(auth.accessToken, auth.userId, {
              deviceId: auth.deviceId || undefined,
              displayName: body.state?.displayName,
            })
          : null;

    // Fallback: device via service if anon path missing profile tables
    if (!profile && auth.deviceId && getServiceSupabase()) {
      profile = await ensureProfileForDevice(
        auth.deviceId,
        body.state?.displayName,
      );
    }

    if (!profile) {
      return NextResponse.json(
        {
          ok: false,
          schemaReady: false,
          error: "Tables missing — run SQL migration in Supabase",
          setup: "/api/studio/setup",
        },
        { status: 503 },
      );
    }

    const token = auth.accessToken;

    if (body.mediaOnly?.length) {
      const ok = await upsertMediaItems(
        profile.id,
        body.mediaOnly,
        token,
      );
      const res = NextResponse.json({
        ok,
        cloud: true,
        mode: auth.mode,
        profileId: profile.id,
        pushed: body.mediaOnly.length,
      });
      attachAuth(res, auth);
      return res;
    }

    if (!body.state) {
      return NextResponse.json(
        { ok: false, error: "state required" },
        { status: 400 },
      );
    }

    const state = normalizeHabitat(body.state);
    const ok = await pushHabitat(profile.id, state, token);
    const res = NextResponse.json({
      ok,
      cloud: true,
      mode: auth.mode,
      profileId: profile.id,
      mediaCount: state.media.length,
    });
    attachAuth(res, auth);
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "sync failed" },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  if (!supabaseConfigured()) {
    return NextResponse.json({ ok: true, cloud: false, habitat: null });
  }

  try {
    const url = new URL(req.url);
    const qDevice = url.searchParams.get("deviceId")?.trim();
    let auth = await resolveAccess();
    if ((!auth || !auth.deviceId) && qDevice && getServiceSupabase()) {
      auth = {
        mode: "service",
        accessToken: null,
        userId: null,
        refreshToken: null,
        deviceId: qDevice,
      };
    }

    if (!auth) {
      return NextResponse.json(
        { ok: false, error: "No cloud session" },
        { status: 401 },
      );
    }

    const profile =
      auth.mode === "service" && auth.deviceId
        ? await ensureProfileForDevice(auth.deviceId)
        : auth.userId && auth.accessToken
          ? await ensureProfileForUser(auth.accessToken, auth.userId, {
              deviceId: auth.deviceId || undefined,
            })
          : auth.deviceId && getServiceSupabase()
            ? await ensureProfileForDevice(auth.deviceId)
            : null;

    if (!profile) {
      return NextResponse.json({
        ok: true,
        cloud: true,
        schemaReady: false,
        habitat: null,
      });
    }

    const remote = await pullHabitat(profile.id, auth.accessToken);
    const habitat = remote
      ? normalizeHabitat({
          ...(remote.state || {}),
          media: remote.media,
          displayName: remote.state?.displayName || profile.display_name,
          onboarded: remote.state?.onboarded ?? profile.onboarded,
        })
      : null;

    const res = NextResponse.json({
      ok: true,
      cloud: true,
      schemaReady: true,
      mode: auth.mode,
      profileId: profile.id,
      habitat,
    });
    attachAuth(res, auth);
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "pull failed" },
      { status: 500 },
    );
  }
}
