"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useHabitat } from "@/lib/store";
import { createApexEngine, type ApexHandle } from "@/lib/apex-engine";
import { createTrailerScore, type ScoreHandle } from "@/lib/trailer-score";
import {
  INTRO_BEATS,
  INTRO_CHIPS,
  INTRO_WARM,
  NARRATION_VERSION,
} from "@/lib/narration-script";

const PROMO_CACHE_KEY = "epic-os-promo-url-v1";
const NARRATION_CACHE_KEY = `epic-os-narration-url-${NARRATION_VERSION}`;
const DURATION = 30;
/** Bundled spoken VO (MiniMax Speech HD) — primary on every deploy */
const VO_STATIC = "/audio/intro-vo.mp3";
/** Optional live stream if host has Pixio / user BYOK */
const VO_STREAM = "/api/media/narration/stream";

export function StudioIntro({ onDone }: { onDone: () => void }) {
  const { pixioConfigured } = useHabitat();
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ApexHandle | null>(null);
  const scoreRef = useRef<ScoreHandle | null>(null);
  const voRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [t, setT] = useState(0);
  const [canSkip, setCanSkip] = useState(false);
  const [warmMsg, setWarmMsg] = useState("Tap to start the trailer…");
  const [promoUrl, setPromoUrl] = useState<string | null>(null);
  const [narrationReady, setNarrationReady] = useState(false);
  const [voStatus, setVoStatus] = useState<
    "idle" | "loading" | "ready" | "playing" | "failed"
  >("idle");
  const [videoReady, setVideoReady] = useState(false);
  const [glOk, setGlOk] = useState(true);
  const [needTap, setNeedTap] = useState(true);
  const [armed, setArmed] = useState(false);
  const [audioError, setAudioError] = useState("");

  const doneRef = useRef(false);
  const startRef = useRef(0);
  const rafRef = useRef(0);
  const hitBeats = useRef<Set<number>>(new Set());
  const audioOn = useRef(false);
  const voStarted = useRef(false);
  const clockRunning = useRef(false);
  const ambientRaf = useRef(0);

  const teardownAudio = useCallback(() => {
    scoreRef.current?.stop();
    scoreRef.current = null;
    try {
      const a = voRef.current;
      if (a) {
        a.pause();
        a.removeAttribute("src");
        a.load();
      }
    } catch {
      /* ignore */
    }
  }, []);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    clockRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    cancelAnimationFrame(ambientRaf.current);
    scoreRef.current?.hit("boom");
    teardownAudio();
    engineRef.current?.destroy();
    engineRef.current = null;
    onDoneRef.current();
  }, [teardownAudio]);

  // GPU engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const eng = createApexEngine(canvas);
    if (!eng) {
      setGlOk(false);
      return;
    }
    engineRef.current = eng;
    return () => {
      eng.destroy();
      engineRef.current = null;
    };
  }, []);

  // Ambient idle motion before tap (no trailer clock)
  useEffect(() => {
    if (armed) return;
    let alive = true;
    const loop = (now: number) => {
      if (!alive || audioOn.current) return;
      const phase = now / 1000;
      engineRef.current?.setBeat(0);
      engineRef.current?.setIntensity(0.7 + Math.sin(phase * 0.6) * 0.15);
      engineRef.current?.setPhase(phase * 0.25);
      setT(0);
      ambientRaf.current = requestAnimationFrame(loop);
    };
    ambientRaf.current = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(ambientRaf.current);
    };
  }, [armed]);

  // Spoken VO: static bundled MP3 first (works on every host), then optional live forge
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setVoStatus((s) => (s === "ready" || s === "playing" ? s : "loading"));
      try {
        // 1) Bundled spoken narration — always available
        const head = await fetch(VO_STATIC, { method: "HEAD" });
        if (!cancelled && head.ok) {
          const a = voRef.current;
          if (a) {
            a.preload = "auto";
            a.src = VO_STATIC;
            a.load();
          }
          setNarrationReady(true);
          setVoStatus("ready");
          // background: warm server narration if keys exist (optional refresh)
          void (async () => {
            try {
              const { apiFetch } = await import("@/lib/user-keys");
              await apiFetch("/api/media/narration", { method: "POST" });
            } catch {
              /* optional */
            }
          })();
          return;
        }

        // 2) Live Pixio VO via host or BYOK
        const { apiFetch } = await import("@/lib/user-keys");
        let j: { url?: string; generationId?: string } = {};
        const hit = await apiFetch("/api/media/narration");
        j = await hit.json();
        if (!j.url) {
          const res = await apiFetch("/api/media/narration", { method: "POST" });
          j = await res.json();
          if (j.generationId && !j.url) {
            for (let i = 0; i < 30; i++) {
              await new Promise((r) => setTimeout(r, 3000));
              if (cancelled) return;
              const st = await apiFetch(
                `/api/pixio/status?id=${encodeURIComponent(j.generationId)}`,
              );
              const sj = await st.json();
              if (sj.outputUrl) {
                j.url = sj.outputUrl;
                break;
              }
              if (sj.status === "failed" || sj.status === "error") break;
            }
          }
        }

        if (cancelled) return;

        if (j.url) {
          try {
            localStorage.setItem(NARRATION_CACHE_KEY, j.url);
          } catch {
            /* ignore */
          }
          const a = voRef.current;
          if (a) {
            a.preload = "auto";
            a.src = VO_STREAM;
            a.load();
          }
          setNarrationReady(true);
          setVoStatus("ready");
          return;
        }
        setVoStatus("failed");
      } catch {
        // Still try static path
        if (!cancelled) {
          const a = voRef.current;
          if (a) {
            a.src = VO_STATIC;
            a.load();
            setNarrationReady(true);
            setVoStatus("ready");
          } else setVoStatus("failed");
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  // Promo underlay — use cache; only forge if missing (don’t spam Pixio every refresh)
  useEffect(() => {
    try {
      const cached = localStorage.getItem(PROMO_CACHE_KEY);
      if (cached?.startsWith("http")) {
        setPromoUrl(cached);
        return;
      }
    } catch {
      /* ignore */
    }

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/media/promo", { method: "POST" });
          const data = await res.json();
          if (data.url) {
            localStorage.setItem(PROMO_CACHE_KEY, data.url);
            setPromoUrl(data.url);
          } else if (data.generationId) {
            for (let i = 0; i < 18; i++) {
              await new Promise((r) => setTimeout(r, 5000));
              const st = await fetch(
                `/api/pixio/status?id=${encodeURIComponent(data.generationId)}`,
              );
              const j = await st.json();
              if (j.outputUrl) {
                localStorage.setItem(PROMO_CACHE_KEY, j.outputUrl);
                setPromoUrl(j.outputUrl);
                break;
              }
            }
          }
        } catch {
          /* silent */
        }
      })();
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  const playVo = useCallback(async () => {
    const a = voRef.current;
    if (!a || voStarted.current) return;
    voStarted.current = true;

    const tryPlay = async (src: string) => {
      a.pause();
      a.currentTime = 0;
      a.src = src;
      a.volume = 1;
      a.muted = false;
      a.load();
      // Wait until enough data so play doesn't reject silently
      await new Promise<void>((resolve, reject) => {
        const ok = () => {
          a.removeEventListener("canplaythrough", ok);
          a.removeEventListener("error", bad);
          resolve();
        };
        const bad = () => {
          a.removeEventListener("canplaythrough", ok);
          a.removeEventListener("error", bad);
          reject(new Error("load failed"));
        };
        if (a.readyState >= 3) resolve();
        else {
          a.addEventListener("canplaythrough", ok, { once: true });
          a.addEventListener("error", bad, { once: true });
          // safety timeout — try play anyway
          window.setTimeout(() => {
            a.removeEventListener("canplaythrough", ok);
            a.removeEventListener("error", bad);
            resolve();
          }, 2500);
        }
      });
      await a.play();
    };

    // Duck trailer bed hard under SPOKEN VO (primary experience)
    scoreRef.current?.setDuck(0.1);
    a.onended = () => {
      scoreRef.current?.setDuck(0.55);
    };
    a.onerror = () => {
      /* try next source */
    };

    const sources = [
      VO_STATIC,
      VO_STREAM,
      (() => {
        try {
          return localStorage.getItem(NARRATION_CACHE_KEY) || "";
        } catch {
          return "";
        }
      })(),
    ].filter(Boolean);

    for (const src of sources) {
      try {
        await tryPlay(src);
        setVoStatus("playing");
        setWarmMsg("Spoken voice-over live");
        return;
      } catch {
        /* next */
      }
    }

    voStarted.current = false;
    setVoStatus("failed");
    setAudioError("Spoken VO blocked — allow sound, then tap again");
    scoreRef.current?.setDuck(0.7);
  }, []);

  const startClock = useCallback(() => {
    if (clockRunning.current) return;
    clockRunning.current = true;
    doneRef.current = false;
    hitBeats.current = new Set();
    startRef.current = performance.now();
    setCanSkip(false);
    setWarmMsg(INTRO_WARM[0].m);

    const tick = () => {
      if (!clockRunning.current || doneRef.current) return;
      const elapsed = (performance.now() - startRef.current) / 1000;
      setT(Math.min(DURATION, elapsed));
      if (elapsed >= 4) setCanSkip(true);

      const beat =
        [...INTRO_BEATS].reverse().find((b) => elapsed >= b.t) || INTRO_BEATS[0];
      engineRef.current?.setBeat(beat.t);
      engineRef.current?.setIntensity(beat.intensity);
      engineRef.current?.setPhase(elapsed * 0.4 + beat.intensity);

      const warm =
        [...INTRO_WARM].reverse().find((w) => elapsed >= w.t)?.m ||
        INTRO_WARM[0].m;
      setWarmMsg(warm);

      for (let i = 0; i < INTRO_BEATS.length; i++) {
        if (!hitBeats.current.has(i) && elapsed >= INTRO_BEATS[i].t) {
          hitBeats.current.add(i);
          if (INTRO_BEATS[i].hit) scoreRef.current?.hit(INTRO_BEATS[i].hit);
          scoreRef.current?.setIntensity(INTRO_BEATS[i].intensity);
        }
      }

      if (elapsed >= DURATION) {
        setWarmMsg("Studio is hot. Create.");
        finish();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [finish]);

  const armAudio = useCallback(() => {
    if (audioOn.current) return;
    audioOn.current = true;
    setNeedTap(false);
    setArmed(true);
    setAudioError("");
    cancelAnimationFrame(ambientRaf.current);

    // 1) Create score inside user gesture (required by browsers)
    const score = createTrailerScore();
    scoreRef.current = score;

    // 2) SPOKEN VO first (primary), soft score bed underneath
    void (async () => {
      try {
        await score?.start();
        // Start already ducked — VO is the star, score is bed only
        score?.setDuck(0.1);
      } catch {
        setAudioError("Audio blocked — tap again or check browser sound");
      }
      // Always attempt bundled spoken VO (primary) — even if HEAD still loading
      await playVo();
      // Soft tick after VO has a chance to start (never blast boom over first word)
      window.setTimeout(() => score?.hit("tick"), 500);
    })();

    const v = videoRef.current;
    if (v) {
      v.muted = true;
      void v.play().catch(() => undefined);
    }

    startClock();
  }, [playVo, startClock]);

  // If VO finishes forging after arm, fire it
  useEffect(() => {
    if (armed && narrationReady && audioOn.current && !voStarted.current) {
      void playVo();
    }
  }, [armed, narrationReady, playVo]);

  // Unmount only — do NOT depend on finish/onDone (that was killing audio)
  useEffect(() => {
    return () => {
      clockRunning.current = false;
      cancelAnimationFrame(rafRef.current);
      cancelAnimationFrame(ambientRaf.current);
      teardownAudio();
    };
  }, [teardownAudio]);

  useEffect(() => {
    if (!promoUrl || !videoRef.current) return;
    const v = videoRef.current;
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    void v
      .play()
      .then(() => setVideoReady(true))
      .catch(() => setVideoReady(false));
  }, [promoUrl]);

  const beat =
    [...INTRO_BEATS].reverse().find((b) => t >= b.t) || INTRO_BEATS[0];
  const progress = armed ? Math.min(100, (t / DURATION) * 100) : 0;
  const flash = Math.sin((armed ? t : 0) * 4.2 + 0.5) * 0.5 + 0.5;
  const titleScale = 1 + flash * 0.04 * beat.intensity;

  const soundLine = (() => {
    if (!armed) return "Tap for spoken voice-over (HD) under a soft score bed";
    if (voStatus === "playing")
      return "Spoken VO live · score ducked underneath";
    if (voStatus === "loading") return "Loading spoken intro…";
    if (voStatus === "ready") return "Spoken VO ready";
    if (voStatus === "failed")
      return "VO blocked by browser — tap again with sound on";
    return "Arming audio…";
  })();

  return (
    <div
      className="fixed inset-0 z-[9999] flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#050208] text-[#f5f0e8] safe-pad"
      role="dialog"
      aria-modal
      aria-label="Epic OS Media Studio 30 second cinematic intro"
      onPointerDown={(e) => {
        // Don’t steal clicks from Enter studio
        if ((e.target as HTMLElement).closest("[data-intro-skip]")) return;
        armAudio();
      }}
    >
      {/* Hidden SPOKEN VO — bundled MP3 primary, not the synthetic score */}
      <audio
        ref={voRef}
        preload="auto"
        playsInline
        src={VO_STATIC}
        className="hidden"
      />

      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        style={{ width: "100%", height: "100%" }}
      />

      {promoUrl && (
        <video
          ref={videoRef}
          src={promoUrl}
          className={`absolute inset-0 h-full w-full object-cover mix-blend-screen transition-opacity duration-1000 ${
            videoReady ? "opacity-24" : "opacity-0"
          }`}
          muted
          playsInline
          autoPlay
          loop
          onCanPlay={() => {
            setVideoReady(true);
            void videoRef.current?.play().catch(() => undefined);
          }}
        />
      )}

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_8%,rgba(0,0,0,0.7)_100%)]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(transparent 50%, rgba(0,0,0,0.45) 50%)",
          backgroundSize: "100% 2px",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: 0.04 + flash * 0.08 * beat.intensity,
          background:
            "radial-gradient(circle at 50% 40%, rgba(255,107,44,0.55), transparent 55%)",
        }}
      />

      <div className="pointer-events-none absolute left-3 top-[max(0.75rem,var(--safe-top))] h-8 w-8 border-l-2 border-t-2 border-orange-400/70 sm:left-5 sm:top-5 sm:h-12 sm:w-12" />
      <div className="pointer-events-none absolute right-3 top-[max(0.75rem,var(--safe-top))] h-8 w-8 border-r-2 border-t-2 border-orange-400/70 sm:right-5 sm:top-5 sm:h-12 sm:w-12" />
      <div className="pointer-events-none absolute bottom-[max(0.75rem,var(--safe-bottom))] left-3 h-8 w-8 border-b-2 border-l-2 border-orange-400/70 sm:bottom-5 sm:left-5 sm:h-12 sm:w-12" />
      <div className="pointer-events-none absolute bottom-[max(0.75rem,var(--safe-bottom))] right-3 h-8 w-8 border-b-2 border-r-2 border-orange-400/70 sm:bottom-5 sm:right-5 sm:h-12 sm:w-12" />

      {needTap && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              armAudio();
            }}
            className="max-w-[min(100%,22rem)] animate-pulse rounded-full border border-orange-400/80 bg-gradient-to-r from-orange-600/50 to-purple-600/50 px-6 py-4 text-center text-xs font-black uppercase tracking-[0.15em] text-orange-50 shadow-[0_0_60px_rgba(255,107,44,0.55)] backdrop-blur-md touch-manipulation sm:px-10 sm:py-5 sm:text-sm sm:tracking-[0.22em]"
          >
            ▶ Tap for spoken intro
          </button>
        </div>
      )}

      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-6 text-center sm:px-6">
        <div className="mb-4 flex items-center gap-2 sm:mb-6 sm:gap-3">
          <span
            className="brand-glow grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#ffc14a] via-[#ff6b2c] to-[#9b7bb8] text-2xl font-black text-black sm:h-16 sm:w-16 sm:text-3xl"
            style={{ transform: `scale(${1 + flash * 0.08})` }}
          >
            E
          </span>
          <div className="min-w-0 text-left">
            <div className="text-[9px] font-black uppercase tracking-[0.2em] text-orange-300 sm:text-[10px] sm:tracking-[0.35em]">
              Apex · WebGL2 · HD VO
            </div>
            <div className="text-xs font-semibold text-zinc-400 sm:text-sm">
              Epic OS · 30s trailer
            </div>
          </div>
        </div>

        {!glOk && (
          <p className="mb-2 text-xs text-amber-200">GPU fallback mode</p>
        )}

        <h1
          key={armed ? beat.title : "WAIT"}
          className="max-w-5xl px-1 text-3xl font-black tracking-tight sm:text-5xl md:text-7xl lg:text-8xl"
          style={{
            animation: "fadeUp 0.45s ease-out",
            transform: `scale(${titleScale})`,
            textShadow: `0 0 ${48 + beat.intensity * 60}px rgba(255,107,44,${0.45 + beat.intensity * 0.28}), 0 0 120px rgba(155,123,184,0.35)`,
          }}
        >
          <span className="brand-gradient-text">
            {armed ? beat.title : "EPIC OS"}
          </span>
        </h1>
        <p
          key={armed ? beat.line : "wait-line"}
          className="mt-3 max-w-2xl px-1 text-base font-semibold text-zinc-100 sm:mt-5 sm:text-xl md:text-2xl"
          style={{
            animation: "fadeUp 0.55s ease-out",
            textShadow: "0 0 24px rgba(255,140,60,0.25)",
          }}
        >
          {armed
            ? beat.line
            : "Press play — human HD voice speaks the trailer"}
        </p>

        <div className="mt-6 flex max-w-full flex-wrap justify-center gap-1.5 sm:mt-10 sm:gap-2">
          {INTRO_CHIPS.map((f, i) => (
            <span
              key={f}
              className="rounded-full border border-orange-400/45 bg-black/55 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-orange-50/95 backdrop-blur-sm transition-all duration-700 sm:px-3 sm:py-1.5 sm:text-[10px]"
              style={{
                opacity: !armed ? 0.35 : t > i * 2.6 ? 1 : 0.15,
                transform:
                  !armed || t > i * 2.6
                    ? "scale(1) translateY(0)"
                    : "scale(0.9) translateY(6px)",
                boxShadow:
                  armed && t > i * 2.6
                    ? "0 0 18px rgba(255,107,44,0.25)"
                    : "none",
              }}
            >
              {f}
            </span>
          ))}
        </div>

        <div className="mt-8 w-full max-w-xl sm:mt-12">
          <div className="mb-2 flex justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-500 sm:text-[11px] sm:tracking-[0.15em]">
            <span className="min-w-0 truncate text-orange-200/80">
              {armed ? warmMsg : "Waiting for you to press play…"}
            </span>
            <span className="shrink-0 tabular-nums text-orange-100">
              {armed ? `${Math.ceil(Math.max(0, DURATION - t))}s` : "30s"}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/10 sm:h-2.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#ffc14a] via-[#ff6b2c] to-[#ff3d00] transition-[width] duration-150"
              style={{
                width: `${progress}%`,
                boxShadow: "0 0 32px rgba(255,107,44,0.85)",
              }}
            />
          </div>
          <p className="mt-2 px-1 text-center text-[10px] font-medium text-zinc-400 sm:mt-3 sm:text-[11px]">
            {soundLine}
            {pixioConfigured ? " · Maker hot" : ""}
            {voStatus === "playing" ? " · VO on" : ""}
            {audioError ? ` · ${audioError}` : ""}
          </p>
        </div>

        {canSkip && armed && (
          <button
            type="button"
            data-intro-skip
            onClick={(e) => {
              e.stopPropagation();
              finish();
            }}
            className="mt-6 min-h-[48px] rounded-full border border-orange-400/55 bg-orange-500/25 px-6 py-3 text-xs font-black uppercase tracking-[0.15em] text-orange-50 transition hover:bg-orange-500/40 hover:shadow-[0_0_30px_rgba(255,107,44,0.4)] touch-manipulation sm:mt-10 sm:px-8 sm:tracking-[0.2em]"
          >
            Enter studio →
          </button>
        )}
      </div>

      <div className="relative z-10 shrink-0 border-t border-white/5 px-3 py-2 text-center text-[9px] tracking-wide text-zinc-500 sm:px-4 sm:py-3 sm:text-[10px]">
        Apex · soundtrack · HD VO · Epic Tech AI · @Sm0ken42O
      </div>
    </div>
  );
}

export function StudioIntroGate({ children }: { children: React.ReactNode }) {
  const { ready } = useHabitat();
  const pathname = usePathname() || "";
  const skipIntro =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/aup") ||
    pathname.startsWith("/settings");
  const legalShell =
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/aup");
  const [show, setShow] = useState(() => !skipIntro);
  const loadId = useRef(
    typeof performance !== "undefined" ? String(performance.now()) : "load",
  );
  const handleDone = useCallback(() => setShow(false), []);

  useEffect(() => {
    if (skipIntro) setShow(false);
  }, [skipIntro]);

  // Legal / settings / admin: never block on habitat or show dark “soundtrack” splash
  if (!ready && !skipIntro) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#050208] text-zinc-500">
        <div className="text-center">
          <div className="mx-auto mb-3 h-14 w-14 animate-pulse rounded-2xl bg-gradient-to-br from-[#ffc14a] via-[#ff6b2c] to-[#9b7bb8]" />
          <p className="text-sm font-semibold tracking-wide">
            Apex ignition · loading spoken intro…
          </p>
        </div>
      </div>
    );
  }

  if (!ready && skipIntro) {
    return (
      <div
        className={
          legalShell
            ? "grid min-h-screen place-items-center bg-white text-zinc-500"
            : "grid min-h-screen place-items-center bg-[#050208] text-zinc-500"
        }
      >
        <p className="text-sm font-medium">Loading…</p>
      </div>
    );
  }

  return (
    <>
      {show && !skipIntro && (
        <StudioIntro key={loadId.current} onDone={handleDone} />
      )}
      <div
        className={
          show && !skipIntro
            ? "pointer-events-none h-0 overflow-hidden opacity-0"
            : "opacity-100"
        }
      >
        {children}
      </div>
    </>
  );
}
