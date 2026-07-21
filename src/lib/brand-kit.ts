/**
 * Brand Kit · Remix · Week Pack
 * Identity lock + taste compounding + campaign packages.
 */

import type { BrandKit, MediaItem, MediaKind, QualityTier } from "./types";

export function emptyBrandKit(): BrandKit {
  return {
    brandName: "",
    tagline: "",
    colors: "",
    tone: "",
    character: "",
    logoNotes: "",
    voiceNotes: "",
    avoid: "",
    referenceNotes: "",
    locked: true,
  };
}

export function normalizeBrandKit(raw: unknown): BrandKit {
  const base = emptyBrandKit();
  if (!raw || typeof raw !== "object") return base;
  const k = raw as Partial<BrandKit>;
  return {
    brandName: String(k.brandName || "").slice(0, 80),
    tagline: String(k.tagline || "").slice(0, 160),
    colors: String(k.colors || "").slice(0, 200),
    tone: String(k.tone || "").slice(0, 200),
    character: String(k.character || "").slice(0, 200),
    logoNotes: String(k.logoNotes || "").slice(0, 300),
    voiceNotes: String(k.voiceNotes || "").slice(0, 300),
    avoid: String(k.avoid || "").slice(0, 300),
    referenceNotes: String(k.referenceNotes || "").slice(0, 400),
    locked: k.locked !== false,
  };
}

export function brandKitFilled(kit: BrandKit): boolean {
  return !!(
    kit.brandName.trim() ||
    kit.character.trim() ||
    kit.tone.trim() ||
    kit.colors.trim() ||
    kit.tagline.trim()
  );
}

/** Compact lock line injected into every generation when kit.locked */
export function brandLockLine(kit: BrandKit): string {
  if (!brandKitFilled(kit)) return "";
  const parts = [
    kit.brandName.trim() && `BRAND: ${kit.brandName.trim()}`,
    kit.tagline.trim() && `TAGLINE ENERGY: ${kit.tagline.trim()}`,
    kit.character.trim() &&
      `IDENTITY LOCK (same character/product every frame): ${kit.character.trim()}`,
    kit.colors.trim() && `PALETTE: ${kit.colors.trim()}`,
    kit.tone.trim() && `TONE/VOICE: ${kit.tone.trim()}`,
    kit.logoNotes.trim() && `LOGO/MARK: ${kit.logoNotes.trim()}`,
    kit.voiceNotes.trim() && `VO STYLE: ${kit.voiceNotes.trim()}`,
    kit.referenceNotes.trim() && `REFERENCES: ${kit.referenceNotes.trim()}`,
    kit.avoid.trim() && `NEVER: ${kit.avoid.trim()}`,
  ].filter(Boolean);
  return parts.join(". ");
}

export function applyBrandToGeneration(
  kit: BrandKit,
  input: {
    prompt: string;
    subject?: string;
    style?: string;
    force?: boolean;
  },
): {
  prompt: string;
  subject: string;
  style: string;
  brandApplied: boolean;
} {
  const apply = kit.locked || input.force;
  if (!apply || !brandKitFilled(kit)) {
    return {
      prompt: input.prompt.trim(),
      subject: (input.subject || "").trim(),
      style: input.style || "Cinematic film still",
      brandApplied: false,
    };
  }

  const lock = brandLockLine(kit);
  const subject =
    (input.subject || "").trim() ||
    kit.character.trim() ||
    kit.brandName.trim();

  const prompt = [input.prompt.trim(), lock]
    .filter(Boolean)
    .join(". ");

  // Nudge style if brand tone is luxury/street/etc.
  let style = input.style || "Cinematic film still";
  const tone = kit.tone.toLowerCase();
  if (tone.includes("luxury") || tone.includes("dark")) style = "Dark luxury brand";
  else if (tone.includes("neon") || tone.includes("cyber")) style = "Cyberpunk neon";
  else if (tone.includes("ugc") || tone.includes("phone")) style = "Raw UGC phone";
  else if (tone.includes("anime")) style = "Anime key visual";

  return { prompt, subject, style, brandApplied: true };
}

/** Remix: keep DNA of a winner, apply optional twist */
export function buildRemixPrompt(
  item: MediaItem,
  twist?: string,
): {
  prompt: string;
  kind: MediaKind;
  style: string;
  aspect: string;
  subject: string;
  quality: QualityTier;
  pipeline: "single" | "ensemble" | "cascade" | "director";
} {
  const twistLine = twist?.trim()
    ? `REMIX TWIST: ${twist.trim()}`
    : "REMIX: fresh variation, same identity and energy, not a copy-paste clone";

  const base =
    item.prompt?.trim() ||
    item.fullPrompt?.trim() ||
    item.title ||
    "cinematic subject";

  const prompt = [
    base.slice(0, 900),
    twistLine,
    item.winner ? "Source was a starred winner — keep what made it hit" : "",
    "Higher craft, intentional composition, production finish",
  ]
    .filter(Boolean)
    .join(". ");

  const modality = item.modality;
  let pipeline: "single" | "ensemble" | "cascade" | "director" = "ensemble";
  if (modality === "video" || item.kind === "video_mp4") pipeline = "cascade";
  else if (modality === "audio") pipeline = "single";
  else if (modality === "package") pipeline = "director";

  return {
    prompt,
    kind: item.kind || "image",
    style: item.style || "Cinematic film still",
    aspect: item.aspect || (modality === "video" ? "16:9" : "1:1"),
    subject: item.subject || "",
    quality: item.quality || "max",
    pipeline,
  };
}

export type WeekSlot = {
  id: string;
  day: string;
  label: string;
  kind: MediaKind;
  aspect: string;
  style: string;
  pipeline: "single" | "ensemble" | "cascade" | "director";
  prompt: string;
  count?: number;
};

/** One intent → a week of publishable pieces */
export function buildWeekPack(
  intent: string,
  kit: BrandKit,
): { slots: WeekSlot[]; planText: string; title: string } {
  const idea = intent.trim() || "Epic Tech creative drop";
  const brand = kit.brandName.trim() || "the brand";
  const char = kit.character.trim() || brand;
  const tone = kit.tone.trim() || "bold, premium, high energy";
  const colors = kit.colors.trim() || "ember orange, smoke purple, gold accents";

  const slots: WeekSlot[] = [
    {
      id: "mon-hero",
      day: "Mon",
      label: "Hero still",
      kind: "cinematic_still",
      aspect: "16:9",
      style: "Cinematic film still",
      pipeline: "ensemble",
      count: 3,
      prompt: `${idea}. Hero key visual for ${brand}. Feature ${char}. Palette ${colors}. Tone ${tone}. Billboard-readable, one clear subject.`,
    },
    {
      id: "tue-thumb",
      day: "Tue",
      label: "YouTube thumb",
      kind: "thumbnail",
      aspect: "16:9",
      style: "Hyper-real commercial",
      pipeline: "ensemble",
      count: 3,
      prompt: `${idea}. Click-magnet YouTube thumbnail for ${brand}. Giant subject, high contrast, space for big title text (no tiny unreadable words). ${char}. Energy ${tone}.`,
    },
    {
      id: "wed-square",
      day: "Wed",
      label: "Feed post",
      kind: "social_graphic",
      aspect: "1:1",
      style: "Dark luxury brand",
      pipeline: "ensemble",
      count: 2,
      prompt: `${idea}. Instagram feed graphic for ${brand}. Square 1:1, scroll-stop composition, ${char}, palette ${colors}, tone ${tone}.`,
    },
    {
      id: "thu-story",
      day: "Thu",
      label: "Story / Short",
      kind: "ad_visual",
      aspect: "9:16",
      style: "Raw UGC phone",
      pipeline: "ensemble",
      count: 2,
      prompt: `${idea}. Vertical 9:16 story/reel cover for ${brand}. Phone-native energy, ${char}, bold and fast read, ${tone}.`,
    },
    {
      id: "fri-film",
      day: "Fri",
      label: "15s+ film",
      kind: "video_mp4",
      aspect: "16:9",
      style: "Cinematic film still",
      pipeline: "cascade",
      count: 1,
      prompt: `${idea}. Cinematic 15-second+ brand film moment for ${brand}. Clear motion, ${char} identity locked, palette ${colors}, tone ${tone}. Hero camera move, epic finish.`,
    },
    {
      id: "sat-music",
      day: "Sat",
      label: "Music bed",
      kind: "music",
      aspect: "1:1",
      style: "No style lock",
      pipeline: "single",
      count: 1,
      prompt: `${idea}. Instrumental music bed for ${brand} reels. Tone ${tone}. Loop-friendly, modern production, no vocals unless hype ad-lib energy fits.`,
    },
    {
      id: "sun-vo",
      day: "Sun",
      label: "Hype VO",
      kind: "voice_tts",
      aspect: "1:1",
      style: "No style lock",
      pipeline: "single",
      count: 1,
      prompt: kit.voiceNotes.trim()
        ? `${kit.voiceNotes.trim()}. Script about: ${idea}. Brand ${brand}.`
        : `Excited premium trailer voice for ${brand}: "${idea}. This is ${brand}. Type anything. We make the proof." Clear, confident, not robotic.`,
    },
  ];

  const planText = [
    `WEEK PACK · ${brand.toUpperCase()}`,
    `Intent: ${idea}`,
    kit.tagline ? `Tagline: ${kit.tagline}` : "",
    `Identity: ${char}`,
    `Tone: ${tone}`,
    `Palette: ${colors}`,
    ``,
    `DELIVERABLES`,
    ...slots.map(
      (s, i) =>
        `${i + 1}. ${s.day} — ${s.label} (${s.kind} · ${s.aspect})`,
    ),
    ``,
    `HOW TO USE`,
    `- Star winners ★`,
    `- Remix any card for more variations`,
    `- Glue Friday film + Saturday bed + Sunday VO`,
    `- Brand Kit stays locked across the whole week`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    slots,
    planText,
    title: `Week Pack · ${brand || "Epic"} · ${idea.slice(0, 40)}`,
  };
}
