/**
 * Live Supabase setup probe — no secrets returned.
 * GET /api/studio/setup
 */

import { NextResponse } from "next/server";
import {
  supabaseAnonKey,
  supabaseConfigured,
  supabaseServiceKey,
  supabaseUrl,
} from "@/lib/supabase/env";
import { createAnonClient } from "@/lib/supabase/server";

export async function GET() {
  const url = supabaseUrl();
  const anon = supabaseAnonKey();
  const hasService = !!supabaseServiceKey();

  const checks: Record<
    string,
    { ok: boolean; detail: string; action?: string }
  > = {
    envUrl: {
      ok: !!url,
      detail: url ? `Project host set` : "Missing SUPABASE_URL",
      action: url
        ? undefined
        : "Add NEXT_PUBLIC_SUPABASE_URL to env",
    },
    envAnon: {
      ok: !!anon,
      detail: anon ? "Publishable/anon key set" : "Missing anon key",
      action: anon
        ? undefined
        : "Add NEXT_PUBLIC_SUPABASE_ANON_KEY (sb_publishable_…)",
    },
    envService: {
      ok: hasService,
      detail: hasService
        ? "Service role present (admin stats / device sync)"
        : "Optional — add SUPABASE_SERVICE_ROLE_KEY for admin DB stats",
    },
    authHealth: { ok: false, detail: "Not checked" },
    anonymousAuth: { ok: false, detail: "Not checked" },
    tableProfiles: { ok: false, detail: "Not checked" },
    tableHabitats: { ok: false, detail: "Not checked" },
    tableMedia: { ok: false, detail: "Not checked" },
  };

  if (!url || !anon) {
    return NextResponse.json({
      ok: false,
      ready: false,
      projectRef: null,
      checks,
      nextSteps: [
        "Set Supabase URL + publishable key in .env.local and Vercel",
      ],
    });
  }

  const projectRef =
    url.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i)?.[1] || null;

  // Auth health
  try {
    const h = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anon },
      cache: "no-store",
    });
    checks.authHealth = {
      ok: h.ok,
      detail: h.ok ? "Auth API healthy" : `Auth health HTTP ${h.status}`,
    };
  } catch (e) {
    checks.authHealth = {
      ok: false,
      detail: e instanceof Error ? e.message : "Auth unreachable",
    };
  }

  // Anonymous provider
  try {
    const r = await fetch(`${url}/auth/v1/signup`, {
      method: "POST",
      headers: {
        apikey: anon,
        Authorization: `Bearer ${anon}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ data: {} }),
      cache: "no-store",
    });
    const j = (await r.json().catch(() => ({}))) as {
      error_code?: string;
      msg?: string;
      access_token?: string;
      user?: { id?: string };
    };
    if (r.ok && (j.access_token || j.user?.id)) {
      checks.anonymousAuth = {
        ok: true,
        detail: "Anonymous sign-in works",
      };
    } else if (j.error_code === "anonymous_provider_disabled") {
      checks.anonymousAuth = {
        ok: false,
        detail: "Anonymous provider is disabled",
        action:
          "Dashboard → Authentication → Providers → Anonymous → Enable",
      };
    } else {
      checks.anonymousAuth = {
        ok: false,
        detail: j.msg || `Signup HTTP ${r.status}`,
        action:
          "Enable Anonymous auth or add SUPABASE_SERVICE_ROLE_KEY for device sync",
      };
    }
  } catch (e) {
    checks.anonymousAuth = {
      ok: false,
      detail: e instanceof Error ? e.message : "Anon probe failed",
    };
  }

  // Tables via REST (anon narrowed above)
  const apiKey = anon as string;
  const baseUrl = url as string;

  async function tableOk(name: string) {
    try {
      const r = await fetch(
        `${baseUrl}/rest/v1/${name}?select=id&limit=1`,
        {
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${apiKey}`,
            Accept: "application/json",
          },
          cache: "no-store",
        },
      );
      const text = await r.text();
      if (r.status === 404 && text.includes("PGRST205")) {
        return {
          ok: false,
          detail: `Table public.${name} missing`,
          action: "Run supabase/migrations/20260723_media_pool.sql in SQL Editor",
        };
      }
      // 200 empty, 401/403 with JWT issues still mean table exists in schema
      if (r.ok || r.status === 200 || r.status === 206) {
        return { ok: true, detail: `public.${name} exists` };
      }
      // RLS / JWT: empty array or permission — table exists
      if (
        r.status === 401 ||
        r.status === 403 ||
        text.includes("JWT") ||
        text.includes("permission") ||
        text.includes("42501")
      ) {
        return {
          ok: true,
          detail: `public.${name} exists (RLS/auth gates access)`,
        };
      }
      if (text.includes("PGRST205") || text.includes("schema cache")) {
        return {
          ok: false,
          detail: `Table public.${name} missing`,
          action: "Run SQL migration in Supabase SQL Editor",
        };
      }
      return {
        ok: r.status < 500,
        detail: `public.${name} HTTP ${r.status}`,
      };
    } catch (e) {
      return {
        ok: false,
        detail: e instanceof Error ? e.message : "probe failed",
      };
    }
  }

  checks.tableProfiles = await tableOk("profiles");
  checks.tableHabitats = await tableOk("habitats");
  checks.tableMedia = await tableOk("media_items");

  const schemaReady =
    checks.tableProfiles.ok &&
    checks.tableHabitats.ok &&
    checks.tableMedia.ok;
  const authReady = checks.anonymousAuth.ok || hasService;
  const ready =
    checks.envUrl.ok &&
    checks.envAnon.ok &&
    schemaReady &&
    authReady;

  const nextSteps: string[] = [];
  if (!schemaReady) {
    nextSteps.push(
      "Open SQL Editor and run supabase/migrations/20260723_media_pool.sql",
    );
  }
  if (!checks.anonymousAuth.ok && !hasService) {
    nextSteps.push(
      "Enable Anonymous auth (Auth → Providers) OR set SUPABASE_SERVICE_ROLE_KEY",
    );
  }
  if (!checks.envService.ok) {
    nextSteps.push(
      "Optional: add service role key for owner admin DB stats",
    );
  }
  if (ready) nextSteps.push("Cloud library ready — open /media and Sync in Settings");

  // Smoke: try session client create
  let clientOk = false;
  try {
    clientOk = !!createAnonClient();
  } catch {
    clientOk = false;
  }

  return NextResponse.json({
    ok: true,
    ready,
    configured: supabaseConfigured(),
    projectRef,
    sqlEditor: projectRef
      ? `https://supabase.com/dashboard/project/${projectRef}/sql/new`
      : null,
    authProviders: projectRef
      ? `https://supabase.com/dashboard/project/${projectRef}/auth/providers`
      : null,
    clientOk,
    checks,
    nextSteps,
  });
}
