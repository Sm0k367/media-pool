"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useHabitat } from "@/lib/store";
import type { MediaItem, MediaKind, QualityTier } from "@/lib/types";
import {
  ASPECTS,
  IDEA_STARTERS,
  MEDIA_KINDS,
  QUALITY_TIERS,
  STYLE_HELP,
  STYLES,
} from "@/lib/media-generator";
import { brandKitFilled } from "@/lib/brand-kit";
import {
  Badge,
  Button,
  Card,
  Input,
  TextArea,
} from "@/components/ui";
import { EasySteps, HelpDot, HelpTip } from "@/components/HelpTip";

type PipelineId = "single" | "ensemble" | "cascade" | "director";

const PIPELINES: {
  id: PipelineId;
  label: string;
  blurb: string;
  tip: string;
  emoji: string;
}[] = [
  {
    id: "ensemble",
    label: "Many tries",
    blurb: "Several options · pick favorites",
    tip: "Makes a few different versions of the same idea. Star the ones you love!",
    emoji: "🎲",
  },
  {
    id: "cascade",
    label: "Picture → Movie",
    blurb: "Best path for real MP4 videos",
    tip: "First makes a picture, then turns it into a movie. Great for 15-second+ films.",
    emoji: "🎬",
  },
  {
    id: "single",
    label: "One shot",
    blurb: "Just one result — simple",
    tip: "Makes one result only. Faster and simpler. Perfect when you know what you want.",
    emoji: "🎯",
  },
  {
    id: "director",
    label: "Full pack",
    blurb: "Picture + plan notes",
    tip: "Makes a hero picture plus a plan (script notes). Like a mini director kit.",
    emoji: "📋",
  },
];

/** Giant “I want…” modes — one tap sets kind + pipeline + shape */
const QUICK_MODES: {
  id: string;
  label: string;
  blurb: string;
  emoji: string;
  kind: MediaKind;
  pipeline: PipelineId;
  aspect: string;
  tip: string;
}[] = [
  {
    id: "pic",
    label: "Picture",
    blurb: "Photos & art",
    emoji: "🖼️",
    kind: "image",
    pipeline: "ensemble",
    aspect: "1:1",
    tip: "Make still pictures. We’ll try a few so you can pick the best.",
  },
  {
    id: "movie",
    label: "Movie",
    blurb: "Real MP4 video",
    emoji: "🎥",
    kind: "video_mp4",
    pipeline: "cascade",
    aspect: "16:9",
    tip: "Make a real video file. Takes a bit longer — worth it.",
  },
  {
    id: "music",
    label: "Music",
    blurb: "Beats & songs",
    emoji: "🎵",
    kind: "music",
    pipeline: "single",
    aspect: "1:1",
    tip: "Make music or a sound bed you can play and glue under video.",
  },
  {
    id: "voice",
    label: "Voice",
    blurb: "Someone talks",
    emoji: "🎙️",
    kind: "voice_tts",
    pipeline: "single",
    aspect: "1:1",
    tip: "Type words. We turn them into real spoken audio (not a robot browser voice).",
  },
  {
    id: "logo",
    label: "Logo",
    blurb: "Brand mark",
    emoji: "✦",
    kind: "logo_mark",
    pipeline: "ensemble",
    aspect: "1:1",
    tip: "Make a clean logo mark. Try a few and star the winner.",
  },
  {
    id: "thumb",
    label: "Thumbnail",
    blurb: "Click-me art",
    emoji: "▶️",
    kind: "thumbnail",
    pipeline: "ensemble",
    aspect: "16:9",
    tip: "Big bold YouTube-style thumbnail that pops small on a phone.",
  },
];

export default function MediaStudioPage() {
  const {
    state,
    ready,
    pixioConfigured,
    pixioModels,
    generateMedia,
    remixMedia,
    runWeekPack,
    updateBrandKit,
    refreshPending,
    pollAllPending,
    syncFromPixio,
    stitchMedia,
    toggleWinner,
  } = useHabitat();
  const router = useRouter();
  const kit = state.brandKit ?? {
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

  const [prompt, setPrompt] = useState("");
  const [subject, setSubject] = useState("");
  const [extras, setExtras] = useState("");
  const [kind, setKind] = useState<MediaKind>("anything");
  const [style, setStyle] = useState<string>("Cinematic film still");
  const [aspect, setAspect] = useState("1:1");
  const [quality, setQuality] = useState<QualityTier>("max");
  const [pipeline, setPipeline] = useState<PipelineId>("ensemble");
  const [modelId, setModelId] = useState("");
  const [count, setCount] = useState(4);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [stitching, setStitching] = useState(false);
  const [status, setStatus] = useState("");
  const [engineInfo, setEngineInfo] = useState("");
  const [filter, setFilter] = useState<"all" | "winners" | "video" | "audio">(
    "all",
  );
  const [groupFilter, setGroupFilter] = useState("All");
  const [lightbox, setLightbox] = useState<MediaItem | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [quickMode, setQuickMode] = useState<string>("pic");
  const [weekIntent, setWeekIntent] = useState("");
  const [weekBusy, setWeekBusy] = useState(false);
  const [remixBusy, setRemixBusy] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !state.onboarded) router.replace("/");
  }, [ready, state.onboarded, router]);

  // Smart defaults when kind changes — do not stomp intentional user pipeline
  useEffect(() => {
    const meta = MEDIA_KINDS.find((k) => k.id === kind);
    if (meta?.modality === "video" || kind === "video_mp4") {
      setPipeline("cascade");
      setAspect((a) => (a === "1:1" ? "16:9" : a));
    } else if (kind === "video_script" || kind === "audio_script") {
      setPipeline("director");
    } else if (meta?.modality === "audio") {
      setPipeline("single");
    }
  }, [kind]);

  const groups = useMemo(() => {
    const g = new Set(MEDIA_KINDS.map((k) => k.group));
    return ["All", ...Array.from(g)];
  }, []);

  const kindsShown = MEDIA_KINDS.filter(
    (k) => groupFilter === "All" || k.group === groupFilter,
  );

  const wall = state.media.filter((m) => {
    if (filter === "winners") return m.winner;
    if (filter === "video") return m.modality === "video";
    if (filter === "audio") return m.modality === "audio";
    return true;
  });

  const kindMeta = MEDIA_KINDS.find((k) => k.id === kind);
  const pendingCount = state.media.filter((m) => m.status === "pending").length;
  const pipelineMeta = PIPELINES.find((p) => p.id === pipeline);
  const aspectMeta = ASPECTS.find((a) => a.id === aspect);
  const qualityMeta = QUALITY_TIERS.find((q) => q.id === quality);

  const fullPromptPreview = useMemo(() => {
    const parts = [prompt.trim()];
    if (subject.trim()) parts.push(`Keep this character/thing the same: ${subject.trim()}`);
    if (extras.trim()) parts.push(extras.trim());
    return parts.filter(Boolean).join(". ");
  }, [prompt, subject, extras]);

  function applyQuickMode(modeId: string) {
    const m = QUICK_MODES.find((x) => x.id === modeId);
    if (!m) return;
    setQuickMode(m.id);
    setKind(m.kind);
    setPipeline(m.pipeline);
    setAspect(m.aspect);
    // Jump type group for clarity
    const meta = MEDIA_KINDS.find((k) => k.id === m.kind);
    if (meta) setGroupFilter(meta.group);
  }

  function applyStarter(s: (typeof IDEA_STARTERS)[number]) {
    setPrompt(s.prompt);
    if (s.kind) {
      setKind(s.kind);
      const meta = MEDIA_KINDS.find((k) => k.id === s.kind);
      if (meta) {
        setGroupFilter(meta.group);
        if (meta.modality === "video") {
          setQuickMode("movie");
          setPipeline("cascade");
          setAspect("16:9");
        } else if (meta.modality === "audio") {
          setQuickMode(s.kind === "voice_tts" ? "voice" : "music");
          setPipeline("single");
        } else if (s.kind === "logo_mark") {
          setQuickMode("logo");
        } else if (s.kind === "thumbnail") {
          setQuickMode("thumb");
          setAspect("16:9");
        } else {
          setQuickMode("pic");
        }
      }
    }
    setStatus(`Filled in: “${s.label}”. Tweak it, then press MAKE IT.`);
  }

  async function onSyncPixio() {
    setSyncing(true);
    setStatus("Getting finished files from Pixio…");
    const r = await syncFromPixio();
    await pollAllPending();
    if (r.error) setStatus(r.error);
    else
      setStatus(
        r.imported > 0
          ? `Got ${r.imported} finished file(s) — check the wall!`
          : "Synced — pending jobs updated if ready",
      );
    setSyncing(false);
  }

  function toggleSelect(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function selectAllReady() {
    const ids = wall
      .filter((m) => m.mediaUrl || m.imageUrl)
      .map((m) => m.id);
    setSelected(ids);
  }

  function selectWinners() {
    setSelected(state.media.filter((m) => m.winner).map((m) => m.id));
  }

  async function onStitch(
    mode: "auto" | "merge_videos" | "add_audio" | "merge_then_audio" | "client_reel",
  ) {
    if (selected.length < 1) {
      setStatus("Tick “Glue me” on clips first, then press a glue button.");
      return;
    }
    setStitching(true);
    setStatus(
      mode === "client_reel"
        ? "Building reel with original sound…"
        : "Gluing A/V — keeping each clip’s original sound…",
    );
    const r = await stitchMedia({ mode, ids: selected });
    if (r.error) setStatus(r.error);
    else {
      setStatus(`Glued! · ${r.items.length} new file(s) on the wall`);
      setSelected([]);
    }
    setStitching(false);
  }

  async function onRemix(id: string) {
    setRemixBusy(id);
    setStatus("Remixing winner DNA…");
    const r = await remixMedia(id);
    if (r.error) setStatus(r.error);
    else {
      setStatus(`Remix on the wall · ${r.items.length} new card(s)`);
      window.setTimeout(() => void pollAllPending(), 3000);
    }
    setRemixBusy(null);
  }

  async function onWeekPack() {
    if (!weekIntent.trim()) {
      setStatus("Type a week idea first — e.g. “Epic Tech jeep launch week”");
      return;
    }
    setWeekBusy(true);
    setStatus("Building Week Pack — plan + Mon→Sun slots…");
    const r = await runWeekPack(weekIntent.trim());
    if (r.error && !r.items.length) setStatus(r.error);
    else {
      setStatus(
        r.error
          ? `Week Pack mostly done · ${r.items.length} cards · ${r.error}`
          : `Week Pack live · ${r.items.length} cards on the wall (plan + slots)`,
      );
      window.setTimeout(() => void pollAllPending(), 3000);
      window.setTimeout(() => void pollAllPending(), 10000);
    }
    setWeekBusy(false);
  }

  async function onGenerate() {
    if (!prompt.trim() && !extras.trim()) {
      setStatus("Tell us what you want in the big box — even a few words work.");
      return;
    }
    setBusy(true);
    setEngineInfo("");
    setStatus(
      pipeline === "cascade"
        ? "Starting movie job… cards show up fast, video finishes in background."
        : pipeline === "ensemble"
          ? "Firing several brains at once… cards appear, then fill in."
          : pipeline === "director"
            ? "Building a full pack (picture + plan)…"
            : kindMeta?.modality === "video" || kindMeta?.modality === "audio"
              ? "Job started — card stays cooking until ready…"
              : "Making it now…",
    );

    const { items, error, engine } = await generateMedia({
      prompt: fullPromptPreview || prompt.trim(),
      kind,
      style,
      aspect,
      subject,
      count,
      quality,
      modelId: modelId || undefined,
      // Ensemble returns pending fast; single image can wait a bit
      wait: pipeline === "single" || pipeline === "director",
      pipeline,
    });

    if (error) setStatus(error);
    else {
      const pending = items.filter((i) => i.status === "pending").length;
      setStatus(
        pending
          ? `On the wall · ${items.length} card(s) · ${pending} still cooking (auto-updates)`
          : `Done! · ${items.length} new thing(s) on the wall →`,
      );
      if (engine) {
        setEngineInfo(
          [
            engine.version && `Engine ${engine.version}`,
            engine.pipeline,
            engine.modelId ||
              (Array.isArray(engine.models)
                ? `${engine.models.length} models`
                : ""),
            engine.ms != null ? `${engine.ms}ms` : "",
          ]
            .filter(Boolean)
            .join(" · "),
        );
      }
      // Nudge pending cards to fill soon
      if (pending) {
        window.setTimeout(() => void pollAllPending(), 3000);
        window.setTimeout(() => void pollAllPending(), 8000);
      }
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* HERO */}
      <section className="relative overflow-hidden rounded-2xl border border-orange-500/25 bg-gradient-to-br from-orange-950/55 via-[#0a0610] to-purple-950/45 p-4 sm:rounded-3xl sm:p-7">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#ff6b2c]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-10 h-48 w-48 rounded-full bg-purple-600/10 blur-3xl" />
        <div className="relative space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap gap-2">
                <Badge tone="warn">Epic Tech AI</Badge>
                <Badge tone="good">Ages 5 → 100</Badge>
                <Badge>Type → Make → Play</Badge>
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white sm:text-4xl md:text-5xl">
                Media <span className="brand-gradient-text">Studio</span>
              </h1>
              <p className="text-sm leading-relaxed text-zinc-300 sm:text-base md:text-lg">
                <strong className="text-white">Say what you want in normal words.</strong>{" "}
                Fill the form. Press the orange button. Your stuff shows up
                below (or on the right on big screens). Tap any{" "}
                <span className="font-bold text-orange-300">?</span> if you get
                stuck.
              </p>
            </div>
            <div className="scroll-x flex w-full max-w-full flex-nowrap gap-2 pb-1 lg:w-auto lg:flex-wrap">
              {(
                [
                  ["all", "All", "Show every picture, video, and sound you made here."],
                  ["video", "Videos", "Only movies (MP4)."],
                  ["audio", "Sounds", "Only music and voice."],
                  ["winners", "★ Favs", "Only pieces you starred."],
                ] as const
              ).map(([id, label, tip]) => (
                <HelpTip key={id} text={tip}>
                  <Button
                    variant={filter === id ? "secondary" : "ghost"}
                    onClick={() => setFilter(id)}
                    className="!min-h-[40px] shrink-0 !px-3 !text-xs sm:!text-sm"
                  >
                    {label}
                  </Button>
                </HelpTip>
              ))}
              <HelpTip text="Downloads finished videos from Pixio so you can play them here.">
                <Button
                  variant="secondary"
                  onClick={() => void onSyncPixio()}
                  disabled={syncing || !pixioConfigured}
                  className="!min-h-[40px] shrink-0 !px-3 !text-xs sm:!text-sm"
                >
                  {syncing
                    ? "Getting…"
                    : pendingCount
                      ? `Get (${pendingCount})`
                      : "Get files"}
                </Button>
              </HelpTip>
              <HelpTip text="Your permanent shelf of everything you ever made.">
                <Button
                  href="/library"
                  variant="ghost"
                  className="!min-h-[40px] shrink-0 !px-3 !text-xs sm:!text-sm"
                >
                  Library →
                </Button>
              </HelpTip>
            </div>
          </div>

          <EasySteps
            steps={[
              {
                n: "1",
                title: "Write your idea (left)",
                tip: "In the big box on the left — a blue jeep, a song, a cartoon hero… anything.",
              },
              {
                n: "2",
                title: "Pick picture / movie / music",
                tip: "Tap a big mode button, or pick a more specific type below.",
              },
              {
                n: "3",
                title: "Press MAKE IT",
                tip: "The big orange button. Videos take longer — that’s normal.",
              },
              {
                n: "4",
                title: "Play · star · glue",
                tip: "Results land on the right wall. Tick Glue me to join clips.",
              },
            ]}
          />
        </div>
      </section>

      {!pixioConfigured && (
        <Card className="border-amber-500/30 bg-amber-500/10 text-sm text-amber-100">
          Videos and sounds need Pixio connected. Pictures still work. If
          videos fail, ask someone to check the PIXIO key in settings.
        </Card>
      )}

      {/* BRAND KIT STRIP */}
      <Card className="border-orange-500/20 bg-gradient-to-r from-orange-950/30 to-black/40 !p-3 sm:!p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-white sm:text-base">
                Brand Kit
              </h2>
              <Badge tone={kit.locked ? "good" : "warn"}>
                {kit.locked ? "Locked" : "Off"}
              </Badge>
              {brandKitFilled(kit) ? (
                <Badge>{kit.brandName || "Named"}</Badge>
              ) : (
                <Badge tone="warn">Empty — fill it</Badge>
              )}
            </div>
            <p className="mt-1 truncate text-xs text-zinc-500">
              {kit.character || kit.tagline || kit.tone || kit.colors
                ? [kit.character, kit.tone, kit.colors].filter(Boolean).join(" · ")
                : "Set name, character, colors once — every make stays on-brand"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <HelpTip text="When ON, every Make / Remix / Week Pack injects your brand lock.">
              <Button
                variant={kit.locked ? "secondary" : "ghost"}
                onClick={() => updateBrandKit({ locked: !kit.locked })}
                className="!min-h-[40px] !text-xs sm:!text-sm"
              >
                {kit.locked ? "🔒 Lock ON" : "Lock OFF"}
              </Button>
            </HelpTip>
            <Button href="/brand" className="!min-h-[40px] !text-xs sm:!text-sm">
              Edit Brand Kit →
            </Button>
          </div>
        </div>
      </Card>

      {/* WEEK PACK */}
      <Card
        id="week-pack"
        className="scroll-mt-24 border-purple-500/25 bg-gradient-to-br from-purple-950/40 via-[#0a0610] to-orange-950/30 !p-4 sm:!p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-white sm:text-lg">
                Week Pack
              </h2>
              <Badge tone="sample">Beyond SOTA</Badge>
              <HelpDot text="One idea → Mon–Sun stack: hero still, thumb, feed, story, 15s+ film, music bed, hype VO. Brand Kit applied to every slot." />
            </div>
            <p className="text-xs text-zinc-400 sm:text-sm">
              One sentence. Full week of content. Not a single image.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-stretch">
          <Input
            value={weekIntent}
            onChange={(e) => setWeekIntent(e.target.value)}
            placeholder='e.g. "Epic Tech electric blue Jeep launch week"'
            className="!min-h-[48px] flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter") void onWeekPack();
            }}
          />
          <HelpTip text="Fires plan card + Mon–Sun makes. Videos/audio cook in the background.">
            <Button
              onClick={() => void onWeekPack()}
              disabled={weekBusy || !weekIntent.trim()}
              className="!min-h-[48px] shrink-0 sm:!px-6"
            >
              {weekBusy ? "Building week…" : "🚀 Drop week pack"}
            </Button>
          </HelpTip>
        </div>
        <p className="mt-2 text-[11px] text-zinc-600">
          Outputs: hero · thumb · feed · story · film · music · VO · plus a plan
          card in Library
        </p>
      </Card>

      {/* STITCH BAR */}
      <Card className="border-orange-500/20 bg-gradient-to-r from-orange-950/40 to-purple-950/30 !p-3 sm:!p-4">
        <div className="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-white sm:text-base">
                Glue videos together
              </h2>
              <HelpDot text="Check “Glue me” on videos on the wall, then press a glue button. We keep the original sound!" />
              <Badge>{selected.length} picked</Badge>
            </div>
            <p className="mt-1 max-w-2xl text-xs text-zinc-400 sm:text-sm">
              1) Tick <strong className="text-zinc-200">Glue me</strong> on each
              clip · 2) Press glue · Sound stays!
            </p>
          </div>
          <div className="scroll-x flex w-full max-w-full flex-nowrap gap-2 pb-1 lg:w-auto lg:flex-wrap">
            <HelpTip text="Put a checkmark on every finished video or picture.">
              <Button variant="ghost" onClick={selectAllReady} className="shrink-0 !text-xs sm:!text-sm">
                Pick all
              </Button>
            </HelpTip>
            <HelpTip text="Only pick your ★ favorites.">
              <Button variant="ghost" onClick={selectWinners} className="shrink-0 !text-xs sm:!text-sm">
                ★ Favs
              </Button>
            </HelpTip>
            <HelpTip text="Uncheck everything.">
              <Button variant="ghost" onClick={() => setSelected([])} className="shrink-0 !text-xs sm:!text-sm">
                Unpick
              </Button>
            </HelpTip>
            <HelpTip text="Smart glue: joins videos and can add music. Keeps original sound.">
              <Button
                variant="secondary"
                disabled={stitching || selected.length < 1}
                onClick={() => void onStitch("auto")}
                className="shrink-0 !text-xs sm:!text-sm"
              >
                {stitching ? "Gluing…" : "Glue!"}
              </Button>
            </HelpTip>
            <HelpTip text="Join 2 or more videos into one longer movie. Sound from each clip stays.">
              <Button
                variant="secondary"
                disabled={stitching || selected.length < 2}
                onClick={() => void onStitch("merge_videos")}
                className="shrink-0 !text-xs sm:!text-sm"
              >
                Join videos
              </Button>
            </HelpTip>
            <HelpTip text="Put a music/sound file under a video.">
              <Button
                variant="secondary"
                disabled={stitching || selected.length < 1}
                onClick={() => void onStitch("add_audio")}
                className="shrink-0 !text-xs sm:!text-sm"
              >
                Add music
              </Button>
            </HelpTip>
            <HelpTip text="Join videos first, then put music underneath.">
              <Button
                disabled={stitching || selected.length < 1}
                onClick={() => void onStitch("merge_then_audio")}
                className="shrink-0 !text-xs sm:!text-sm"
              >
                Join + music
              </Button>
            </HelpTip>
          </div>
        </div>
        {selected.length > 0 && (
          <ol className="mt-3 flex flex-wrap gap-2">
            {selected.map((id, i) => {
              const m = state.media.find((x) => x.id === id);
              return (
                <li
                  key={id}
                  className="rounded-full border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-zinc-300"
                >
                  {i + 1}. {m?.modality} · {(m?.title || id).slice(0, 32)}
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      {/* MAIN SPLIT — form first on mobile, side-by-side on large screens */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-12 lg:items-start">
        {/* ═══════ MAKE PANEL ═══════ */}
        <div className="order-1 space-y-4 lg:col-span-7 xl:col-span-7">
          <Card className="space-y-5 border-orange-500/30 bg-gradient-to-b from-orange-950/20 via-[#0c0812] to-[#0a0610] !p-4 sm:space-y-6 sm:!p-6 md:!p-7">
            {/* Section header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-orange-500/15 pb-3 sm:pb-4">
              <div className="min-w-0">
                <h2 className="text-lg font-black text-white sm:text-xl md:text-2xl">
                  Tell us what to make
                </h2>
                <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
                  Fill this form. Then press the orange button at the bottom.
                </p>
              </div>
              <Badge tone="warn">Step-by-step</Badge>
            </div>

            {/* QUICK MODES */}
            <div>
              <label className="mb-2 flex items-center text-sm font-bold text-zinc-200">
                1 · What kind of thing?
                <HelpDot text="One tap sets picture, movie, music, voice, logo, or thumbnail. You can fine-tune below." />
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                {QUICK_MODES.map((m) => (
                  <HelpTip key={m.id} text={m.tip} side="bottom">
                    <button
                      type="button"
                      onClick={() => applyQuickMode(m.id)}
                      className={`flex w-full flex-col items-center gap-1 rounded-2xl border px-2 py-3.5 text-center transition ${
                        quickMode === m.id
                          ? "border-orange-400/60 bg-gradient-to-b from-orange-500/25 to-orange-600/10 text-white shadow-[0_0_24px_rgba(255,107,44,0.25)]"
                          : "border-white/10 bg-black/40 text-zinc-400 hover:border-orange-400/30 hover:text-zinc-200"
                      }`}
                    >
                      <span className="text-2xl" aria-hidden>
                        {m.emoji}
                      </span>
                      <span className="text-sm font-black">{m.label}</span>
                      <span className="text-[10px] opacity-70">{m.blurb}</span>
                    </button>
                  </HelpTip>
                ))}
              </div>
            </div>

            {/* PROMPT — huge */}
            <div>
              <label className="mb-2 flex items-center text-sm font-bold text-zinc-200">
                2 · Describe it in normal words
                <HelpDot text="Write like you talk. “Blue jeep at night with neon rain.” Kids and grandparents both win here." />
              </label>
              <TextArea
                rows={6}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`Example:\nA shiny electric blue Jeep driving through neon rain at night…\n\nOr just: cute fox wearing headphones`}
                className="!min-h-[140px] !rounded-2xl !border-orange-500/25 !bg-black/50 !px-3 !py-3 !text-base !leading-relaxed sm:!min-h-[180px] sm:!px-4 sm:!py-4 sm:!text-lg"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-zinc-500">
                  {prompt.trim().length
                    ? `${prompt.trim().length} letters · looking good`
                    : "Empty is fine for a second — but we need words before MAKE IT"}
                </p>
                {prompt && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-zinc-500 underline-offset-2 hover:text-orange-300 hover:underline"
                    onClick={() => setPrompt("")}
                  >
                    Clear box
                  </button>
                )}
              </div>

              {/* Idea starters */}
              <div className="mt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Or tap an idea starter
                </p>
                <div className="scroll-x flex flex-nowrap gap-2 pb-1 sm:flex-wrap">
                  {IDEA_STARTERS.map((s) => (
                    <HelpTip key={s.label} text={`Fills the box: ${s.prompt.slice(0, 80)}…`}>
                      <button
                        type="button"
                        onClick={() => applyStarter(s)}
                        className="min-h-[40px] shrink-0 rounded-full border border-orange-400/30 bg-orange-500/10 px-3.5 py-2 text-xs font-bold text-orange-100 transition hover:border-orange-400/60 hover:bg-orange-500/20 active:scale-[0.98]"
                      >
                        {s.label}
                      </button>
                    </HelpTip>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional identity + extras — stack on phones */}
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 flex items-center text-sm font-bold text-zinc-200">
                  Same character?{" "}
                  <span className="ml-1 font-normal text-zinc-500">(optional)</span>
                  <HelpDot text="Type a name so every picture keeps the same person, car, or logo. Example: “Maya the fox” or “blue Jeep”." />
                </label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. blue Jeep, Maya the fox…"
                  className="!rounded-2xl !border-white/15 !px-4 !py-3.5 !text-base"
                />
              </div>
              <div>
                <label className="mb-2 flex items-center text-sm font-bold text-zinc-200">
                  Extra details{" "}
                  <span className="ml-1 font-normal text-zinc-500">(optional)</span>
                  <HelpDot text="Colors, mood, time of day, camera angle — anything else you forgot in the big box." />
                </label>
                <Input
                  value={extras}
                  onChange={(e) => setExtras(e.target.value)}
                  placeholder="e.g. golden hour, wet streets, no text…"
                  className="!rounded-2xl !border-white/15 !px-4 !py-3.5 !text-base"
                />
              </div>
            </div>

            {/* HOW TO MAKE */}
            <div>
              <label className="mb-2 flex items-center text-sm font-bold text-zinc-200">
                3 · How should we make it?
                <HelpDot text="Many tries = several options. Picture→Movie = best for video. One shot = simple. Full pack = picture + plan." />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {PIPELINES.map((p) => (
                  <HelpTip key={p.id} text={p.tip} side="bottom">
                    <button
                      type="button"
                      onClick={() => setPipeline(p.id)}
                      className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                        pipeline === p.id
                          ? "border-orange-400/55 bg-orange-500/15 text-white"
                          : "border-white/10 bg-black/35 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                      }`}
                    >
                      <span className="text-xl" aria-hidden>
                        {p.emoji}
                      </span>
                      <span>
                        <span className="block text-sm font-black">{p.label}</span>
                        <span className="mt-0.5 block text-xs opacity-75">
                          {p.blurb}
                        </span>
                      </span>
                    </button>
                  </HelpTip>
                ))}
              </div>
            </div>

            {/* DETAILED TYPE */}
            <div>
              <label className="mb-2 flex items-center text-sm font-bold text-zinc-200">
                4 · More specific type{" "}
                <span className="ml-1 font-normal text-zinc-500">(optional)</span>
                <HelpDot text="Already set by the big mode buttons. Change only if you want something more specific — logo, food, storyboard…" />
              </label>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {groups.map((g) => (
                  <HelpTip key={g} text={g === "All" ? "Show every type" : `Show only ${g} types`}>
                    <button
                      type="button"
                      onClick={() => setGroupFilter(g)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide transition ${
                        groupFilter === g
                          ? "bg-gradient-to-r from-[#ffc14a] to-[#ff6b2c] text-black shadow-[0_0_16px_rgba(255,107,44,0.35)]"
                          : "bg-white/5 text-zinc-500 hover:bg-white/10 hover:text-zinc-300"
                      }`}
                    >
                      {g}
                    </button>
                  </HelpTip>
                ))}
              </div>
              <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto overscroll-contain pr-1 sm:max-h-64 sm:grid-cols-3">
                {kindsShown.map((k) => (
                  <HelpTip key={k.id} text={k.blurb} side="bottom">
                    <button
                      type="button"
                      onClick={() => {
                        setKind(k.id);
                        const qm = QUICK_MODES.find((m) => m.kind === k.id);
                        if (qm) setQuickMode(qm.id);
                        else if (k.modality === "video") setQuickMode("movie");
                        else if (k.modality === "audio")
                          setQuickMode(k.id === "voice_tts" ? "voice" : "music");
                        else setQuickMode("pic");
                      }}
                      className={`w-full rounded-xl border px-3 py-3 text-left transition ${
                        kind === k.id
                          ? "border-orange-400/55 bg-orange-500/20 text-white"
                          : "border-white/8 bg-black/40 text-zinc-400 hover:border-white/15 hover:text-zinc-200"
                      }`}
                    >
                      <div className="text-sm font-bold leading-tight">{k.label}</div>
                      <div className="mt-1 line-clamp-2 text-[11px] opacity-70">
                        {k.blurb}
                      </div>
                    </button>
                  </HelpTip>
                ))}
              </div>
            </div>

            {/* LOOKS — big friendly cards */}
            <div>
              <label className="mb-2 flex items-center text-sm font-bold text-zinc-200">
                5 · Look, shape & quality
                <HelpDot text="Look = art style. Shape = square, wide TV, or tall phone. Quality = Fast / Nice / Best." />
              </label>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-black/35 p-3 sm:p-3.5">
                  <label className="mb-2 flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Look / style
                    <HelpDot text={STYLE_HELP[style] || "How the art should feel"} />
                  </label>
                  <select
                    className="min-h-[48px] w-full rounded-xl border border-white/10 bg-black/60 px-3 py-3 text-base text-white sm:text-sm"
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                  >
                    {STYLES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-xs text-zinc-500">
                    {STYLE_HELP[style] || ""}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5">
                  <label className="mb-2 flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Shape
                    <HelpDot text="Square for posts. Wide TV for YouTube. Tall phone for Stories / TikTok / Shorts." />
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ASPECTS.map((a) => (
                      <HelpTip key={a.id} text={a.hint}>
                        <button
                          type="button"
                          onClick={() => setAspect(a.id)}
                          className={`w-full rounded-xl border px-2 py-2.5 text-left text-xs transition ${
                            aspect === a.id
                              ? "border-orange-400/50 bg-orange-500/20 text-white"
                              : "border-white/8 bg-black/40 text-zinc-400 hover:border-white/15"
                          }`}
                        >
                          <span className="font-bold">{a.label}</span>
                          <span className="mt-0.5 block text-[10px] opacity-60">
                            {a.id}
                          </span>
                        </button>
                      </HelpTip>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5">
                  <label className="mb-2 flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Quality
                    <HelpDot text="Best looks amazing but slower. Fast is quicker for tests." />
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUALITY_TIERS.map((q) => (
                      <HelpTip key={q.id} text={q.blurb}>
                        <button
                          type="button"
                          onClick={() => setQuality(q.id)}
                          className={`w-full rounded-xl border px-2 py-3 text-center text-xs font-bold transition ${
                            quality === q.id
                              ? "border-orange-400/50 bg-orange-500/20 text-white"
                              : "border-white/8 bg-black/40 text-zinc-400 hover:border-white/15"
                          }`}
                        >
                          {q.label}
                          <span className="mt-1 block text-[10px] font-normal opacity-60">
                            {q.blurb}
                          </span>
                        </button>
                      </HelpTip>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5">
                  <label className="mb-2 flex items-center text-xs font-bold uppercase tracking-wider text-zinc-500">
                    How many versions
                    <HelpDot text="For “Many tries” or “One shot” — how many different versions to make (2–6)." />
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    className="mt-3 w-full accent-orange-500"
                    disabled={pipeline !== "ensemble" && pipeline !== "single"}
                  />
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className="font-bold text-orange-200">{count} versions</span>
                    <span className="text-xs text-zinc-500">
                      {pipeline === "ensemble" || pipeline === "single"
                        ? "Slide to change"
                        : "Used when Many tries / One shot"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Advanced model picker — collapsed */}
            {pixioConfigured && pixioModels.length > 0 && (
              <div className="rounded-2xl border border-white/8 bg-black/25">
                <div className="flex items-center gap-2 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex min-w-0 flex-1 items-center justify-between text-left text-sm font-semibold text-zinc-400 hover:text-zinc-200"
                  >
                    <span>Advanced · pick AI brain yourself</span>
                    <span className="ml-2 shrink-0 text-xs">
                      {showAdvanced ? "▲ hide" : "▼ show"}
                    </span>
                  </button>
                  <HelpDot text="Leave closed for Auto (recommended). Open only if you want a specific Maker model." />
                </div>
                {showAdvanced && (
                  <div className="border-t border-white/5 px-4 pb-4 pt-2">
                    <select
                      className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-3 text-sm text-white"
                      value={modelId}
                      onChange={(e) => setModelId(e.target.value)}
                    >
                      <option value="">Auto · best brain (recommended)</option>
                      {pixioModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name || m.id}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* LIVE SUMMARY — what you're about to make */}
            <div className="rounded-2xl border border-orange-400/25 bg-gradient-to-br from-orange-500/10 via-black/40 to-purple-500/10 p-4 sm:p-5">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-300/80">
                Before you press the button
              </p>
              <h3 className="mt-1 text-lg font-black text-white sm:text-xl">
                You&apos;re making:{" "}
                <span className="brand-gradient-text">
                  {kindMeta?.label || "Something cool"}
                </span>
              </h3>
              <ul className="mt-3 grid gap-1.5 text-sm text-zinc-300 sm:grid-cols-2">
                <li>
                  · Path:{" "}
                  <strong className="text-white">{pipelineMeta?.label}</strong>
                </li>
                <li>
                  · Shape:{" "}
                  <strong className="text-white">
                    {aspectMeta?.label} ({aspect})
                  </strong>
                </li>
                <li>
                  · Quality:{" "}
                  <strong className="text-white">{qualityMeta?.label}</strong>
                </li>
                <li>
                  · Look: <strong className="text-white">{style}</strong>
                </li>
                {subject.trim() && (
                  <li className="sm:col-span-2">
                    · Keep same:{" "}
                    <strong className="text-orange-200">{subject.trim()}</strong>
                  </li>
                )}
              </ul>
              {fullPromptPreview ? (
                <p className="mt-3 line-clamp-3 rounded-xl bg-black/40 px-3 py-2 text-sm leading-relaxed text-zinc-300">
                  “{fullPromptPreview}”
                </p>
              ) : (
                <p className="mt-3 text-sm text-amber-200/90">
                  Still need your idea in the big box above ↑
                </p>
              )}
            </div>

            {status && (
              <p
                className="rounded-xl border border-orange-400/20 bg-orange-500/10 px-4 py-3 text-sm font-semibold text-orange-100"
                role="status"
              >
                {status}
              </p>
            )}
            {engineInfo && (
              <p className="text-xs text-zinc-600">{engineInfo}</p>
            )}

            {/* GENERATE — form footer, normal flow on every screen */}
            <div className="space-y-2 border-t border-orange-500/20 pt-4 sm:pt-5">
              <HelpTip text="Press this to MAKE your media! Videos can take a few minutes. Then check the wall or Library.">
                <Button
                  className="brand-glow w-full !min-h-[56px] !rounded-2xl !px-4 !py-4 !text-lg !font-black tracking-wide touch-manipulation sm:!min-h-[64px] sm:!py-5 sm:!text-xl md:!text-2xl"
                  onClick={onGenerate}
                  disabled={busy || !fullPromptPreview}
                >
                  {busy
                    ? "Making it… please wait"
                    : `✨ MAKE ${kindMeta?.label?.toUpperCase() || "IT"}`}
                </Button>
              </HelpTip>
              <p className="text-center text-[11px] text-zinc-500 sm:text-xs">
                Button sits at the bottom of this form on every screen size
              </p>
            </div>
          </Card>
        </div>

        {/* ═══════ WALL — under form on phone, beside on large ═══════ */}
        <div className="order-2 lg:col-span-5 xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-black text-white sm:text-lg">
                Your wall
              </h2>
              <p className="text-xs text-zinc-500">
                New stuff lands here · tick Glue me to join clips
              </p>
            </div>
            <Badge>
              {wall.length} {wall.length === 1 ? "item" : "items"}
            </Badge>
          </div>

          {!wall.length && (
            <Card className="border-dashed border-orange-500/25 bg-gradient-to-b from-orange-500/5 to-purple-500/5 py-10 text-center sm:py-16">
              <p className="text-3xl sm:text-4xl" aria-hidden>
                ✨
              </p>
              <p className="mt-3 text-xl font-black text-white sm:text-2xl">
                Empty wall — for now
              </p>
              <p className="mx-auto mt-2 max-w-sm px-2 text-sm leading-relaxed text-zinc-400">
                Fill the form
                <span className="hidden lg:inline"> on the left</span>
                <span className="lg:hidden"> above</span>, press{" "}
                <strong className="text-orange-300">MAKE IT</strong>, and your
                media shows up here.
              </p>
              <p className="mt-4 text-xs text-zinc-600">
                Stuck? Tap an idea starter.
              </p>
            </Card>
          )}

          <div className="columns-1 gap-4 sm:columns-2 lg:columns-1 2xl:columns-2">
            {wall.map((m) => {
              const isSel = selected.includes(m.id);
              return (
                <div
                  key={m.id}
                  className={`mb-4 break-inside-avoid overflow-hidden rounded-2xl border shadow-lg shadow-black/40 ${
                    isSel
                      ? "border-cyan-400/60 bg-cyan-500/10 ring-1 ring-cyan-400/30"
                      : "border-white/10 bg-white/[0.03]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-2">
                    <HelpTip text="Check this to include this clip when you glue videos. Number = order.">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-300">
                        <input
                          type="checkbox"
                          checked={isSel}
                          onChange={() => toggleSelect(m.id)}
                          className="h-4 w-4 accent-orange-500"
                        />
                        Glue me
                        {isSel && (
                          <span className="text-orange-300">
                            #{selected.indexOf(m.id) + 1}
                          </span>
                        )}
                      </label>
                    </HelpTip>
                    {m.status === "pending" && (
                      <span className="animate-pulse text-xs font-bold text-amber-200">
                        cooking… auto-updates
                      </span>
                    )}
                    {m.status === "failed" && (
                      <span className="text-xs font-bold text-red-300">
                        failed
                      </span>
                    )}
                  </div>
                  <MediaPreview item={m} onOpen={() => setLightbox(m)} />
                  <div className="space-y-2 p-3">
                    <div className="line-clamp-2 text-sm font-semibold text-white">
                      {m.title}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge>{m.modality}</Badge>
                      {m.model && (
                        <Badge tone="good">
                          {m.model.replace(/^pixio\//, "").slice(0, 28)}
                        </Badge>
                      )}
                      {m.quality && <Badge tone="warn">{m.quality}</Badge>}
                      {m.winner && <Badge tone="warn">★</Badge>}
                    </div>
                    {m.notes && (
                      <p className="line-clamp-2 text-xs text-zinc-600">
                        {m.notes}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <HelpTip text="Save this as a favorite ★ so you can find it fast.">
                        <button
                          type="button"
                          className="min-h-[36px] rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold"
                          onClick={() => toggleWinner(m.id)}
                        >
                          {m.winner ? "Unstar" : "★ Love it"}
                        </button>
                      </HelpTip>
                      <HelpTip text="Make fresh variations with the same DNA + Brand Kit. Best on winners.">
                        <button
                          type="button"
                          className="min-h-[36px] rounded-lg bg-gradient-to-r from-orange-500/25 to-purple-500/25 px-2.5 py-1.5 text-xs font-bold text-orange-100"
                          disabled={remixBusy === m.id}
                          onClick={() => void onRemix(m.id)}
                        >
                          {remixBusy === m.id ? "Remix…" : "♻ Remix"}
                        </button>
                      </HelpTip>
                      {m.status === "pending" && m.generationId && (
                        <HelpTip text="Still cooking? Tap to check if it’s ready.">
                          <button
                            type="button"
                            className="min-h-[36px] rounded-lg bg-orange-500/20 px-2.5 py-1.5 text-xs font-bold text-orange-200"
                            onClick={() => void refreshPending(m.id)}
                          >
                            Check ready?
                          </button>
                        </HelpTip>
                      )}
                      {m.mediaUrl && (
                        <HelpTip text="Open the real file in a new tab.">
                          <a
                            href={m.mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] items-center rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold"
                          >
                            Open file
                          </a>
                        </HelpTip>
                      )}
                      {m.brandLocked && (
                        <Badge tone="good">Brand</Badge>
                      )}
                      {m.weekPackId && <Badge tone="sample">Week</Badge>}
                      {m.remixOf && <Badge>Remix</Badge>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/92 p-4 backdrop-blur-md"
          onClick={() => setLightbox(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-5xl overflow-auto rounded-2xl border border-white/10 bg-[#0a0b10] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex justify-between gap-3">
              <div>
                <h2 className="font-bold text-white">{lightbox.title}</h2>
                <p className="text-sm text-zinc-500">{lightbox.notes}</p>
              </div>
              <Button variant="ghost" onClick={() => setLightbox(null)}>
                Close
              </Button>
            </div>
            <MediaPreview item={lightbox} large />
            {lightbox.textBody && (
              <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-black/50 p-4 text-sm text-zinc-400">
                {lightbox.textBody}
              </pre>
            )}
            <details className="mt-3 text-sm text-zinc-600">
              <summary className="cursor-pointer">Full prompt used</summary>
              <p className="mt-2 whitespace-pre-wrap">{lightbox.fullPrompt}</p>
            </details>
          </div>
        </div>
      )}
    </div>
  );
}

function MediaPreview({
  item,
  onOpen,
  large,
}: {
  item: MediaItem;
  onOpen?: () => void;
  large?: boolean;
}) {
  if (item.modality === "video") {
    if (item.mediaUrl) {
      return (
        <video
          src={item.mediaUrl}
          controls
          className={large ? "mx-auto max-h-[70vh] w-full" : "w-full bg-black"}
          playsInline
          preload="metadata"
        />
      );
    }
    return (
      <div className="grid aspect-video place-items-center bg-gradient-to-br from-violet-950/50 to-black text-center">
        <div>
          <p className="text-sm font-bold text-cyan-200">Video cooking…</p>
          <p className="mt-1 max-w-[14rem] text-xs text-zinc-500">
            Finished on Pixio? Hit “Get finished files”
          </p>
        </div>
      </div>
    );
  }
  if (item.modality === "audio" && item.mediaUrl) {
    return (
      <div className={large ? "p-8" : "p-4"}>
        <div className="mb-3 text-center text-4xl opacity-40">♪</div>
        <audio src={item.mediaUrl} controls className="w-full" />
      </div>
    );
  }
  if (item.frames?.length) {
    return (
      <div className="grid grid-cols-2 gap-0.5 p-0.5">
        {item.frames.map((f, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={f.imageUrl}
            alt={f.label}
            className="aspect-square w-full object-cover"
            onClick={onOpen}
          />
        ))}
      </div>
    );
  }
  const src = item.imageUrl || item.mediaUrl;
  if (!src) {
    return (
      <div className="grid aspect-video place-items-center bg-black/40 text-sm text-zinc-600">
        {item.status === "pending" ? "Cooking…" : "No preview yet"}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={item.title}
      className={
        large
          ? "mx-auto max-h-[70vh] object-contain"
          : "w-full cursor-pointer object-cover"
      }
      onClick={onOpen}
    />
  );
}
