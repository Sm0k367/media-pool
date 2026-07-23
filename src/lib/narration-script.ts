/**
 * Cinematic trailer VO — timed beats for on-screen titles + one continuous HD script.
 * Spoken by MiniMax Speech 2.8 HD — natural female voice (not robotic browser TTS).
 */

export const NARRATION_VERSION = "v4-female";

export const NARRATION_MODEL_PRIMARY = "pixio/speech-2.8-hd";
export const NARRATION_MODEL_FALLBACKS = [
  "pixio/speech-2.8-turbo",
  "pixio/bytedance/seed-speech/tts/v2",
  "pixio/gemini-3.1-flash-tts-preview",
] as const;

/** MiniMax female HD voice (Wise_Woman — warm, natural) */
export const NARRATION_VOICE = "Wise_Woman";
export const NARRATION_EMOTION = "happy";
export const NARRATION_SPEED = 1.02;

/** Continuous trailer VO (~28–32s at energetic pace). */
export const NARRATION_SCRIPT = [
  "Epic O S.",
  "Apex engines lighting the dark.",
  "Beyond engines — custom G P U cinema. Not a toy scene graph.",
  "Any subject. Type the impossible. We render the proof.",
  "Maker Mode. Frontier models. Fifteen-second films, and longer.",
  "Stitch the world. Glue every clip. Keep every voice. Nothing left out.",
  "Library forever. Shelves. Stars. Play anything. Lose nothing.",
  "This is Epic Tech A I. Creative chaos. Production fire.",
  "Studio is white-hot. Your move changes everything.",
].join(" ");

/** On-screen beat copy — max hype, short punches. */
export const INTRO_BEATS: {
  t: number;
  title: string;
  line: string;
  intensity: number;
  hit?: "boom" | "rise" | "whoosh" | "tick";
}[] = [
  {
    t: 0,
    title: "EPIC OS",
    line: "Apex engines lighting the dark…",
    intensity: 0.9,
    hit: "boom",
  },
  {
    t: 3.0,
    title: "BEYOND ENGINES",
    line: "Custom GPU cinema. Not a toy scene graph.",
    intensity: 1.05,
    hit: "whoosh",
  },
  {
    t: 6.4,
    title: "ANY SUBJECT",
    line: "Type the impossible. We render the proof.",
    intensity: 1.15,
    hit: "tick",
  },
  {
    t: 10.0,
    title: "MAKER MODE",
    line: "Frontier models. Fifteen-second films and longer.",
    intensity: 1.25,
    hit: "rise",
  },
  {
    t: 14.0,
    title: "STITCH THE WORLD",
    line: "Glue clips. Keep every voice. Nothing left out.",
    intensity: 1.35,
    hit: "boom",
  },
  {
    t: 18.0,
    title: "LIBRARY FOREVER",
    line: "Shelves. Stars. Play anything. Lose nothing.",
    intensity: 1.25,
    hit: "whoosh",
  },
  {
    t: 22.0,
    title: "EPIC TECH AI",
    line: "Creative chaos. Production fire. @Sm0ken42O",
    intensity: 1.45,
    hit: "rise",
  },
  {
    t: 26.0,
    title: "BREATHE IN",
    line: "Studio is white-hot. Your move changes everything.",
    intensity: 1.55,
    hit: "boom",
  },
];

export const INTRO_WARM = [
  { t: 0, m: "Igniting Apex GPU runtime…" },
  { t: 3, m: "Compiling volumetric light fields…" },
  { t: 6, m: "Linking Maker Mode arsenal…" },
  { t: 10, m: "Charging 15s+ film stack…" },
  { t: 14, m: "Stitch bay armed — audio locked…" },
  { t: 18, m: "Permanent shelves online…" },
  { t: 22, m: "Brand core at full burn…" },
  { t: 26, m: "Heat check complete…" },
  { t: 29, m: "Studio is hot. Create." },
];

export const INTRO_CHIPS = [
  "Apex WebGL2",
  "HD human VO",
  "Live trailer score",
  "Maker Mode",
  "15s+ film",
  "A/V stitch",
  "Forever library",
  "Any subject",
];
