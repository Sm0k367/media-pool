/**
 * Database operations — RLS via user access token, optional service role for admin.
 */

import type { HabitatState, MediaItem } from "@/lib/types";
import { createUserClient, getServiceSupabase } from "./server";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ProfileRow = {
  id: string;
  device_id: string | null;
  display_name: string;
  auth_user_id: string | null;
  onboarded: boolean;
  created_at: string;
  updated_at: string;
};

function clientFor(accessToken?: string | null): SupabaseClient | null {
  if (accessToken) return createUserClient(accessToken);
  return getServiceSupabase();
}

export async function ensureProfileForUser(
  accessToken: string,
  userId: string,
  opts?: { deviceId?: string; displayName?: string },
): Promise<ProfileRow | null> {
  const sb = createUserClient(accessToken);
  if (!sb) return null;

  const { data: existing } = await sb
    .from("profiles")
    .select("*")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (existing) {
    const patch: Record<string, unknown> = {};
    if (opts?.displayName) {
      patch.display_name = opts.displayName;
      patch.onboarded = true;
    }
    if (opts?.deviceId && !existing.device_id) patch.device_id = opts.deviceId;
    if (Object.keys(patch).length) {
      const { data: updated } = await sb
        .from("profiles")
        .update(patch)
        .eq("id", existing.id)
        .select("*")
        .single();
      return (updated as ProfileRow) || (existing as ProfileRow);
    }
    return existing as ProfileRow;
  }

  const { data: created, error } = await sb
    .from("profiles")
    .insert({
      auth_user_id: userId,
      device_id: opts?.deviceId || null,
      display_name: opts?.displayName?.trim() || "Creator",
      onboarded: !!opts?.displayName,
    })
    .select("*")
    .single();

  if (error) {
    console.error("[db] ensureProfileForUser", error.message);
    return null;
  }
  return created as ProfileRow;
}

export async function pullHabitat(
  accessToken: string,
  profileId: string,
): Promise<{
  state: Partial<HabitatState> | null;
  media: MediaItem[];
} | null> {
  const sb = clientFor(accessToken);
  if (!sb) return null;

  const [{ data: habitat }, { data: mediaRows }] = await Promise.all([
    sb
      .from("habitats")
      .select("state,version")
      .eq("profile_id", profileId)
      .maybeSingle(),
    sb
      .from("media_items")
      .select("payload")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const media = (mediaRows || [])
    .map((r) => r.payload as MediaItem)
    .filter(Boolean);

  return {
    state: (habitat?.state as Partial<HabitatState>) || null,
    media,
  };
}

export async function pushHabitat(
  accessToken: string,
  profileId: string,
  state: HabitatState,
): Promise<boolean> {
  const sb = clientFor(accessToken);
  if (!sb) return false;

  const { media: _m, ...rest } = state;
  const slim = { ...rest, media: [] as MediaItem[] };

  const { error: hErr } = await sb.from("habitats").upsert(
    {
      profile_id: profileId,
      version: state.version || 6,
      state: slim,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "profile_id" },
  );
  if (hErr) {
    console.error("[db] pushHabitat", hErr.message);
    return false;
  }

  const items = state.media || [];
  if (items.length === 0) return true;

  const rows = items.slice(0, 500).map((m) => ({
    id: m.id,
    profile_id: profileId,
    generation_id: m.generationId || null,
    kind: m.kind,
    modality: m.modality,
    title: m.title || "",
    prompt: m.prompt || "",
    payload: m,
    updated_at: new Date().toISOString(),
  }));

  const { error: mErr } = await sb.from("media_items").upsert(rows, {
    onConflict: "id",
  });
  if (mErr) {
    console.error("[db] push media", mErr.message);
    return false;
  }
  return true;
}

export async function upsertMediaItems(
  accessToken: string,
  profileId: string,
  items: MediaItem[],
): Promise<boolean> {
  const sb = clientFor(accessToken);
  if (!sb || !items.length) return !!sb;

  const rows = items.map((m) => ({
    id: m.id,
    profile_id: profileId,
    generation_id: m.generationId || null,
    kind: m.kind,
    modality: m.modality,
    title: m.title || "",
    prompt: m.prompt || "",
    payload: m,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await sb.from("media_items").upsert(rows, {
    onConflict: "id",
  });
  if (error) {
    console.error("[db] upsertMedia", error.message);
    return false;
  }
  return true;
}

export async function adminAudit(input: {
  action: string;
  ok: boolean;
  ip?: string | null;
  userAgent?: string | null;
  detail?: Record<string, unknown>;
}): Promise<void> {
  const sb = getServiceSupabase();
  if (!sb) return;
  try {
    await sb.from("admin_audit").insert({
      action: input.action,
      ok: input.ok,
      ip: input.ip || null,
      user_agent: input.userAgent || null,
      detail: input.detail || null,
    });
  } catch {
    /* non-fatal */
  }
}

export async function adminDbStats(): Promise<
  Record<string, number | string | boolean>
> {
  const sb = getServiceSupabase();
  if (!sb) {
    return {
      configured: true,
      serviceRole: false,
      note: "Using publishable key + RLS (add service_role for admin stats)",
      profiles: 0,
      media: 0,
      audits: 0,
    };
  }
  const [p, m, a] = await Promise.all([
    sb.from("profiles").select("id", { count: "exact", head: true }),
    sb.from("media_items").select("id", { count: "exact", head: true }),
    sb.from("admin_audit").select("id", { count: "exact", head: true }),
  ]);
  return {
    configured: true,
    serviceRole: true,
    profiles: p.count ?? 0,
    media: m.count ?? 0,
    audits: a.count ?? 0,
  };
}
