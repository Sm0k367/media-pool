import type { HabitatState } from "./types";
import { emptyBrandKit, normalizeBrandKit } from "./brand-kit";
import { organizeAll } from "./organize";

export function emptyHabitat(): HabitatState {
  return {
    version: 6,
    onboarded: false,
    displayName: "",
    media: [],
    mediaRunCount: 0,
    createdAt: new Date().toISOString(),
    libraryShelf: "all",
    brandKit: emptyBrandKit(),
  };
}

export function normalizeHabitat(raw: unknown): HabitatState {
  const base = emptyHabitat();
  if (!raw || typeof raw !== "object") return base;
  const s = raw as Partial<HabitatState> & {
    identity?: { displayName?: string };
  };
  const displayName = s.displayName || s.identity?.displayName || "";
  const media = organizeAll(
    Array.isArray(s.media) ? (s.media as HabitatState["media"]) : [],
  );

  // Seed brand name from display name if kit empty
  let brandKit = normalizeBrandKit(s.brandKit);
  if (!brandKit.brandName.trim() && displayName.trim()) {
    brandKit = { ...brandKit, brandName: displayName.trim() };
  }

  return {
    ...base,
    displayName,
    media,
    mediaRunCount:
      typeof s.mediaRunCount === "number" ? s.mediaRunCount : media.length,
    onboarded: !!(s.onboarded && displayName),
    createdAt: s.createdAt || base.createdAt,
    libraryShelf: s.libraryShelf || "all",
    brandKit,
    version: 6,
  };
}
