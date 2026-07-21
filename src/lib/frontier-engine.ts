/**
 * Epic OS Frontier Media Engine
 * Future-proof generation orchestrator — model-agnostic, Maker Mode first,
 * multi-pipeline (single · ensemble · cascade · director).
 *
 * When Pixio adds new models, scoring picks them up automatically via
 * capability tags — no hard recode of every model id required.
 */

import type { MediaKind, QualityTier } from "./types";
import type { PixioModel } from "./pixio";
import { isMakerModeModel } from "./pixio";

export const ENGINE = {
  id: "epic-frontier",
  version: "3.0.0",
  codename: "Apex",
  principles: [
    "Maker Mode default",
    "Capability-scored model routing",
    "Director-grade prompt compile",
    "Multi-pipeline (single/ensemble/cascade/director)",
    "Provider-swappable adapters",
  ],
} as const;

export type PipelineId =
  | "single"
  | "ensemble"
  | "cascade"
  | "director";

export type Capability =
  | "txt2img"
  | "img2img"
  | "txt2vid"
  | "img2vid"
  | "vid2vid"
  | "txt2aud"
  | "music"
  | "tts"
  | "edit"
  | "upscale";

export function detectCapabilities(m: PixioModel): Capability[] {
  const b = `${m.id} ${m.name || ""} ${m.type || ""}`.toLowerCase();
  const caps: Capability[] = [];
  if (/text-to-image|txt2img/.test(b)) caps.push("txt2img");
  if (/image-to-image|img2img|edit/.test(b)) caps.push("img2img", "edit");
  if (/text-to-video|txt2vid/.test(b)) caps.push("txt2vid");
  if (/image-to-video|img2vid/.test(b)) caps.push("img2vid");
  if (/video-to-video|vid2vid/.test(b)) caps.push("vid2vid");
  if (/text-to-audio|txt2aud|song|music/.test(b)) caps.push("txt2aud", "music");
  if (/tts|speech|voice/.test(b)) caps.push("tts");
  if (/upscale|crystal/.test(b)) caps.push("upscale");
  // type field fallbacks
  if (m.type === "text-to-image" && !caps.includes("txt2img")) caps.push("txt2img");
  if (m.type === "text-to-video" && !caps.includes("txt2vid")) caps.push("txt2vid");
  if (m.type === "image-to-video" && !caps.includes("img2vid")) caps.push("img2vid");
  if (m.type === "text-to-audio" && !caps.includes("txt2aud")) caps.push("txt2aud");
  return [...new Set(caps)];
}

export function neededCapability(
  modality: "image" | "video" | "audio",
  stage?: "hero" | "animate" | "score",
): Capability {
  if (modality === "audio") return "txt2aud";
  if (modality === "video") {
    if (stage === "animate") return "img2vid";
    return "txt2vid";
  }
  return "txt2img";
}

/** Frontier scoring — Maker Mode mandatory preference + quality ladder */
export function scoreModel(
  m: PixioModel,
  need: Capability,
  quality: QualityTier,
): number {
  const caps = detectCapabilities(m);
  if (!caps.includes(need)) return -1;

  const b = `${m.id} ${m.name || ""} ${m.company || ""}`.toLowerCase();
  let s = 0;

  if (isMakerModeModel(m)) s += 1000;
  else s -= 500; // non-maker heavily penalized

  // Family ladders (auto-updates as new versions appear in catalog)
  const imageLadders: [RegExp, number][] = [
    [/flux-2\.max|flux 2 max/, 80],
    [/flux-2\.pro|flux 2 pro/, 70],
    [/seedream-5|seedream 5/, 68],
    [/gemini-3-pro|gemini 3 pro/, 65],
    [/flux-2\.flex|flux 2 flex/, 60],
    [/seedream-4-5|seedream 4\.5/, 55],
    [/recraft\.v4\.pro|recraft v4 pro/, 54],
  ];
  // Video: prefer models that support ≥15s (Kling 3 / Seedance 2 / free-number duration)
  const videoLadders: [RegExp, number][] = [
    [/kling-30-pro-maker|kling 3\.0 pro maker/, 90],
    [/seedance-2-maker(?!.*fast)|seedance 2 maker/, 88],
    [/kling-o3-4k|o3 4k maker/, 86],
    [/kling-30-standard-maker/, 84],
    [/seedance-2-fast-maker/, 78],
    [/kling-26-pro-maker/, 76],
    [/wan2-7\.(txt2vid|img2vid)|wan 2\.7/, 74], // free number → request 15
    [/gen45-maker|gen-4\.5 maker/, 72],
    [/happyhorse/, 70],
    [/kling-30-motion|wan-26-flash|gen4-maker|gen4turbo/, 60],
    // Short-only stacks (8–10s max) — keep available but deprioritized
    [/inference\.veo(?!.*fast)/, 35],
    [/seedance\.pro(?!turbo)/, 32],
    [/veo\.fast|seedance\.proturbo/, 28],
  ];

  const ladders =
    need === "txt2vid" || need === "img2vid" ? videoLadders : imageLadders;
  for (const [re, pts] of ladders) {
    if (re.test(b)) {
      s += pts;
      break;
    }
  }

  // Hard boost: models known for 15s+ options
  if (
    (need === "txt2vid" || need === "img2vid") &&
    /kling-30|kling-26|kling-o3|seedance-2|wan2-7|gen45-maker|happyhorse/.test(b)
  ) {
    s += 40;
  }
  if (
    (need === "txt2vid" || need === "img2vid") &&
    /inference\.veo|seedance\.pro(?!.*2)/.test(b)
  ) {
    s -= 30;
  }

  if (quality === "max") {
    if (/max|pro|4k|1080|ultra/.test(b) && !/fast|turbo|lite|flash|dev/.test(b))
      s += 25;
  } else if (quality === "standard") {
    if (/fast|turbo|lite|flash|lightning|dev/.test(b)) s += 15;
  } else {
    if (/pro|max/.test(b) && !/turbo|fast/.test(b)) s += 12;
  }

  // Prefer text→X for blank-slate generation
  if (need === "txt2img" && /txt2img|text-to-image/.test(b)) s += 15;
  if (need === "txt2vid" && /txt2vid|text-to-video/.test(b)) s += 15;
  if (need === "img2vid" && /img2vid|image-to-video/.test(b)) s += 15;

  // Slight preference for lower credits among equal quality (efficiency)
  if (typeof m.credits === "number" && m.credits > 0 && m.credits < 20) s += 2;

  return s;
}

export function rankModels(
  models: PixioModel[],
  need: Capability,
  quality: QualityTier,
  makerOnly = true,
): PixioModel[] {
  const base = makerOnly ? models.filter(isMakerModeModel) : models;
  const pool = base.length ? base : models;
  return pool
    .map((m) => ({ m, s: scoreModel(m, need, quality) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m);
}

export function pickFrontierModel(
  models: PixioModel[],
  modality: "image" | "video" | "audio",
  quality: QualityTier,
): PixioModel | null {
  const need = neededCapability(modality);
  return rankModels(models, need, quality, true)[0] || null;
}

/** Top-N distinct families for ensemble (avoid 3 identical flux variants) */
export function pickEnsemble(
  models: PixioModel[],
  modality: "image" | "video" | "audio",
  quality: QualityTier,
  n: number,
): PixioModel[] {
  const ranked = rankModels(models, neededCapability(modality), quality, true);
  const out: PixioModel[] = [];
  const families = new Set<string>();

  for (const m of ranked) {
    const fam = familyOf(m.id);
    if (families.has(fam) && out.length > 0) continue;
    families.add(fam);
    out.push(m);
    if (out.length >= n) break;
  }
  // fill if needed
  for (const m of ranked) {
    if (out.length >= n) break;
    if (!out.find((x) => x.id === m.id)) out.push(m);
  }
  return out;
}

function familyOf(id: string): string {
  const s = id.toLowerCase();
  if (s.includes("flux")) return "flux";
  if (s.includes("seedream")) return "seedream";
  if (s.includes("gemini")) return "gemini";
  if (s.includes("recraft")) return "recraft";
  if (s.includes("veo")) return "veo";
  if (s.includes("seedance")) return "seedance";
  if (s.includes("kling")) return "kling";
  if (s.includes("wan")) return "wan";
  if (s.includes("gen4") || s.includes("gen45") || s.includes("happyhorse"))
    return "runway";
  return id.split("/").slice(0, 3).join("/");
}

/** Director-grade prompt compiler — production, not chatbot fluff */
export function compileFrontierPrompt(input: {
  prompt: string;
  kind: MediaKind | string;
  style: string;
  subject: string;
  quality: QualityTier;
  modality: "image" | "video" | "audio" | "package";
  pipeline: PipelineId;
  beat?: string;
}): { positive: string; negative: string; technical: Record<string, string> } {
  const subject = input.subject.trim();
  const style =
    input.style && input.style !== "No style lock" ? input.style : "";

  const craft =
    input.quality === "max"
      ? "absolute production finish, exhibition / Super Bowl campaign grade, coherent materials, master lighting design"
      : input.quality === "high"
        ? "campaign-ready craft, intentional light, clean edges, professional color science"
        : "clear subject, solid commercial draft";

  const modalityDirective =
    input.modality === "video"
      ? "cinematic motion language, readable action beats, temporal coherence, no random morphing, stable identity across frames"
      : input.modality === "audio"
        ? "broadcast-ready sonic design, clear frequency balance, professional mix intent"
        : "single iconic still, composition hierarchy, gallery or billboard read";

  const kindBoost = kindBoostLine(input.kind);
  const beat = input.beat ? `Sequence beat: ${input.beat}.` : "";

  const positive = [
    input.prompt.trim(),
    subject ? `IDENTITY LOCK (exact continuity): ${subject}` : "",
    style ? `Visual/sonic system: ${style}` : "",
    kindBoost,
    modalityDirective,
    craft,
    beat,
    input.pipeline === "director"
      ? "Part of a director package — match franchise-level consistency"
      : "",
    input.pipeline === "ensemble"
      ? "Distinct interpretation while honoring the brief"
      : "",
  ]
    .filter(Boolean)
    .join(". ");

  const negative = [
    "lowres",
    "blurry",
    "watermark",
    "logo spam",
    "deformed hands",
    "extra fingers",
    "bad anatomy",
    "text gibberish",
    "jpeg artifacts",
    "amateur",
    "oversharpen halos",
    "plastic skin",
    "uncanny face morph",
    "flicker",
    "identity drift",
    "random scene cut",
    "stock photo watermark",
  ].join(", ");

  return {
    positive,
    negative,
    technical: {
      engine: `${ENGINE.id}@${ENGINE.version}`,
      pipeline: input.pipeline,
      quality: input.quality,
      modality: input.modality,
      kind: String(input.kind),
    },
  };
}

function kindBoostLine(kind: string): string {
  const map: Record<string, string> = {
    thumbnail:
      "YouTube thumbnail mastery: giant subject, extreme contrast, CTR at 120px, face/product dominates",
    ad_visual:
      "performance ad still: scroll-stop, negative space for headline, commercial light",
    product_shot:
      "hero product photography, immaculate materials, catalog+campaign hybrid",
    cinematic_still:
      "IMAX film still, anamorphic characteristics, colorist grade",
    character_sheet:
      "production character design sheet, silhouette-first, consistent design language",
    video_mp4:
      "hero video moment, clear narrative motion, end-frame worth pausing on",
    music: "full musical identity, genre-clear arrangement intent",
    voice_tts: "broadcast VO clarity, natural prosody",
    sfx: "designed sound, cinematic impact, clean transient",
    environment: "world-building establishing frame, atmospheric depth",
    poster: "iconic campaign poster hierarchy",
  };
  return map[kind] || "intentional professional generative craft";
}

export function resolvePipeline(
  requested: PipelineId | undefined,
  modality: "image" | "video" | "audio" | "package",
  kind: string,
): PipelineId {
  if (requested) return requested;
  // Smart defaults
  if (kind === "video_mp4" || modality === "video") return "cascade"; // image plate → video
  if (kind === "video_script" || kind === "audio_script") return "director";
  if (modality === "image") return "ensemble";
  return "single";
}

export function ensembleCount(
  quality: QualityTier,
  pipeline: PipelineId,
  requested?: number,
): number {
  if (requested && requested > 0) return Math.min(requested, 8);
  if (pipeline !== "ensemble") return 1;
  if (quality === "max") return 5;
  if (quality === "high") return 3;
  return 2;
}

export const PIPELINE_META: Record<
  PipelineId,
  { label: string; blurb: string }
> = {
  single: {
    label: "Single",
    blurb: "Best Maker model · one hero output",
  },
  ensemble: {
    label: "Ensemble",
    blurb: "Multiple frontier families · pick the winner",
  },
  cascade: {
    label: "Cascade",
    blurb: "Key art → motion (image then video)",
  },
  director: {
    label: "Director",
    blurb: "Full package: plates, motion notes, deliverables",
  },
};
