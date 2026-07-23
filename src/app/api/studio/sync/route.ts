import { NextResponse } from "next/server";
import {
  encodeSessionCookie,
  getSbSessionFromCookies,
  sbSessionCookieOptions,
} from "@/lib/supabase/auth-cookie";
import {
  ensureProfileForUser,
  pullHabitat,
  pushHabitat,
  upsertMediaItems,
} from "@/lib/supabase/db";
import { createAnonClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/env";
import { normalizeHabitat } from "@/lib/seed";
import type { HabitatState, MediaItem } from "@/lib/types";

async function resolveAccess(): Promise<{
  accessToken: string;
  userId: string;
  refreshToken: string;
  expires_at?: number;
} | null> {
  const blob = await getSbSessionFromCookies();
  if (!blob) return null;

  const sb = createAnonClient();
  if (!sb) return null;

  const { data, error } = await sb.auth.setSession({
    access_token: blob.access_token,
    refresh_token: blob.refresh_token,
  });
  if (error || !data.session) return null;

  return {
    accessToken: data.session.access_token,
    userId: data.session.user.id,
    refreshToken: data.session.refresh_token,
    expires_at: data.session.expires_at,
  };
}

function attachSession(
  res: NextResponse,
  s: {
    accessToken: string;
    userId: string;
    refreshToken: string;
    expires_at?: number;
  },
) {
  const opts = sbSessionCookieOptions(
    encodeSessionCookie({
      access_token: s.accessToken,
      refresh_token: s.refreshToken,
      user_id: s.userId,
      expires_at: s.expires_at,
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

/** Push habitat + media to Supabase */
export async function POST(req: Request) {
  if (!supabaseConfigured()) {
    return NextResponse.json(
      { ok: false, cloud: false, error: "Supabase not configured" },
      { status: 503 },
    );
  }

  try {
    const auth = await resolveAccess();
    if (!auth) {
      return NextResponse.json(
        {
          ok: false,
          error: "No cloud session — open studio once to sign in anonymously",
        },
        { status: 401 },
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      state?: HabitatState;
      mediaOnly?: MediaItem[];
    };

    const profile = await ensureProfileForUser(auth.accessToken, auth.userId, {
      displayName: body.state?.displayName,
    });
    if (!profile) {
      return NextResponse.json(
        {
          ok: false,
          schemaReady: false,
          error: "Tables missing — run SQL migration in Supabase",
        },
        { status: 503 },
      );
    }

    if (body.mediaOnly?.length) {
      const ok = await upsertMediaItems(
        auth.accessToken,
        profile.id,
        body.mediaOnly,
      );
      const res = NextResponse.json({
        ok,
        cloud: true,
        profileId: profile.id,
        pushed: body.mediaOnly.length,
      });
      attachSession(res, auth);
      return res;
    }

    if (!body.state) {
      return NextResponse.json(
        { ok: false, error: "state required" },
        { status: 400 },
      );
    }

    const state = normalizeHabitat(body.state);
    const ok = await pushHabitat(auth.accessToken, profile.id, state);
    const res = NextResponse.json({
      ok,
      cloud: true,
      profileId: profile.id,
      mediaCount: state.media.length,
    });
    attachSession(res, auth);
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "sync failed" },
      { status: 500 },
    );
  }
}

/** Pull habitat + media */
export async function GET() {
  if (!supabaseConfigured()) {
    return NextResponse.json({ ok: true, cloud: false, habitat: null });
  }

  try {
    const auth = await resolveAccess();
    if (!auth) {
      return NextResponse.json(
        { ok: false, error: "No cloud session" },
        { status: 401 },
      );
    }

    const profile = await ensureProfileForUser(auth.accessToken, auth.userId);
    if (!profile) {
      return NextResponse.json({
        ok: true,
        cloud: true,
        schemaReady: false,
        habitat: null,
      });
    }

    const remote = await pullHabitat(auth.accessToken, profile.id);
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
      profileId: profile.id,
      habitat,
    });
    attachSession(res, auth);
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "pull failed" },
      { status: 500 },
    );
  }
}
