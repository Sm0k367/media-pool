import type { MediaItem, MediaKind, MediaModality, QualityTier } from "./types";
import { uid } from "./id";

export const MEDIA_KINDS: {
  id: MediaKind;
  label: string;
  blurb: string;
  modality: MediaModality;
  multiFrame?: boolean;
  textHeavy?: boolean;
  group: string;
}[] = [
  { id: "anything", label: "Anything", blurb: "You pick the idea — we pick the best way", modality: "image", group: "Core" },
  { id: "image", label: "Picture", blurb: "A regular picture you can save and share", modality: "image", group: "Core" },
  { id: "photo", label: "Photo look", blurb: "Looks like a real camera photo", modality: "image", group: "Core" },
  { id: "cinematic_still", label: "Movie frame", blurb: "Looks like a still from a big film", modality: "image", group: "Core" },
  { id: "concept_art", label: "Art concept", blurb: "Beautiful art for ideas and worlds", modality: "image", group: "Core" },
  { id: "thumbnail", label: "Thumbnail", blurb: "Big bold click-me picture for YouTube", modality: "image", group: "Social" },
  { id: "ad_visual", label: "Ad picture", blurb: "Scroll-stopping ad that sells the vibe", modality: "image", group: "Social" },
  { id: "social_graphic", label: "Social post", blurb: "Ready for Instagram, TikTok, or X", modality: "image", group: "Social" },
  { id: "album_cover", label: "Album cover", blurb: "Square art for a song or mixtape", modality: "image", group: "Social" },
  { id: "poster", label: "Poster", blurb: "Big campaign poster energy", modality: "image", group: "Brand" },
  { id: "logo_mark", label: "Logo", blurb: "Simple strong mark for a brand", modality: "image", group: "Brand" },
  { id: "product_shot", label: "Product", blurb: "Hero shot of a thing you sell", modality: "image", group: "Brand" },
  { id: "ui_mock", label: "App screen", blurb: "Fake phone/app UI that looks real", modality: "image", group: "Brand" },
  { id: "character_sheet", label: "Character", blurb: "Design of a person / hero / mascot", modality: "image", group: "Character" },
  { id: "character_turnaround", label: "Turnaround", blurb: "Front, side, and back of a character", modality: "image", multiFrame: true, group: "Character" },
  { id: "creature", label: "Creature", blurb: "Monster, animal, or fantasy being", modality: "image", group: "Character" },
  { id: "fashion", label: "Fashion", blurb: "Clothes and model lookbook vibes", modality: "image", group: "World" },
  { id: "food", label: "Food", blurb: "Yummy hero food shot", modality: "image", group: "World" },
  { id: "architecture", label: "Building", blurb: "Houses, towers, cities", modality: "image", group: "World" },
  { id: "environment", label: "Place / world", blurb: "Forests, planets, rooms, landscapes", modality: "image", group: "World" },
  { id: "vehicle", label: "Vehicle", blurb: "Cars, ships, bikes, mechs", modality: "image", group: "World" },
  // VIDEO / AUDIO — full files via Pixio
  { id: "video_mp4", label: "Movie (MP4)", blurb: "A real playable video — 15 seconds and up when the model allows", modality: "video", group: "Motion" },
  { id: "video_frames", label: "Video frames", blurb: "Key frames for a shot plan", modality: "image", multiFrame: true, textHeavy: true, group: "Motion" },
  { id: "storyboard", label: "Storyboard", blurb: "Comic-style shot sequence for a film", modality: "image", multiFrame: true, textHeavy: true, group: "Motion" },
  { id: "video_script", label: "Video plan", blurb: "Script notes + key art package", modality: "package", textHeavy: true, group: "Motion" },
  { id: "audio_mp3", label: "Sound (MP3)", blurb: "A real playable sound file", modality: "audio", group: "Audio" },
  { id: "music", label: "Music", blurb: "Song, beat, or background music", modality: "audio", group: "Audio" },
  { id: "voice_tts", label: "Voice talk", blurb: "Someone speaking your words (HD voice)", modality: "audio", group: "Audio" },
  { id: "sfx", label: "Sound effect", blurb: "Whooshes, booms, foley sounds", modality: "audio", group: "Audio" },
  { id: "audio_script", label: "Audio plan", blurb: "Voice-over plan and notes", modality: "package", textHeavy: true, group: "Audio" },
];

export const STYLES = [
  "Cinematic film still",
  "Photo-real editorial",
  "Hyper-real commercial",
  "3D Octane render",
  "Unreal Engine 5",
  "Anime key visual",
  "Dark luxury brand",
  "Raw UGC phone",
  "Fashion campaign",
  "Cyberpunk neon",
  "No style lock",
] as const;

/** Friendly style labels for all ages */
export const STYLE_HELP: Record<string, string> = {
  "Cinematic film still": "Movie camera look — dramatic light",
  "Photo-real editorial": "Magazine photo, clean and real",
  "Hyper-real commercial": "Super polished ad look",
  "3D Octane render": "3D computer graphics shine",
  "Unreal Engine 5": "Video-game world realism",
  "Anime key visual": "Anime / cartoon art style",
  "Dark luxury brand": "Dark, fancy, expensive feel",
  "Raw UGC phone": "Shot on a phone, natural vibe",
  "Fashion campaign": "Fashion magazine energy",
  "Cyberpunk neon": "Neon lights, night city",
  "No style lock": "Whatever fits your idea best",
};

export const ASPECTS = [
  { id: "1:1", label: "Square", hint: "1:1 · great for posts", w: 1024, h: 1024 },
  { id: "16:9", label: "Wide TV", hint: "16:9 · YouTube / desktop", w: 1440, h: 810 },
  { id: "9:16", label: "Tall phone", hint: "9:16 · Stories / Shorts / TikTok", w: 810, h: 1440 },
  { id: "4:5", label: "Portrait", hint: "4:5 · Instagram feed", w: 1080, h: 1350 },
  { id: "3:2", label: "Photo", hint: "3:2 · classic camera", w: 1350, h: 900 },
  { id: "21:9", label: "Ultra wide", hint: "21:9 · cinema banner", w: 1680, h: 720 },
] as const;

export const QUALITY_TIERS: { id: QualityTier; label: string; blurb: string }[] = [
  { id: "standard", label: "Fast", blurb: "Quicker, still good" },
  { id: "high", label: "Nice", blurb: "Balanced quality" },
  { id: "max", label: "Best", blurb: "Slowest · prettiest" },
];

/** One-tap idea starters for the big prompt box */
export const IDEA_STARTERS: { label: string; prompt: string; kind?: MediaKind }[] = [
  {
    label: "Blue jeep ad",
    prompt:
      "Electric blue Jeep with Epic Tech logos, night city rain, neon reflections, hero product shot",
    kind: "product_shot",
  },
  {
    label: "Movie trailer",
    prompt:
      "Epic camera push through orange sparks and purple smoke into a futuristic media studio control deck, title energy EPIC OS",
    kind: "video_mp4",
  },
  {
    label: "YouTube thumb",
    prompt:
      "Shocked creator pointing at glowing AI screen, giant bold text space, high contrast, clickable thumbnail",
    kind: "thumbnail",
  },
  {
    label: "Cute mascot",
    prompt:
      "Friendly fox mascot wearing headphones, soft 3D toy look, warm studio light, big smile",
    kind: "character_sheet",
  },
  {
    label: "Trap beat vibe",
    prompt:
      "Dark trap beat, heavy 808s, neon cyber atmosphere, short loopable instrumental for a brand reel",
    kind: "music",
  },
  {
    label: "Hype voice",
    prompt:
      "Excited trailer voice saying: Welcome to Epic OS Media Studio. Type anything. We make the proof.",
    kind: "voice_tts",
  },
  {
    label: "Food hero",
    prompt:
      "Glossy smash burger mid-air with cheese stretch, dramatic food photography, dark background",
    kind: "food",
  },
  {
    label: "Logo mark",
    prompt:
      "Minimal fire and smoke monogram logo for Epic Tech AI, clean vector feel, dark background",
    kind: "logo_mark",
  },
];

function kindDirective(kind: MediaKind): string {
  const map: Partial<Record<MediaKind, string>> = {
    thumbnail: "YouTube thumbnail mastery, giant subject, high CTR, readable small",
    ad_visual: "scroll-stopping commercial still, conversion composition",
    photo: "award photography, natural texture, truthful light",
    cinematic_still: "IMAX film frame, anamorphic, colorist grade",
    video_mp4: "cinematic motion subject, clear action readable in video",
    audio_mp3: "clear sonic identity, professional mix ready concept",
    music: "musical theme, genre-clear production energy",
    voice_tts: "clean spoken word delivery, broadcast clarity",
    product_shot: "hero product photography, immaculate materials",
    character_sheet: "character design sheet, distinctive silhouette",
  };
  return map[kind] || "professional generative craft, intentional composition";
}

export function buildFullPrompt(input: {
  prompt: string;
  kind: MediaKind;
  style: string;
  subject: string;
  quality: QualityTier;
  variant?: number;
}): string {
  const q =
    input.quality === "max"
      ? "maximum fidelity, production finish"
      : input.quality === "high"
        ? "high quality, campaign ready"
        : "clear solid render";
  return [
    input.prompt.trim(),
    input.subject.trim() ? `IDENTITY LOCK: ${input.subject.trim()}` : "",
    kindDirective(input.kind),
    input.style !== "No style lock" ? `Style: ${input.style}` : "",
    q,
    input.variant ? `variant ${input.variant}` : "",
    "no watermark",
  ]
    .filter(Boolean)
    .join(". ");
}

/** Local image fallback when Pixio not configured */
export function fallbackImageUrl(
  fullPrompt: string,
  aspect: string,
  seed?: number,
): string {
  const a = ASPECTS.find((x) => x.id === aspect) ?? ASPECTS[0];
  const s = seed ?? Math.floor(Math.random() * 1e9);
  const encoded = encodeURIComponent(fullPrompt.slice(0, 1500));
  return `https://image.pollinations.ai/prompt/${encoded}?width=${a.w}&height=${a.h}&seed=${s}&model=flux&nologo=true&enhance=true`;
}

function framePrompts(
  base: string,
  subject: string,
  kind: MediaKind,
  count: number,
): { label: string; prompt: string }[] {
  const sub = subject || "subject";
  if (kind === "character_turnaround") {
    return ["Front", "3/4", "Side", "Back"].map((label) => ({
      label,
      prompt: `${base}. ${label} view of ${sub}, design locked.`,
    }));
  }
  const beats = [
    "Establish",
    "Approach",
    "Peak",
    "Detail",
    "Emotion",
    "Resolve",
  ];
  return beats.slice(0, count).map((label, i) => ({
    label: `${i + 1} ${label}`,
    prompt: `${base}. ${label} beat of ${sub}, continuity locked.`,
  }));
}

export function generateTextPackage(input: {
  prompt: string;
  kind: MediaKind;
  subject: string;
  style: string;
  displayName?: string;
}): string {
  const who = input.displayName || "Creator";
  const topic = input.prompt.trim();
  const sub = input.subject.trim() || "subject";
  if (input.kind === "audio_script" || input.kind.startsWith("audio")) {
    return [
      `AUDIO PACKAGE · ${who}`,
      `IDEA: ${topic}`,
      `SUBJECT: ${sub}`,
      `STYLE: ${input.style}`,
      ``,
      `Cold open 0–8s · body acts · CTA`,
      `Music bed notes · alt hooks · deliverables MP3/WAV`,
    ].join("\n");
  }
  return [
    `VIDEO PACKAGE · ${who}`,
    `LOG: ${topic}`,
    `HERO: ${sub}`,
    `LOOK: ${input.style}`,
    ``,
    `Hook 0–3s · 30s script · shot list`,
    `AI video handoff · 9:16 + 16:9 cuts`,
  ].join("\n");
}

export function createLocalMediaItem(input: {
  prompt: string;
  kind: MediaKind;
  style: string;
  aspect: string;
  subject: string;
  displayName?: string;
  quality?: QualityTier;
  variant?: number;
  batchId?: string;
  modelLabel?: string;
}): MediaItem {
  const meta = MEDIA_KINDS.find((k) => k.id === input.kind);
  const quality = input.quality ?? "high";
  const fullPrompt = buildFullPrompt({
    prompt: input.prompt,
    kind: input.kind,
    style: input.style,
    subject: input.subject,
    quality,
    variant: input.variant,
  });
  const modality = meta?.modality ?? "image";
  const now = new Date().toISOString();
  const seed = Math.floor(Math.random() * 1e9) + (input.variant ?? 0) * 17;

  const item: MediaItem = {
    id: uid("media"),
    kind: input.kind,
    modality,
    title: input.prompt.trim().slice(0, 72) || meta?.label || "Media",
    prompt: input.prompt.trim(),
    fullPrompt,
    aspect: input.aspect,
    style: input.style,
    subject: input.subject.trim(),
    model: input.modelLabel || "local-sota-flux",
    provider: "fallback",
    quality,
    status: "local",
    createdAt: now,
    batchId: input.batchId,
    notes: "Local SOTA path · no cloud key required",
    stored: true,
  };

  // Multi-frame boards + local video/audio → keyframe storyboards (fully local)
  if (meta?.multiFrame || modality === "video") {
    const n =
      input.kind === "character_turnaround"
        ? 4
        : modality === "video"
          ? 6
          : 6;
    const specs = framePrompts(
      fullPrompt,
      input.subject || input.prompt,
      input.kind === "video_mp4" ? "storyboard" : input.kind,
      n,
    );
    item.frames = specs.map((f, i) => ({
      label: f.label,
      prompt: f.prompt,
      imageUrl: fallbackImageUrl(f.prompt, input.aspect, seed + i * 13),
    }));
    item.imageUrl = item.frames[0]?.imageUrl;
    item.mediaUrl = item.imageUrl;
    item.mimeType = "image/png";
    item.modality = modality === "video" ? "package" : modality;
    item.textBody = [
      generateTextPackage(input),
      modality === "video"
        ? "\n— LOCAL SOTA —\nKeyframe storyboard generated fully local. Add PIXIO_API_KEY for real MP4 Maker Mode."
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    item.notes =
      modality === "video"
        ? "Local SOTA storyboard package · Pixio optional for real MP4"
        : "Local multi-frame board";
    return item;
  }

  if (modality === "audio") {
    // Local audio package: cover art + production plan (real MP3 needs Pixio)
    item.imageUrl = fallbackImageUrl(
      `${fullPrompt}. album cover visual, sonic identity art`,
      "1:1",
      seed,
    );
    item.mediaUrl = item.imageUrl;
    item.mimeType = "image/png";
    item.modality = "package";
    item.textBody = [
      generateTextPackage(input),
      "\n— LOCAL SOTA —\nAudio production package + cover. Add PIXIO_API_KEY for real MP3 / music / HD voice.",
    ].join("\n");
    item.notes = "Local SOTA audio package · Pixio optional for real MP3";
    return item;
  }

  if (modality === "image" || modality === "package") {
    item.imageUrl = fallbackImageUrl(fullPrompt, input.aspect, seed);
    item.mediaUrl = item.imageUrl;
    item.mimeType = "image/png";
  }

  if (meta?.textHeavy || modality === "package") {
    item.textBody = generateTextPackage(input);
  }

  return item;
}

export function createLocalSwarm(
  input: {
    prompt: string;
    kind: MediaKind;
    style: string;
    aspect: string;
    subject: string;
    displayName?: string;
    quality?: QualityTier;
  },
  count: number,
): MediaItem[] {
  const meta = MEDIA_KINDS.find((k) => k.id === input.kind);
  const batchId = uid("batch");
  if (meta?.multiFrame) {
    return [createLocalMediaItem({ ...input, batchId, variant: 1 })];
  }
  if (meta?.modality === "video" || meta?.modality === "audio") {
    // Full local SOTA package (storyboard / audio plan) — never hard-fail
    return [createLocalMediaItem({ ...input, batchId, variant: 1 })];
  }
  const n = Math.min(Math.max(count, 1), 8);
  return Array.from({ length: n }, (_, i) =>
    createLocalMediaItem({ ...input, batchId, variant: i + 1 }),
  );
}
