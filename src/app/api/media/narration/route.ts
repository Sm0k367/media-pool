import { NextResponse } from "next/server";
import {
  getPixioParams,
  listPixioModels,
  pixioConfigured,
  startPixioGeneration,
  waitPixioGeneration,
} from "@/lib/pixio";
import {
  NARRATION_EMOTION,
  NARRATION_MODEL_FALLBACKS,
  NARRATION_MODEL_PRIMARY,
  NARRATION_SCRIPT,
  NARRATION_SPEED,
  NARRATION_VERSION,
  NARRATION_VOICE,
} from "@/lib/narration-script";

/**
 * HD cinematic narration for the 30s Apex intro.
 * MiniMax Speech 2.8 HD — human quality. Never browser TTS.
 * Server-memory cache so refreshes don't re-burn credits.
 */

type CacheEntry = {
  url: string;
  modelId: string;
  generationId?: string;
  at: number;
  version: string;
};

const g = globalThis as unknown as {
  __epicNarrationCache?: CacheEntry | null;
  __epicNarrationPending?: Promise<CacheEntry | null> | null;
};

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function readCache(): CacheEntry | null {
  const c = g.__epicNarrationCache;
  if (!c) return null;
  if (c.version !== NARRATION_VERSION) return null;
  if (Date.now() - c.at > TTL_MS) return null;
  if (!c.url?.startsWith("http")) return null;
  return c;
}

function writeCache(entry: CacheEntry) {
  g.__epicNarrationCache = entry;
}

function buildParamsForModel(
  modelId: string,
  paramsDoc: unknown,
  script: string,
): Record<string, unknown> {
  const id = modelId.toLowerCase();
  // MiniMax Speech 2.8 HD / Turbo
  if (id.includes("speech-2.8")) {
    return {
      prompt: script,
      voice_id: NARRATION_VOICE,
      emotion: NARRATION_EMOTION,
      speed: NARRATION_SPEED,
      vol: 1,
      pitch: 0,
    };
  }
  // Seed Speech — prefer feminine voice ids when available
  if (id.includes("seed-speech")) {
    return {
      text: script,
      voice: "vivian_en_zh",
      speed: NARRATION_SPEED,
      emotion: "happy",
    };
  }
  // Gemini Flash TTS — Kore is a natural female voice
  if (id.includes("gemini") && id.includes("tts")) {
    return {
      text: script,
      voice_name: "Kore",
    };
  }
  // Kling TTS — female overseas voice
  if (id.includes("kling") && id.includes("tts")) {
    return {
      text: script,
      voice_id: "oversea_female1",
    };
  }
  // Generic fallbacks
  const base: Record<string, unknown> = {
    prompt: script,
    text: script,
    voice_id: NARRATION_VOICE,
    emotion: NARRATION_EMOTION,
    speed: NARRATION_SPEED,
  };

  // Filter to schema keys when available
  if (paramsDoc && typeof paramsDoc === "object") {
    const p = paramsDoc as { params?: { name: string }[] };
    if (Array.isArray(p.params) && p.params.length) {
      const allowed = new Set(p.params.map((x) => x.name));
      const filtered: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(base)) {
        if (allowed.has(k)) filtered[k] = v;
      }
      if (!Object.keys(filtered).length) {
        if (allowed.has("prompt")) filtered.prompt = script;
        else if (allowed.has("text")) filtered.text = script;
      }
      return filtered;
    }
  }
  return base;
}

async function generateOnce(modelId: string): Promise<CacheEntry | null> {
  const { params: paramsDoc } = await getPixioParams(modelId);
  const params = buildParamsForModel(modelId, paramsDoc, NARRATION_SCRIPT);
  const started = await startPixioGeneration(modelId, params);
  if (!started.generationId) return null;

  const done = await waitPixioGeneration(started.generationId, {
    timeoutMs: 90_000,
    intervalMs: 3_000,
  });

  if (done.status === "succeeded" && done.outputUrl) {
    return {
      url: done.outputUrl,
      modelId,
      generationId: started.generationId,
      at: Date.now(),
      version: NARRATION_VERSION,
    };
  }

  // Still pending — return generation id for client poll
  if (done.status === "processing" || done.status === "timeout") {
    return {
      url: "",
      modelId,
      generationId: started.generationId,
      at: Date.now(),
      version: NARRATION_VERSION,
    };
  }
  return null;
}

async function generateNarration(): Promise<
  | { ok: true; entry: CacheEntry }
  | { ok: false; reason: string }
> {
  const cached = readCache();
  if (cached?.url) return { ok: true, entry: cached };

  if (g.__epicNarrationPending) {
    const entry = await g.__epicNarrationPending;
    if (entry?.url) return { ok: true, entry };
    if (entry?.generationId)
      return { ok: true, entry };
  }

  if (!pixioConfigured()) {
    return { ok: false, reason: "no_pixio" };
  }

  const { models } = await listPixioModels();
  const catalog = new Set(models.map((m) => m.id));
  const chain = [
    NARRATION_MODEL_PRIMARY,
    ...NARRATION_MODEL_FALLBACKS,
  ].filter((id) => catalog.has(id) || models.length === 0);

  // If catalog empty (transient), still try primary
  const tryIds = chain.length
    ? chain
    : [NARRATION_MODEL_PRIMARY, ...NARRATION_MODEL_FALLBACKS];

  g.__epicNarrationPending = (async () => {
    for (const modelId of tryIds) {
      try {
        const entry = await generateOnce(modelId);
        if (entry?.url) {
          writeCache(entry);
          return entry;
        }
        if (entry?.generationId) {
          // Keep pending gen so client can poll; don't cache empty URL permanently
          return entry;
        }
      } catch {
        /* try next model */
      }
    }
    return null;
  })();

  try {
    const entry = await g.__epicNarrationPending;
    if (!entry) return { ok: false, reason: "generate_failed" };
    return { ok: true, entry };
  } finally {
    g.__epicNarrationPending = null;
  }
}

export async function GET() {
  const cached = readCache();
  if (cached?.url) {
    return NextResponse.json({
      ok: true,
      url: cached.url,
      modelId: cached.modelId,
      cached: true,
      version: NARRATION_VERSION,
    });
  }
  return NextResponse.json({
    ok: false,
    cached: false,
    version: NARRATION_VERSION,
  });
}

export async function POST() {
  try {
    const result = await generateNarration();
    if (!result.ok) {
      return NextResponse.json({ ok: false, reason: result.reason });
    }
    const { entry } = result;
    if (entry.url) {
      return NextResponse.json({
        ok: true,
        url: entry.url,
        modelId: entry.modelId,
        generationId: entry.generationId,
        version: NARRATION_VERSION,
        scriptPreview: NARRATION_SCRIPT.slice(0, 80) + "…",
      });
    }
    // Pending generation — client polls status
    return NextResponse.json({
      ok: true,
      pending: true,
      generationId: entry.generationId,
      modelId: entry.modelId,
      version: NARRATION_VERSION,
    });
  } catch (e) {
    return NextResponse.json({
      ok: false,
      reason: e instanceof Error ? e.message : "error",
    });
  }
}
