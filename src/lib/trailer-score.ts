/**
 * Live cinematic score — continuous Web Audio trailer bed.
 * Sustained pads (no dropouts), impacts, risers, sub heartbeat.
 * Created/resumed on a user gesture so browsers allow sound.
 */

export type ScoreHandle = {
  /** Must be called from a click/tap handler (user gesture). */
  start: () => Promise<void>;
  stop: () => void;
  hit: (kind?: "boom" | "rise" | "tick" | "whoosh") => void;
  setIntensity: (n: number) => void;
  /** Soften bed under voice-over (0–1, default 1). */
  setDuck: (amount: number) => void;
  isAlive: () => boolean;
};

export function createTrailerScore(): ScoreHandle | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;

  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let bedGain: GainNode | null = null;
  let fxGain: GainNode | null = null;
  let intensity = 1;
  let duck = 1;
  let timers: number[] = [];
  let alive = false;
  let bedNodes: AudioNode[] = [];

  const targetMaster = () =>
    Math.max(0.0001, (0.55 + intensity * 0.28) * duck);

  const applyMasterGain = (ramp = 0.15) => {
    if (!ctx || !master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(targetMaster(), ctx.currentTime, ramp);
  };

  /** Create + resume AudioContext synchronously from user gesture. */
  const ensure = async () => {
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);

      bedGain = ctx.createGain();
      bedGain.gain.value = 0.85;
      bedGain.connect(master);

      fxGain = ctx.createGain();
      fxGain.gain.value = 1;
      fxGain.connect(master);
    }
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        /* ignore */
      }
    }
    return ctx;
  };

  const envGain = (
    g: GainNode,
    t0: number,
    a: number,
    d: number,
    s: number,
    r: number,
    peak: number,
  ) => {
    if (!ctx) return;
    const now = t0;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), now + a);
    g.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, peak * s),
      now + a + d,
    );
    g.gain.exponentialRampToValueAtTime(0.0001, now + a + d + r);
  };

  /** Always-on layered pad — never dies mid-trailer. */
  const startSustainedBed = () => {
    if (!ctx || !bedGain) return;

    const layers: {
      freq: number;
      type: OscillatorType;
      gain: number;
      detune: number;
    }[] = [
      { freq: 48, type: "sine", gain: 0.22, detune: 0 },
      { freq: 55, type: "sine", gain: 0.16, detune: -6 },
      { freq: 82.5, type: "triangle", gain: 0.1, detune: 4 },
      { freq: 110, type: "sine", gain: 0.07, detune: -10 },
      { freq: 165, type: "sawtooth", gain: 0.028, detune: 3 },
      { freq: 220, type: "triangle", gain: 0.018, detune: -2 },
    ];

    for (const layer of layers) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      o.type = layer.type;
      o.frequency.value = layer.freq;
      o.detune.value = layer.detune;
      f.type = "lowpass";
      f.frequency.value = 280 + intensity * 900;
      f.Q.value = 0.55;
      g.gain.value = 0.0001;
      o.connect(f);
      f.connect(g);
      g.connect(bedGain);
      const t0 = ctx.currentTime;
      const peak = Math.max(0.0001, layer.gain * intensity);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 1.4);
      // Gentle pulse without fighting the base gain (constant + LFO)
      try {
        g.gain.setValueAtTime(peak, t0 + 1.45);
        g.gain.setValueCurveAtTime(
          Float32Array.from([
            peak,
            peak * 0.82,
            peak,
            peak * 0.9,
            peak,
          ]),
          t0 + 1.5,
          8,
        );
      } catch {
        /* setValueCurve may fail if duration overlaps — ignore */
      }

      o.start(t0);
      bedNodes.push(o, g, f);
    }
  };

  const subDrop = () => {
    if (!ctx || !fxGain || !alive) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(95, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(28, ctx.currentTime + 0.85);
    o.connect(g);
    g.connect(fxGain);
    envGain(g, ctx.currentTime, 0.008, 0.12, 0.35, 0.85, 0.62 * intensity);
    o.start();
    o.stop(ctx.currentTime + 1.15);
  };

  const impact = () => {
    if (!ctx || !fxGain || !alive) return;
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 160 + intensity * 380;
    f.Q.value = 0.55;
    const g = ctx.createGain();
    src.connect(f);
    f.connect(g);
    g.connect(fxGain);
    envGain(g, ctx.currentTime, 0.004, 0.05, 0.22, 0.32, 0.5 * intensity);
    src.start();
    subDrop();
  };

  const whoosh = () => {
    if (!ctx || !fxGain || !alive) return;
    const len = Math.floor(ctx.sampleRate * 0.95);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const e = i / len;
      data[i] =
        (Math.random() * 2 - 1) * Math.sin(e * Math.PI) * (0.25 + 0.75 * e);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.setValueAtTime(180, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(4500, ctx.currentTime + 0.75);
    const g = ctx.createGain();
    src.connect(f);
    f.connect(g);
    g.connect(fxGain);
    envGain(g, ctx.currentTime, 0.04, 0.18, 0.4, 0.45, 0.28 * intensity);
    src.start();
  };

  const rise = () => {
    if (!ctx || !fxGain || !alive) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(70, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(480, ctx.currentTime + 2.4);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(180, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(5200, ctx.currentTime + 2.4);
    o.connect(f);
    f.connect(g);
    g.connect(fxGain);
    envGain(g, ctx.currentTime, 0.35, 1.1, 0.55, 0.9, 0.16 * intensity);
    o.start();
    o.stop(ctx.currentTime + 2.9);
  };

  const tick = () => {
    if (!ctx || !fxGain || !alive) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = 880 + Math.random() * 220;
    o.connect(g);
    g.connect(fxGain);
    envGain(g, ctx.currentTime, 0.001, 0.015, 0.1, 0.04, 0.055 * intensity);
    o.start();
    o.stop(ctx.currentTime + 0.07);
  };

  return {
    async start() {
      await ensure();
      if (!ctx || !master || alive) return;
      alive = true;

      const t0 = ctx.currentTime;
      master.gain.cancelScheduledValues(t0);
      master.gain.setValueAtTime(0.0001, t0);
      master.gain.exponentialRampToValueAtTime(targetMaster(), t0 + 0.9);

      startSustainedBed();

      // Opening hit
      timers.push(
        window.setTimeout(() => {
          if (!alive) return;
          impact();
          whoosh();
        }, 120),
      );

      // Heartbeat sub
      const heartbeat = () => {
        if (!alive) return;
        subDrop();
        timers.push(
          window.setTimeout(heartbeat, 3600 + Math.random() * 500),
        );
      };
      timers.push(window.setTimeout(heartbeat, 1400));
    },
    stop() {
      alive = false;
      timers.forEach((id) => clearTimeout(id));
      timers = [];
      if (ctx && master) {
        const t0 = ctx.currentTime;
        try {
          master.gain.cancelScheduledValues(t0);
          master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t0);
          master.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
        } catch {
          /* ignore */
        }
      }
      // Tear down bed oscillators
      for (const n of bedNodes) {
        try {
          if ("stop" in n && typeof (n as OscillatorNode).stop === "function") {
            (n as OscillatorNode).stop();
          }
          n.disconnect();
        } catch {
          /* ignore */
        }
      }
      bedNodes = [];
      window.setTimeout(() => {
        void ctx?.close().catch(() => undefined);
        ctx = null;
        master = null;
        bedGain = null;
        fxGain = null;
      }, 450);
    },
    hit(kind = "boom") {
      if (!alive) return;
      void ensure().then(() => {
        if (!alive) return;
        if (kind === "boom") impact();
        else if (kind === "rise") rise();
        else if (kind === "whoosh") whoosh();
        else tick();
      });
    },
    setIntensity(n: number) {
      intensity = Math.max(0.25, Math.min(1.65, n));
      applyMasterGain(0.2);
    },
    setDuck(amount: number) {
      // Soft bed under spoken VO — allow near-silent duck (0.05–1)
      duck = Math.max(0.05, Math.min(1, amount));
      applyMasterGain(0.12);
    },
    isAlive: () => alive,
  };
}
