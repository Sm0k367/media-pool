/**
 * Pixio generative media client
 * API: https://beta.pixio.myapps.ai
 * Auth: Authorization: Bearer <key>
 *
 * Keys resolve in order (request-scoped, never logged):
 * 1) X-Pixio-Api-Key / Authorization from the browser (BYOK)
 * 2) Server env PIXIO_API_KEY
 */

export const PIXIO_BASE_DEFAULT = "https://beta.pixio.myapps.ai";

export type PixioModel = {
  id: string;
  name?: string;
  type?: string;
  category?: string;
  company?: string;
  description?: string;
  credits?: number;
  raw?: Record<string, unknown>;
};

export type PixioGenResult = {
  generationId: string;
  status: string;
  outputUrl?: string;
  type?: string;
  modelId?: string;
  error?: string;
  raw?: Record<string, unknown>;
  params?: Record<string, unknown>;
  createdAt?: string;
};

export function isMakerModeModel(m: PixioModel): boolean {
  const company = (m.company || "").toLowerCase();
  const id = (m.id || "").toLowerCase();
  const name = (m.name || "").toLowerCase();
  if (company.includes("maker mode")) return true;
  if (company.includes("runway maker")) return true;
  if (id.includes("/inference.")) return true;
  if (id.includes("-maker")) return true;
  if (name.includes("maker")) return true;
  return false;
}

function sanitizeKey(raw: string): string | null {
  const k = raw.trim();
  if (!k) return null;
  if (
    k.includes("your_key") ||
    k.includes("change-me") ||
    k === "pxio_live_your_key_here" ||
    k.length < 8
  ) {
    return null;
  }
  return k;
}

function envKey(): string | null {
  return sanitizeKey(process.env.PIXIO_API_KEY || "");
}

/** Prefer user BYOK header, then server env. Never log the value. */
export async function resolvePixioKey(): Promise<string | null> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const fromHeader =
      h.get("x-pixio-api-key") ||
      h.get("X-Pixio-Api-Key") ||
      "";
    const auth = h.get("authorization") || h.get("Authorization") || "";
    const bearer = auth.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    const userKey = sanitizeKey(fromHeader || bearer);
    if (userKey) return userKey;
  } catch {
    /* not in request context */
  }
  return envKey();
}

export async function resolvePixioBase(): Promise<string> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const fromUser = (h.get("x-pixio-base-url") || "").trim();
    if (
      fromUser.startsWith("https://") &&
      !fromUser.includes(" ") &&
      fromUser.length < 200
    ) {
      return fromUser.replace(/\/$/, "");
    }
  } catch {
    /* ignore */
  }
  return (
    process.env.PIXIO_BASE_URL?.trim() || PIXIO_BASE_DEFAULT
  ).replace(/\/$/, "");
}

/** True if env OR request will have a key (request-aware for API routes) */
export async function pixioConfiguredAsync(): Promise<boolean> {
  return !!(await resolvePixioKey());
}

/** Sync check for env-only (UI boot / admin snapshot) */
export function pixioConfigured(): boolean {
  return !!envKey();
}

/** @deprecated use PIXIO_BASE_DEFAULT / resolvePixioBase */
export const PIXIO_BASE = PIXIO_BASE_DEFAULT;

async function api(
  method: string,
  path: string,
  body?: Record<string, unknown>,
): Promise<{ status: number; payload: unknown }> {
  const k = await resolvePixioKey();
  if (!k) {
    return {
      status: 401,
      payload: {
        error:
          "No Pixio API key. Add yours in Settings, or set PIXIO_API_KEY on the host.",
      },
    };
  }
  const base = await resolvePixioBase();
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${k}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let payload: unknown = {};
  try {
    payload = await res.json();
  } catch {
    payload = {};
  }
  return { status: res.status, payload };
}

function httpError(status: number, payload: unknown): string | null {
  if (status >= 200 && status < 300) return null;
  const p = payload as Record<string, unknown>;
  const detail =
    (typeof p?.error === "string" && p.error) ||
    (typeof p?.message === "string" && p.message) ||
    "";
  if (status === 401)
    return "Pixio rejected the API key — check Settings → Your API key (or host env)";
  if (status === 402)
    return `Pixio: insufficient credits${detail ? ` — ${detail}` : ""}`;
  if (status === 429)
    return "Pixio concurrency limit — wait for the current generation to finish";
  return `Pixio API error ${status}${detail ? `: ${detail}` : ""}`;
}

/** Normalize Pixio status strings */
export function normalizeStatus(raw: string): string {
  const s = (raw || "").toLowerCase().trim();
  if (["succeeded", "success", "completed", "complete", "done"].includes(s))
    return "succeeded";
  if (["failed", "error", "cancelled", "canceled"].includes(s)) return "failed";
  if (
    ["pending", "processing", "running", "queued", "started", "in_progress"].includes(
      s,
    )
  )
    return "processing";
  return s || "processing";
}

/** Deep-extract first media URL from a generation payload */
export function extractOutputUrl(body: Record<string, unknown>): string {
  const direct =
    body.outputUrl ||
    body.output_url ||
    body.resultUrl ||
    body.result_url ||
    body.url;
  if (typeof direct === "string" && direct.startsWith("http")) return direct;

  if (Array.isArray(body.outputs)) {
    for (const o of body.outputs) {
      if (typeof o === "string" && o.startsWith("http")) return o;
      if (o && typeof o === "object") {
        const rec = o as Record<string, unknown>;
        const u = rec.url || rec.outputUrl || rec.output_url || rec.uri;
        if (typeof u === "string" && u.startsWith("http")) return u;
      }
    }
  }

  if (Array.isArray(body.assetVariants)) {
    for (const o of body.assetVariants) {
      if (typeof o === "string" && o.startsWith("http")) return o;
      if (o && typeof o === "object") {
        const rec = o as Record<string, unknown>;
        const u = rec.url || rec.outputUrl;
        if (typeof u === "string" && u.startsWith("http")) return u;
      }
    }
  }

  // nested data.result
  const data = body.data;
  if (data && typeof data === "object") {
    const nested = extractOutputUrl(data as Record<string, unknown>);
    if (nested) return nested;
  }

  return "";
}

export async function listPixioModels(): Promise<{
  models: PixioModel[];
  error?: string;
}> {
  const { status, payload } = await api("GET", "/api/v1/models");
  const err = httpError(status, payload);
  if (err) return { models: [], error: err };

  let list: unknown[] = [];
  if (Array.isArray(payload)) list = payload;
  else if (payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    list = (p.models as unknown[]) || (p.data as unknown[]) || [];
  }

  const models: PixioModel[] = list
    .filter((m): m is Record<string, unknown> => !!m && typeof m === "object")
    .map((m) => ({
      id: String(m.id || m.modelId || ""),
      name: m.name ? String(m.name) : undefined,
      type: m.type ? String(m.type) : m.category ? String(m.category) : undefined,
      category: m.category ? String(m.category) : undefined,
      company: m.company ? String(m.company) : undefined,
      description: m.description ? String(m.description) : undefined,
      credits: typeof m.credits === "number" ? m.credits : undefined,
      raw: m,
    }))
    .filter((m) => m.id);

  return { models };
}

export async function getPixioParams(
  modelId: string,
): Promise<{ params: unknown; error?: string }> {
  const q = encodeURIComponent(modelId);
  const { status, payload } = await api("GET", `/api/v1/params?modelId=${q}`);
  const err = httpError(status, payload);
  if (err) return { params: null, error: err };
  return { params: payload };
}

export async function startPixioGeneration(
  modelId: string,
  params: Record<string, unknown>,
): Promise<{ generationId?: string; error?: string; raw?: unknown }> {
  const { status, payload } = await api("POST", "/api/v1/generate", {
    providerId: "pixio",
    modelId,
    params,
  });
  const err = httpError(status, payload);
  if (err) return { error: err, raw: payload };
  const body = (payload || {}) as Record<string, unknown>;
  const generationId = String(body.contentId || body.id || "");
  if (!generationId)
    return { error: "Pixio generate returned no id", raw: payload };
  return { generationId, raw: payload };
}

export async function getPixioGeneration(
  generationId: string,
): Promise<PixioGenResult> {
  const { status, payload } = await api(
    "GET",
    `/api/v1/generations/${encodeURIComponent(generationId)}`,
  );
  const err = httpError(status, payload);
  if (err) return { generationId, status: "error", error: err };
  const body = (payload || {}) as Record<string, unknown>;
  // Sometimes API wraps in { data: {...} }
  const core =
    body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? ({ ...body, ...(body.data as object) } as Record<string, unknown>)
      : body;

  const state = normalizeStatus(String(core.status || body.status || "pending"));
  const outputUrl = extractOutputUrl(core) || extractOutputUrl(body);

  return {
    generationId,
    status: state,
    outputUrl: outputUrl || undefined,
    type: core.type ? String(core.type) : undefined,
    modelId: core.modelId ? String(core.modelId) : undefined,
    error:
      state === "failed"
        ? String(core.error || core.message || body.error || "generation failed")
        : undefined,
    raw: body,
    params:
      core.params && typeof core.params === "object"
        ? (core.params as Record<string, unknown>)
        : undefined,
    createdAt: core.createdAt ? String(core.createdAt) : undefined,
  };
}

export async function listPixioGenerations(
  limit = 30,
): Promise<{ items: PixioGenResult[]; error?: string }> {
  const { status, payload } = await api(
    "GET",
    `/api/v1/generations?limit=${limit}`,
  );
  const err = httpError(status, payload);
  if (err) return { items: [], error: err };

  let list: unknown[] = [];
  if (Array.isArray(payload)) list = payload;
  else if (payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    list = (p.data as unknown[]) || (p.generations as unknown[]) || [];
  }

  const items: PixioGenResult[] = list
    .filter((g): g is Record<string, unknown> => !!g && typeof g === "object")
    .map((g) => {
      const id = String(g.id || g.contentId || "");
      const state = normalizeStatus(String(g.status || ""));
      const outputUrl = extractOutputUrl(g);
      return {
        generationId: id,
        status: state,
        outputUrl: outputUrl || undefined,
        type: g.type ? String(g.type) : undefined,
        modelId: g.modelId ? String(g.modelId) : undefined,
        params:
          g.params && typeof g.params === "object"
            ? (g.params as Record<string, unknown>)
            : undefined,
        createdAt: g.createdAt ? String(g.createdAt) : undefined,
        raw: g,
      };
    })
    .filter((g) => g.generationId);

  return { items };
}

export async function waitPixioGeneration(
  generationId: string,
  opts?: { timeoutMs?: number; intervalMs?: number },
): Promise<PixioGenResult> {
  const timeoutMs = opts?.timeoutMs ?? 600_000;
  const intervalMs = opts?.intervalMs ?? 4_000;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const r = await getPixioGeneration(generationId);
    if (r.status === "succeeded" || r.status === "failed" || r.status === "error") {
      return r;
    }
    await new Promise((res) => setTimeout(res, intervalMs));
  }
  // return last known state so client can keep polling
  const last = await getPixioGeneration(generationId);
  return {
    ...last,
    status: last.status === "succeeded" ? "succeeded" : "timeout",
    error:
      last.status === "succeeded"
        ? undefined
        : `Still ${last.status} after ${timeoutMs / 1000}s — keep polling`,
  };
}

export function listMakerModels(models: PixioModel[]): PixioModel[] {
  return models.filter(isMakerModeModel);
}

export function buildPixioParams(
  prompt: string,
  paramsDoc: unknown,
  extras?: Record<string, unknown>,
): Record<string, unknown> {
  const params: Record<string, unknown> = {
    prompt,
    ...extras,
  };
  if (!params.positive_prompt) params.positive_prompt = prompt;
  if (!params.text) params.text = prompt;

  const allowed = extractAllowedKeys(paramsDoc);
  if (allowed.size > 0) {
    const filtered: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(params)) {
      if (allowed.has(k) || allowed.has(k.toLowerCase())) filtered[k] = v;
    }
    if (
      !("prompt" in filtered) &&
      !("positive_prompt" in filtered) &&
      !("text" in filtered)
    ) {
      if (allowed.has("prompt")) filtered.prompt = prompt;
      else if (allowed.has("positive_prompt")) filtered.positive_prompt = prompt;
      else filtered.prompt = prompt;
    }
    return Object.keys(filtered).length ? filtered : { prompt };
  }
  return params;
}

function extractAllowedKeys(doc: unknown): Set<string> {
  const keys = new Set<string>();
  if (!doc) return keys;
  const walk = (node: unknown, depth = 0) => {
    if (depth > 6 || !node) return;
    if (Array.isArray(node)) {
      for (const n of node) walk(n, depth + 1);
      return;
    }
    if (typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    if (typeof o.name === "string") keys.add(o.name);
    if (typeof o.id === "string" && o.id.length < 64) keys.add(o.id);
    if (typeof o.key === "string") keys.add(o.key);
    if (o.properties && typeof o.properties === "object") {
      for (const k of Object.keys(o.properties as object)) keys.add(k);
    }
    if (Array.isArray(o.params)) walk(o.params, depth + 1);
    if (Array.isArray(o.inputs)) walk(o.inputs, depth + 1);
    if (Array.isArray(o.fields)) walk(o.fields, depth + 1);
    for (const v of Object.values(o)) {
      if (v && typeof v === "object") walk(v, depth + 1);
    }
  };
  walk(doc);
  return keys;
}

/**
 * Force video length to ≥ minSeconds when the model allows it.
 * Returns params to merge: duration / duration_seconds as string|number matching schema.
 */
export function resolveVideoDuration(
  paramsDoc: unknown,
  minSeconds = 15,
): {
  duration?: string | number;
  duration_seconds?: string | number;
  maxAvailable?: number;
  meetsMin: boolean;
  field?: string;
} {
  const fields = extractParamFields(paramsDoc);
  const durField =
    fields.find((f) => f.name === "duration_seconds") ||
    fields.find((f) => f.name === "duration") ||
    fields.find((f) => /duration|seconds|length/i.test(f.name));

  if (!durField) {
    // No schema field — still send common keys at 15s
    return {
      duration: minSeconds,
      duration_seconds: minSeconds,
      maxAvailable: minSeconds,
      meetsMin: true,
      field: "duration",
    };
  }

  const options = (durField.options || [])
    .map((o) => Number(o.value))
    .filter((n) => !Number.isNaN(n) && n > 0)
    .sort((a, b) => a - b);

  let chosen: number;
  let meetsMin: boolean;

  if (options.length) {
    const ge = options.filter((n) => n >= minSeconds);
    if (ge.length) {
      chosen = Math.max(...ge); // longest allowed ≥ 15
      meetsMin = true;
    } else {
      chosen = Math.max(...options); // best the model can do
      meetsMin = chosen >= minSeconds;
    }
  } else {
    // free number field — request minSeconds (or higher if default higher)
    const def = Number(durField.defaultValue);
    chosen = Math.max(minSeconds, !Number.isNaN(def) ? def : minSeconds);
    meetsMin = true;
  }

  // Match schema type: select options are usually strings
  const asString = options.length > 0 || typeof durField.defaultValue === "string";
  const value = asString ? String(chosen) : chosen;

  if (durField.name === "duration_seconds") {
    return {
      duration_seconds: value,
      maxAvailable: chosen,
      meetsMin,
      field: "duration_seconds",
    };
  }
  return {
    duration: value,
    maxAvailable: chosen,
    meetsMin,
    field: durField.name,
  };
}

type ParamField = {
  name: string;
  type?: string;
  defaultValue?: unknown;
  options?: { value: string | number; label?: string }[];
};

function extractParamFields(doc: unknown): ParamField[] {
  if (!doc) return [];
  const out: ParamField[] = [];
  const walk = (node: unknown, depth = 0) => {
    if (depth > 8 || !node) return;
    if (Array.isArray(node)) {
      // array of param defs
      if (
        node.length &&
        typeof node[0] === "object" &&
        node[0] &&
        "name" in (node[0] as object)
      ) {
        for (const item of node) {
          if (item && typeof item === "object" && "name" in item) {
            const o = item as Record<string, unknown>;
            out.push({
              name: String(o.name),
              type: o.type ? String(o.type) : undefined,
              defaultValue: o.defaultValue,
              options: Array.isArray(o.options)
                ? (o.options as { value: string | number; label?: string }[])
                : undefined,
            });
          }
        }
        return;
      }
      for (const n of node) walk(n, depth + 1);
      return;
    }
    if (typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    if (Array.isArray(o.params)) walk(o.params, depth + 1);
    if (Array.isArray(o.inputs)) walk(o.inputs, depth + 1);
    if (Array.isArray(o.fields)) walk(o.fields, depth + 1);
    if (o.properties && typeof o.properties === "object") {
      for (const [k, v] of Object.entries(o.properties as object)) {
        if (v && typeof v === "object") {
          const field = v as Record<string, unknown>;
          out.push({
            name: k,
            type: field.type ? String(field.type) : undefined,
            defaultValue: field.default,
            options: Array.isArray(field.enum)
              ? (field.enum as (string | number)[]).map((value) => ({ value }))
              : undefined,
          });
        }
      }
    }
    for (const v of Object.values(o)) {
      if (v && typeof v === "object") walk(v, depth + 1);
    }
  };
  walk(doc);
  // dedupe by name
  const map = new Map<string, ParamField>();
  for (const f of out) map.set(f.name, f);
  return [...map.values()];
}

/** True if this Maker model can hit ≥ minSeconds (from known families or schema). */
export function modelSupportsMinDuration(
  modelId: string,
  minSeconds = 15,
): boolean {
  const id = modelId.toLowerCase();
  // Known Maker families with 15s select options
  if (/kling-30|kling-26|kling-o3|seedance-2/.test(id)) return true;
  // Free-number duration fields (can request 15+)
  if (/wan2-7|gen45-maker|gen4|happyhorse/.test(id)) return true;
  // Known short-only
  if (/inference\.veo|seedance\.pro/.test(id)) return minSeconds <= 10;
  return minSeconds <= 10; // unknown — don't block
}

export function guessMime(url: string, modality: string): string {
  const u = url.toLowerCase();
  if (u.includes(".mp4") || u.includes("video")) return "video/mp4";
  if (u.includes(".webm")) return "video/webm";
  if (u.includes(".mp3")) return "audio/mpeg";
  if (u.includes(".wav")) return "audio/wav";
  if (u.includes(".png")) return "image/png";
  if (u.includes(".jpg") || u.includes(".jpeg")) return "image/jpeg";
  if (u.includes(".webp")) return "image/webp";
  if (modality === "video") return "video/mp4";
  if (modality === "audio") return "audio/mpeg";
  return "image/png";
}

export function modalityFromPixioType(
  type?: string,
  modelId?: string,
): "image" | "video" | "audio" {
  const b = `${type || ""} ${modelId || ""}`.toLowerCase();
  if (/video|vid|mp4|i2v|t2v/.test(b)) return "video";
  if (/audio|music|tts|speech|song|mp3/.test(b)) return "audio";
  return "image";
}
