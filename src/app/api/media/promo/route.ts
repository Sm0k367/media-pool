import { NextResponse } from "next/server";
import {
  buildPixioParams,
  getPixioParams,
  listPixioModels,
  pixioConfigured,
  resolveVideoDuration,
  startPixioGeneration,
  waitPixioGeneration,
} from "@/lib/pixio";
import { pickFrontierModel } from "@/lib/frontier-engine";

/**
 * Background CTA promo — 15s Maker Mode video for the loading screen.
 * Server + client cache so refreshes don’t burn credits every time.
 */

type PromoCache = {
  url: string;
  modelId: string;
  generationId?: string;
  at: number;
};

const g = globalThis as unknown as { __epicPromoCache?: PromoCache | null };
const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export async function GET() {
  const c = g.__epicPromoCache;
  if (c?.url && Date.now() - c.at < TTL_MS) {
    return NextResponse.json({ ok: true, url: c.url, cached: true });
  }
  return NextResponse.json({ ok: false, cached: false });
}

export async function POST() {
  try {
    if (!pixioConfigured()) {
      return NextResponse.json({ ok: false, reason: "no_pixio" });
    }

    const cached = g.__epicPromoCache;
    if (cached?.url && Date.now() - cached.at < TTL_MS) {
      return NextResponse.json({
        ok: true,
        url: cached.url,
        modelId: cached.modelId,
        cached: true,
      });
    }

    const { models, error } = await listPixioModels();
    if (error || !models.length) {
      return NextResponse.json({ ok: false, reason: error || "no_models" });
    }

    const model = pickFrontierModel(models, "video", "max");
    if (!model) {
      return NextResponse.json({ ok: false, reason: "no_video_model" });
    }

    const prompt = [
      "Cinematic Epic Tech AI brand trailer, 15 seconds energy",
      "Dark smoke and ember fire light, neon accents, multimedia artist workspace",
      "Glowing screens showing AI art, music waveforms, film frames stitching together",
      "Bold title energy EPIC OS MEDIA STUDIO, creative chaos, premium commercial grade",
      "Camera push through sparks and purple haze into a sleek control deck",
      "No tiny unreadable text, no watermark, high impact, locked identity, epic finish",
    ].join(". ");

    const { params: paramsDoc } = await getPixioParams(model.id);
    const dur = resolveVideoDuration(paramsDoc, 15);
    const extras: Record<string, unknown> = {
      aspect_ratio: "16:9",
      resolution: "1080p",
      input_mode: "text",
    };
    if (dur.duration !== undefined) extras.duration = dur.duration;
    if (dur.duration_seconds !== undefined)
      extras.duration_seconds = dur.duration_seconds;

    const params = buildPixioParams(prompt, paramsDoc, extras);
    if (dur.duration !== undefined) params.duration = dur.duration;
    if (dur.duration_seconds !== undefined)
      params.duration_seconds = dur.duration_seconds;

    const started = await startPixioGeneration(model.id, params);
    if (!started.generationId) {
      return NextResponse.json({
        ok: false,
        reason: started.error || "start_failed",
      });
    }

    // Short wait — client can poll; never hang the intro
    const done = await waitPixioGeneration(started.generationId, {
      timeoutMs: 20_000,
      intervalMs: 4_000,
    });

    if (done.status === "succeeded" && done.outputUrl) {
      g.__epicPromoCache = {
        url: done.outputUrl,
        modelId: model.id,
        generationId: started.generationId,
        at: Date.now(),
      };
      return NextResponse.json({
        ok: true,
        url: done.outputUrl,
        generationId: started.generationId,
        modelId: model.id,
        duration: dur.maxAvailable,
      });
    }

    return NextResponse.json({
      ok: true,
      pending: true,
      generationId: started.generationId,
      modelId: model.id,
    });
  } catch (e) {
    return NextResponse.json({
      ok: false,
      reason: e instanceof Error ? e.message : "error",
    });
  }
}
