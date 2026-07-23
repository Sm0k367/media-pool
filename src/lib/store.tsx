"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  BrandKit,
  HabitatState,
  MediaItem,
  MediaKind,
  QualityTier,
} from "./types";
import { emptyHabitat, normalizeHabitat } from "./seed";
import { createLocalSwarm } from "./media-generator";
import { organizeAll, organizeItem } from "./organize";
import {
  applyBrandToGeneration,
  buildRemixPrompt,
  buildWeekPack,
} from "./brand-kit";
import { uid } from "./id";
import { apiFetch, hasUserPixioKey } from "./user-keys";

const STORAGE_KEY = "epic-os-media-v6";
const LEGACY_KEYS = [
  "epic-os-media-v5",
  "epic-os-media-v4",
  "epic-os-media-v3",
];
const DEVICE_KEY = "epic-os-device-id";

function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, "")
          : `d${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return `d${Date.now().toString(36)}`;
  }
}

type GenerateInput = {
  prompt: string;
  kind: MediaKind;
  style: string;
  aspect: string;
  subject: string;
  count?: number;
  quality?: QualityTier;
  modelId?: string;
  wait?: boolean;
  pipeline?: "single" | "ensemble" | "cascade" | "director";
  /** Skip brand lock for this run */
  skipBrand?: boolean;
  remixOf?: string;
  weekPackId?: string;
  batchId?: string;
  titleHint?: string;
};

type Store = {
  state: HabitatState;
  ready: boolean;
  pixioConfigured: boolean | null;
  cloudStatus: "off" | "local" | "syncing" | "cloud" | "error";
  pixioModels: {
    id: string;
    name?: string;
    type?: string;
    company?: string;
  }[];
  refreshPixio: () => Promise<void>;
  syncCloud: () => Promise<void>;
  enter: (displayName: string) => void;
  updateBrandKit: (patch: Partial<BrandKit>) => void;
  generateMedia: (input: GenerateInput) => Promise<{
    items: MediaItem[];
    error?: string;
    engine?: Record<string, unknown>;
  }>;
  remixMedia: (
    id: string,
    twist?: string,
  ) => Promise<{ items: MediaItem[]; error?: string }>;
  runWeekPack: (
    intent: string,
  ) => Promise<{ items: MediaItem[]; error?: string; weekPackId?: string }>;
  refreshPending: (id: string) => Promise<void>;
  pollAllPending: () => Promise<void>;
  syncFromPixio: () => Promise<{ imported: number; error?: string }>;
  stitchMedia: (input: {
    mode?: "auto" | "merge_videos" | "add_audio" | "merge_then_audio" | "client_reel";
    ids: string[];
    title?: string;
  }) => Promise<{ items: MediaItem[]; error?: string }>;
  toggleWinner: (id: string) => void;
  /** Permanently disabled — library never deletes */
  deleteMedia: (id: string) => void;
  clearAllMedia: () => void;
  /** Resets session name only — media is kept forever */
  resetAll: () => void;
  setLibraryShelf: (shelf: string) => void;
};

const Ctx = createContext<Store | null>(null);

function load(): HabitatState {
  if (typeof window === "undefined") return emptyHabitat();
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const k of LEGACY_KEYS) {
        raw = localStorage.getItem(k);
        if (raw) break;
      }
    }
    if (!raw) return emptyHabitat();
    return normalizeHabitat(JSON.parse(raw));
  } catch {
    return emptyHabitat();
  }
}

function storeItems(
  existing: MediaItem[],
  incoming: MediaItem[],
): MediaItem[] {
  // Never drop existing — merge by generationId / id, organize forever
  const byKey = new Map<string, MediaItem>();
  for (const m of organizeAll(existing)) {
    byKey.set(m.generationId || m.id, m);
  }
  for (const m of organizeAll(incoming)) {
    const key = m.generationId || m.id;
    const prev = byKey.get(key);
    if (prev) {
      byKey.set(key, organizeItem({ ...prev, ...m, id: prev.id }));
    } else {
      byKey.set(key, organizeItem(m));
    }
  }
  return [...byKey.values()].sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function HabitatProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HabitatState>(emptyHabitat);
  const [ready, setReady] = useState(false);
  const [pixioConfigured, setPixioConfigured] = useState<boolean | null>(null);
  const [cloudStatus, setCloudStatus] = useState<
    "off" | "local" | "syncing" | "cloud" | "error"
  >("off");
  const [pixioModels, setPixioModels] = useState<
    { id: string; name?: string; type?: string; company?: string }[]
  >([]);
  const cloudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextCloudPush = useRef(false);

  useEffect(() => {
    setState(load());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, ready]);

  const refreshPixio = useCallback(async () => {
    try {
      const res = await apiFetch("/api/pixio/models");
      const data = await res.json();
      // Host key OR user BYOK counts as configured for the UI
      setPixioConfigured(!!data.configured || hasUserPixioKey());
      setPixioModels(Array.isArray(data.models) ? data.models : []);
    } catch {
      setPixioConfigured(hasUserPixioKey());
      setPixioModels([]);
    }
  }, []);

  const pushCloud = useCallback(async (s: HabitatState) => {
    try {
      setCloudStatus("syncing");
      const res = await fetch("/api/studio/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: s }),
      });
      const data = await res.json();
      if (data.ok && data.cloud) setCloudStatus("cloud");
      else if (data.schemaReady === false) setCloudStatus("error");
      else if (!data.cloud) setCloudStatus("local");
      else setCloudStatus("error");
    } catch {
      setCloudStatus("error");
    }
  }, []);

  const syncCloud = useCallback(async () => {
    try {
      setCloudStatus("syncing");
      const local = load();
      const deviceId = getOrCreateDeviceId();
      const res = await fetch("/api/studio/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId,
          displayName: local.displayName || undefined,
          localState: local,
        }),
      });
      const data = await res.json();
      if (!data.cloud) {
        setCloudStatus("local");
        return;
      }
      if (data.habitat) {
        skipNextCloudPush.current = true;
        setState(normalizeHabitat(data.habitat));
      }
      if (data.schemaReady === false) setCloudStatus("error");
      else setCloudStatus("cloud");
    } catch {
      setCloudStatus("error");
    }
  }, []);

  useEffect(() => {
    if (ready) {
      void refreshPixio();
      void syncCloud();
    }
  }, [ready, refreshPixio, syncCloud]);

  // Debounced cloud push after local edits
  useEffect(() => {
    if (!ready || cloudStatus === "off" || cloudStatus === "local") return;
    if (skipNextCloudPush.current) {
      skipNextCloudPush.current = false;
      return;
    }
    if (cloudTimer.current) clearTimeout(cloudTimer.current);
    cloudTimer.current = setTimeout(() => {
      void pushCloud(state);
    }, 2500);
    return () => {
      if (cloudTimer.current) clearTimeout(cloudTimer.current);
    };
  }, [state, ready, cloudStatus, pushCloud]);

  const persist = useCallback((fn: (s: HabitatState) => HabitatState) => {
    setState((prev) => fn(prev));
  }, []);

  const enter = useCallback(
    (displayName: string) => {
      const name = displayName.trim() || "Creator";
      persist((s) => {
        const prev = s.brandKit || emptyHabitat().brandKit;
        return {
          ...s,
          onboarded: true,
          displayName: name,
          brandKit: {
            ...prev,
            brandName: prev.brandName.trim() || name,
          },
        };
      });
    },
    [persist],
  );

  const updateBrandKit = useCallback(
    (patch: Partial<BrandKit>) => {
      persist((s) => ({
        ...s,
        brandKit: { ...(s.brandKit || emptyHabitat().brandKit), ...patch },
      }));
    },
    [persist],
  );

  const generateMedia = useCallback(
    async (input: GenerateInput) => {
      const kit = state.brandKit || emptyHabitat().brandKit;
      const branded = input.skipBrand
        ? {
            prompt: input.prompt,
            subject: input.subject,
            style: input.style,
            brandApplied: false,
          }
        : applyBrandToGeneration(kit, {
            prompt: input.prompt,
            subject: input.subject,
            style: input.style,
          });

      try {
        const res = await apiFetch("/api/media/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: branded.prompt,
            kind: input.kind,
            style: branded.style,
            aspect: input.aspect,
            subject: branded.subject,
            count: input.count,
            quality: input.quality,
            modelId: input.modelId,
            wait: input.wait,
            pipeline: input.pipeline,
            displayName: state.displayName,
            brandApplied: branded.brandApplied,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return {
            items: [] as MediaItem[],
            error: data.error || "Generation failed",
            engine: data.engine,
          };
        }
        let items = organizeAll((data.items || []) as MediaItem[]).map((m) => ({
          ...m,
          remixOf: input.remixOf || m.remixOf,
          weekPackId: input.weekPackId || m.weekPackId,
          batchId: input.batchId || m.batchId,
          brandLocked: branded.brandApplied,
          title: input.titleHint
            ? `${input.titleHint} · ${m.title}`.slice(0, 100)
            : m.title,
          notes: [
            m.notes,
            branded.brandApplied ? "Brand Kit locked" : "",
            input.remixOf ? `Remix of ${input.remixOf.slice(0, 12)}` : "",
          ]
            .filter(Boolean)
            .join(" · "),
        }));
        persist((s) => ({
          ...s,
          media: storeItems(s.media, items),
          mediaRunCount: s.mediaRunCount + items.length,
        }));
        return { items, engine: data.engine };
      } catch {
        const fallback = organizeAll(
          createLocalSwarm(
            {
              prompt: branded.prompt,
              kind: input.kind,
              style: branded.style,
              aspect: input.aspect,
              subject: branded.subject,
              displayName: state.displayName,
              quality: input.quality,
            },
            input.count ?? 4,
          ),
        ).map((m) => ({
          ...m,
          brandLocked: branded.brandApplied,
          remixOf: input.remixOf,
          weekPackId: input.weekPackId,
        }));
        persist((s) => ({
          ...s,
          media: storeItems(s.media, fallback),
          mediaRunCount: s.mediaRunCount + fallback.length,
        }));
        return { items: fallback };
      }
    },
    [persist, state.displayName, state.brandKit],
  );

  const remixMedia = useCallback(
    async (id: string, twist?: string) => {
      const item = state.media.find((m) => m.id === id);
      if (!item) return { items: [] as MediaItem[], error: "Item not found" };
      const spec = buildRemixPrompt(item, twist);
      return generateMedia({
        ...spec,
        count: spec.pipeline === "ensemble" ? 3 : 1,
        wait: false,
        remixOf: item.id,
        titleHint: `Remix`,
      });
    },
    [generateMedia, state.media],
  );

  const runWeekPack = useCallback(
    async (intent: string) => {
      if (!intent.trim()) {
        return { items: [] as MediaItem[], error: "Tell us the week idea first" };
      }
      const weekPackId = uid("week");
      const { slots, planText, title } = buildWeekPack(
        intent.trim(),
        state.brandKit,
      );

      // Instant plan card in library
      const planItem: MediaItem = {
        id: uid("media"),
        kind: "video_script",
        modality: "package",
        title,
        prompt: intent.trim(),
        fullPrompt: planText,
        textBody: planText,
        aspect: "16:9",
        style: "Cinematic film still",
        subject: state.brandKit.character || state.brandKit.brandName || "",
        provider: "fallback",
        quality: "max",
        status: "succeeded",
        createdAt: new Date().toISOString(),
        notes: "Week Pack plan · Brand Kit applied to all slots",
        weekPackId,
        batchId: weekPackId,
        brandLocked: true,
        tags: ["week-pack", "plan"],
        stored: true,
      };

      persist((s) => ({
        ...s,
        media: storeItems(s.media, [planItem]),
        mediaRunCount: s.mediaRunCount + 1,
      }));

      const all: MediaItem[] = [planItem];
      const errors: string[] = [];

      // Fire slots sequentially for images bursts, don't block forever
      for (const slot of slots) {
        const r = await generateMedia({
          prompt: slot.prompt,
          kind: slot.kind,
          style: slot.style,
          aspect: slot.aspect,
          subject: state.brandKit.character || "",
          count: slot.count ?? 1,
          quality: "max",
          wait: false,
          pipeline: slot.pipeline,
          weekPackId,
          batchId: weekPackId,
          titleHint: `${slot.day} · ${slot.label}`,
        });
        if (r.error) errors.push(`${slot.label}: ${r.error}`);
        all.push(...r.items);
      }

      return {
        items: all,
        weekPackId,
        error: errors.length
          ? `Some slots had issues: ${errors.slice(0, 2).join("; ")}`
          : undefined,
      };
    },
    [generateMedia, persist, state.brandKit],
  );

  const applyStatus = useCallback(
    (
      mediaId: string,
      data: {
        status?: string;
        outputUrl?: string;
        mimeType?: string;
        error?: string;
        modality?: string;
      },
    ) => {
      if (data.status === "succeeded" && data.outputUrl) {
        persist((s) => ({
          ...s,
          media: s.media.map((m) =>
            m.id === mediaId
              ? {
                  ...m,
                  status: "succeeded" as const,
                  mediaUrl: data.outputUrl,
                  imageUrl:
                    m.modality === "image" || data.modality === "image"
                      ? data.outputUrl
                      : m.imageUrl,
                  mimeType: data.mimeType || m.mimeType,
                  modality:
                    (data.modality as MediaItem["modality"]) || m.modality,
                  notes: `Pixio complete · ${m.model || m.generationId}`,
                }
              : m,
          ),
        }));
      } else if (data.status === "failed") {
        persist((s) => ({
          ...s,
          media: s.media.map((m) =>
            m.id === mediaId
              ? {
                  ...m,
                  status: "failed" as const,
                  notes: data.error || "Pixio failed",
                }
              : m,
          ),
        }));
      } else if (data.status === "processing" || data.status === "pending") {
        persist((s) => ({
          ...s,
          media: s.media.map((m) =>
            m.id === mediaId
              ? {
                  ...m,
                  status: "pending" as const,
                  notes: `Still processing on Pixio…`,
                }
              : m,
          ),
        }));
      }
    },
    [persist],
  );

  // Always-current media list for polls (avoids stale interval closures)
  const mediaRef = useRef(state.media);
  mediaRef.current = state.media;

  const refreshPending = useCallback(
    async (mediaId: string) => {
      const item = mediaRef.current.find((m) => m.id === mediaId);
      if (!item?.generationId) return;
      try {
        const res = await apiFetch(
          `/api/pixio/status?id=${encodeURIComponent(item.generationId)}`,
        );
        const data = await res.json();
        applyStatus(mediaId, data);
      } catch {
        /* ignore */
      }
    },
    [applyStatus],
  );

  const pollAllPending = useCallback(async () => {
    const pending = mediaRef.current.filter(
      (m) => m.status === "pending" && m.generationId,
    );
    await Promise.all(pending.map((m) => refreshPending(m.id)));
  }, [refreshPending]);

  /** Pull finished jobs from Pixio (fixes videos that completed but never hit Studio) */
  const syncFromPixio = useCallback(async () => {
    try {
      const res = await apiFetch("/api/pixio/history?limit=40&succeeded=1");
      const data = await res.json();
      if (!res.ok) {
        return { imported: 0, error: data.error || "Sync failed" };
      }
      const incoming = (data.items || []) as MediaItem[];
      let imported = 0;
      persist((s) => {
        const existingIds = new Set(
          s.media.map((m) => m.generationId).filter(Boolean),
        );
        const fresh = incoming.filter(
          (m) => m.generationId && !existingIds.has(m.generationId),
        );
        imported = fresh.length;
        // Also fill mediaUrl on pending cards that match generationId
        const updated = s.media.map((m) => {
          if (m.status === "succeeded" && m.mediaUrl) return m;
          const match = incoming.find(
            (i) => i.generationId && i.generationId === m.generationId,
          );
          if (match?.mediaUrl) {
            return {
              ...m,
              status: "succeeded" as const,
              mediaUrl: match.mediaUrl,
              imageUrl:
                m.modality === "image" ? match.mediaUrl : m.imageUrl,
              mimeType: match.mimeType || m.mimeType,
              modality: match.modality || m.modality,
              notes: match.notes || m.notes,
            };
          }
          return m;
        });
        return {
          ...s,
          media: storeItems(updated, fresh),
          mediaRunCount: s.mediaRunCount + imported,
        };
      });
      return { imported };
    } catch {
      return { imported: 0, error: "Network error syncing Pixio" };
    }
  }, [persist]);

  // Auto-poll pending every 4s + soft sync once on load
  useEffect(() => {
    if (!ready || !pixioConfigured) return;
    void syncFromPixio();
    const t = setInterval(() => {
      void pollAllPending();
    }, 4000);
    return () => clearInterval(t);
  }, [ready, pixioConfigured]); // eslint-disable-line react-hooks/exhaustive-deps

  const stitchMedia = useCallback(
    async (input: {
      mode?: "auto" | "merge_videos" | "add_audio" | "merge_then_audio" | "client_reel";
      ids: string[];
      title?: string;
    }) => {
      const selected = input.ids
        .map((id) => state.media.find((m) => m.id === id))
        .filter(Boolean) as MediaItem[];

      if (!selected.length) {
        return { items: [] as MediaItem[], error: "Select media to stitch" };
      }

      const videoItems = selected.filter(
        (m) => m.modality === "video" && m.mediaUrl,
      );
      const audioItems = selected.filter(
        (m) => m.modality === "audio" && m.mediaUrl,
      );
      const imageItems = selected.filter(
        (m) =>
          (m.modality === "image" || m.kind === "image") &&
          (m.mediaUrl || m.imageUrl),
      );

      const mode = input.mode || "auto";

      // ── PRIMARY: FFmpeg / WebAudio stitch PRESERVES each clip's original audio
      // (Pixio video-ops/merge often strips audio — do not use it as first path)
      const needsVideoConcat =
        mode === "merge_videos" ||
        mode === "client_reel" ||
        mode === "auto" ||
        mode === "merge_then_audio";

      if (needsVideoConcat && videoItems.length >= 1) {
        try {
          const {
            stitchVideosPreservingAudio,
            stitchWithFFmpegSafe,
          } = await import("./client-stitch");

          const clips = [
            ...videoItems.map((m) => ({
              url: m.mediaUrl!,
              kind: "video" as const,
              title: m.title,
            })),
            ...imageItems.map((m) => ({
              url: (m.mediaUrl || m.imageUrl)!,
              kind: "image" as const,
              title: m.title,
              seconds: 3,
            })),
          ];

          const bed =
            mode === "merge_then_audio" || mode === "auto"
              ? audioItems[0]?.mediaUrl
              : undefined;

          let result: { blob: Blob; url: string };
          try {
            result = await stitchVideosPreservingAudio(clips, {
              bedAudioUrl: bed,
              bedVolume: 0.4,
            });
          } catch {
            // Safer FFmpeg path — still keeps original audio when present
            result = await stitchWithFFmpegSafe(
              videoItems.map((v) => v.mediaUrl!),
            );
          }

          const notes = `A/V stitch · ${videoItems.length} video(s) · original audio kept · ${Math.round(result.blob.size / 1024)}KB`;

          const item: MediaItem = {
            id: `media_stitch_${Date.now()}`,
            kind: "video_mp4",
            modality: "video",
            title:
              input.title ||
              `Stitch A/V · ${videoItems.length} clips · ${new Date().toLocaleString()}`,
            prompt: selected.map((s) => s.title).join(" → "),
            fullPrompt: selected.map((s) => s.title).join(" → "),
            mediaUrl: result.url,
            mimeType: result.blob.type || "video/mp4",
            aspect: "16:9",
            style: "",
            subject: "",
            provider: "fallback",
            quality: "max",
            status: "succeeded",
            createdAt: new Date().toISOString(),
            notes,
          };
          persist((s) => ({
            ...s,
            media: storeItems(s.media, [item]),
            mediaRunCount: s.mediaRunCount + 1,
          }));
          return { items: [item] };
        } catch (e) {
          // last resort: Pixio merge (may drop audio) + warn
          try {
            const res = await apiFetch("/api/media/stitch", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                mode: mode === "client_reel" ? "merge_videos" : mode,
                title: input.title,
                videos: videoItems.map((m) => ({
                  url: m.mediaUrl!,
                  title: m.title,
                })),
                audios: audioItems.map((m) => ({
                  url: m.mediaUrl!,
                  title: m.title,
                })),
              }),
            });
            const data = await res.json();
            if (res.ok && data.items?.length) {
              const items = (data.items as MediaItem[]).map((it) => ({
                ...it,
                notes: `${it.notes || ""} · WARNING: Pixio merge may lack source audio — re-stitch if silent`,
              }));
              persist((s) => ({
                ...s,
                media: storeItems(s.media, items),
                mediaRunCount: s.mediaRunCount + items.length,
              }));
              return {
                items,
                error:
                  "Used Pixio merge fallback — if silent, original audio may have been stripped. Retry stitch.",
              };
            }
          } catch {
            /* fall through */
          }
          return {
            items: [] as MediaItem[],
            error: e instanceof Error ? e.message : "Stitch failed",
          };
        }
      }

      // add_audio only (1 video + audio tracks)
      if (mode === "add_audio" && videoItems[0] && audioItems[0]) {
        try {
          const res = await apiFetch("/api/media/stitch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "add_audio",
              title: input.title,
              videos: [{ url: videoItems[0].mediaUrl! }],
              audios: audioItems.map((a) => ({
                url: a.mediaUrl!,
                title: a.title,
              })),
            }),
          });
          const data = await res.json();
          if (res.ok && data.items?.length) {
            const items = data.items as MediaItem[];
            persist((s) => ({
              ...s,
              media: storeItems(s.media, items),
              mediaRunCount: s.mediaRunCount + items.length,
            }));
            return { items };
          }
          return {
            items: [] as MediaItem[],
            error: data.error || "Add audio failed",
          };
        } catch (e) {
          return {
            items: [] as MediaItem[],
            error: e instanceof Error ? e.message : "Add audio failed",
          };
        }
      }

      // Images-only local reel
      if (imageItems.length) {
        try {
          const { stitchVideosPreservingAudio } = await import("./client-stitch");
          const { url, blob } = await stitchVideosPreservingAudio(
            imageItems.map((m) => ({
              url: (m.mediaUrl || m.imageUrl)!,
              kind: "image" as const,
              title: m.title,
              seconds: 3,
            })),
          );
          const item: MediaItem = {
            id: `media_stitch_${Date.now()}`,
            kind: "video_mp4",
            modality: "video",
            title: input.title || `Image reel · ${imageItems.length}`,
            prompt: imageItems.map((s) => s.title).join(" → "),
            fullPrompt: imageItems.map((s) => s.title).join(" → "),
            mediaUrl: url,
            mimeType: blob.type,
            aspect: "16:9",
            style: "",
            subject: "",
            provider: "fallback",
            quality: "max",
            status: "succeeded",
            createdAt: new Date().toISOString(),
            notes: `Image reel · ${imageItems.length} stills`,
          };
          persist((s) => ({
            ...s,
            media: storeItems(s.media, [item]),
            mediaRunCount: s.mediaRunCount + 1,
          }));
          return { items: [item] };
        } catch (e) {
          return {
            items: [] as MediaItem[],
            error: e instanceof Error ? e.message : "Image reel failed",
          };
        }
      }

      return {
        items: [] as MediaItem[],
        error: "Need videos with URLs (Pull from Pixio first if pending)",
      };
    },
    [persist, state.media],
  );

  const toggleWinner = useCallback(
    (id: string) => {
      persist((s) => ({
        ...s,
        media: s.media.map((m) =>
          m.id === id ? { ...m, winner: !m.winner } : m,
        ),
      }));
    },
    [persist],
  );

  /** Soft remove from library (user-initiated only — never automatic) */
  const deleteMedia = useCallback(
    (id: string) => {
      persist((s) => ({
        ...s,
        media: s.media.filter((m) => m.id !== id),
      }));
    },
    [persist],
  );

  const clearAllMedia = useCallback(() => {
    // Intentionally no bulk wipe — use single remove if needed
  }, []);

  /** Session only — keeps media archive */
  const resetAll = useCallback(() => {
    persist((s) => ({
      ...s,
      onboarded: false,
      displayName: "",
    }));
  }, [persist]);

  const setLibraryShelf = useCallback(
    (shelf: string) => {
      persist((s) => ({ ...s, libraryShelf: shelf }));
    },
    [persist],
  );

  return (
    <Ctx.Provider
      value={{
        state,
        ready,
        pixioConfigured,
        cloudStatus,
        pixioModels,
        refreshPixio,
        syncCloud,
        enter,
        updateBrandKit,
        generateMedia,
        remixMedia,
        runWeekPack,
        refreshPending,
        pollAllPending,
        syncFromPixio,
        stitchMedia,
        toggleWinner,
        deleteMedia,
        clearAllMedia,
        resetAll,
        setLibraryShelf,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useHabitat() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useHabitat must be used within HabitatProvider");
  return ctx;
}

