export type MediaModality = "image" | "video" | "audio" | "package";

export type MediaKind =
  | "anything"
  | "image"
  | "photo"
  | "thumbnail"
  | "ad_visual"
  | "storyboard"
  | "video_mp4"
  | "video_script"
  | "video_frames"
  | "audio_mp3"
  | "music"
  | "voice_tts"
  | "sfx"
  | "audio_script"
  | "character_sheet"
  | "character_turnaround"
  | "product_shot"
  | "social_graphic"
  | "logo_mark"
  | "poster"
  | "ui_mock"
  | "environment"
  | "concept_art"
  | "fashion"
  | "food"
  | "architecture"
  | "vehicle"
  | "creature"
  | "cinematic_still"
  | "album_cover";

export type QualityTier = "standard" | "high" | "max";

/** Locked brand identity — applied to every generate when locked */
export interface BrandKit {
  brandName: string;
  tagline: string;
  colors: string;
  tone: string;
  /** Character / product that must stay the same */
  character: string;
  logoNotes: string;
  voiceNotes: string;
  avoid: string;
  referenceNotes: string;
  /** When true, inject brand lock into generations */
  locked: boolean;
}

export interface MediaFrame {
  label: string;
  prompt: string;
  imageUrl: string;
}

export interface MediaItem {
  id: string;
  kind: MediaKind;
  modality: MediaModality;
  title: string;
  prompt: string;
  fullPrompt: string;
  /** Primary visual still */
  imageUrl?: string;
  /** Playable media (mp4 / mp3 / image CDN) */
  mediaUrl?: string;
  mimeType?: string;
  frames?: MediaFrame[];
  textBody?: string;
  aspect: string;
  style: string;
  subject: string;
  model?: string;
  provider?: "pixio" | "fallback";
  quality?: QualityTier;
  generationId?: string;
  status?: "pending" | "succeeded" | "failed" | "local";
  winner?: boolean;
  createdAt: string;
  notes?: string;
  batchId?: string;
  /** Permanent shelf path e.g. Videos/2026-07-19 */
  folder?: string;
  tags?: string[];
  /** Never auto-purged — kept in library forever */
  stored?: boolean;
  /** Remixed from this media id */
  remixOf?: string;
  /** Week pack batch id */
  weekPackId?: string;
  /** Brand was applied */
  brandLocked?: boolean;
}

export interface HabitatState {
  version: 6;
  onboarded: boolean;
  displayName: string;
  media: MediaItem[];
  mediaRunCount: number;
  createdAt: string;
  pixioReady?: boolean;
  /** Active library shelf for nav */
  libraryShelf?: string;
  /** Brand identity kit */
  brandKit: BrandKit;
}
