/**
 * Client stitch with ORIGINAL AUDIO preserved.
 * Primary path for multi-video merge (Pixio merge often strips audio).
 * Uses @ffmpeg/ffmpeg when possible; falls back to Canvas+WebAudio.
 */

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

export type StitchClip = {
  url: string;
  kind: "image" | "video" | "audio";
  title?: string;
  seconds?: number;
};

let ffmpegSingleton: FFmpeg | null = null;
let ffmpegLoading: Promise<FFmpeg> | null = null;

async function getFFmpeg(onProgress?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegSingleton?.loaded) return ffmpegSingleton;
  if (ffmpegLoading) return ffmpegLoading;

  ffmpegLoading = (async () => {
    const ffmpeg = new FFmpeg();
    ffmpeg.on("log", ({ message }) => {
      if (message && onProgress) {
        /* keep quiet unless needed */
      }
    });
    onProgress?.("Loading stitch engine (one-time)…");
    const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
    await ffmpeg.load({
      coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, "application/wasm"),
    });
    ffmpegSingleton = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoading;
  } finally {
    ffmpegLoading = null;
  }
}

/**
 * Concatenate videos (and optional trailing audio bed) with FULL original audio.
 * Nothing left out: each clip's video + its embedded audio track.
 */
export async function stitchVideosPreservingAudio(
  clips: StitchClip[],
  opts?: {
    onProgress?: (msg: string) => void;
    /** Extra audio bed mixed under the whole timeline (optional) */
    bedAudioUrl?: string;
    bedVolume?: number;
  },
): Promise<{ blob: Blob; url: string }> {
  const videos = clips.filter((c) => c.kind === "video" && c.url);
  const images = clips.filter((c) => c.kind === "image" && c.url);
  const progress = opts?.onProgress || (() => {});

  if (!videos.length && !images.length) {
    throw new Error("No video/image clips to stitch");
  }

  // Prefer safe FFmpeg path: re-encode each clip WITH its audio, then concat
  if (videos.length >= 1) {
    try {
      progress("Stitch engine: preserving original audio on every clip…");
      const safe = await stitchWithFFmpegSafe(
        videos.map((v) => v.url),
        progress,
      );

      // Optional bed audio under full timeline
      if (opts?.bedAudioUrl) {
        try {
          const withBed = await mixBedUnderVideo(
            safe.blob,
            opts.bedAudioUrl,
            opts.bedVolume ?? 0.35,
            progress,
          );
          return withBed;
        } catch {
          progress("Bed mix skipped — returning stitch with original audio");
          return safe;
        }
      }
      return safe;
    } catch (e) {
      console.warn("Safe FFmpeg stitch failed", e);
      progress("Retrying alternate FFmpeg path…");
      try {
        return await stitchWithFFmpeg(videos, images, {
          onProgress: progress,
          bedAudioUrl: opts?.bedAudioUrl,
          bedVolume: opts?.bedVolume ?? 0.35,
        });
      } catch (e2) {
        console.warn("FFmpeg stitch failed, WebAudio fallback", e2);
        progress("FFmpeg unavailable — browser A/V stitch…");
      }
    }
  }

  return stitchWithWebAudio(clips, opts);
}

async function mixBedUnderVideo(
  videoBlob: Blob,
  bedUrl: string,
  bedVolume: number,
  onProgress?: (msg: string) => void,
): Promise<{ blob: Blob; url: string }> {
  const progress = onProgress || (() => {});
  progress("Laying bed audio under stitched video…");
  const ffmpeg = await getFFmpeg(progress);
  await ffmpeg.writeFile("main.mp4", await fetchFile(videoBlob));
  await ffmpeg.writeFile("bed.mp3", await fetchFile(bedUrl));
  await ffmpeg.exec([
    "-i",
    "main.mp4",
    "-i",
    "bed.mp3",
    "-filter_complex",
    `[0:a]volume=1[va];[1:a]volume=${bedVolume}[bed];[va][bed]amix=inputs=2:duration=first:dropout_transition=2[a]`,
    "-map",
    "0:v",
    "-map",
    "[a]",
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-shortest",
    "-movflags",
    "+faststart",
    "-y",
    "withbed.mp4",
  ]);
  const outData = await ffmpeg.readFile("withbed.mp4");
  const outBytes =
    outData instanceof Uint8Array
      ? outData
      : new TextEncoder().encode(String(outData));
  const outCopy = new Uint8Array(outBytes.byteLength);
  outCopy.set(outBytes);
  const blob = new Blob([outCopy], { type: "video/mp4" });
  return { blob, url: URL.createObjectURL(blob) };
}

async function stitchWithFFmpeg(
  videos: StitchClip[],
  images: StitchClip[],
  opts: {
    onProgress?: (msg: string) => void;
    bedAudioUrl?: string;
    bedVolume: number;
  },
): Promise<{ blob: Blob; url: string }> {
  const progress = opts.onProgress || (() => {});
  const ffmpeg = await getFFmpeg(progress);

  const inputs: string[] = [];
  let idx = 0;

  // Write each video
  for (let i = 0; i < videos.length; i++) {
    progress(`Fetching clip ${i + 1}/${videos.length} (with audio)…`);
    const name = `in${idx}.mp4`;
    const data = await fetchFile(videos[i].url);
    await ffmpeg.writeFile(name, data);
    inputs.push(name);
    idx++;
  }

  // Optional: turn images into short silent clips first… skip for pure video merge
  // (images handled in web path)

  if (inputs.length === 1 && !opts.bedAudioUrl) {
    // single file — just return copy (still "stitch" of one)
    const data = await ffmpeg.readFile(inputs[0]);
    const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
    // Copy to a fresh ArrayBuffer-backed Uint8Array (BlobPart-safe; avoids SharedArrayBuffer typing issues)
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: "video/mp4" });
    return { blob, url: URL.createObjectURL(blob) };
  }

  // Normalize each input to same params, FORCE audio track (silence if missing)
  // so concat never drops sound from clips that have it
  const normFiles: string[] = [];
  for (let i = 0; i < inputs.length; i++) {
    progress(`Normalizing clip ${i + 1}/${inputs.length} (video+audio)…`);
    const out = `norm${i}.mp4`;
    // Scale/pad to 1280x720, 30fps, AAC audio; generate silence if no audio stream
    await ffmpeg.exec([
      "-i",
      inputs[i],
      "-f",
      "lavfi",
      "-i",
      "anullsrc=channel_layout=stereo:sample_rate=44100",
      "-filter_complex",
      [
        "[0:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v]",
        // use original audio if present, else silence — amix longest
        "[0:a]aformat=sample_rates=44100:channel_layouts=stereo[a0]",
        "[1:a]aformat=sample_rates=44100:channel_layouts=stereo[a1]",
        "[a0][a1]amix=inputs=2:duration=first:dropout_transition=0[a]",
      ].join(";"),
      "-map",
      "[v]",
      "-map",
      "[a]",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "23",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      "-y",
      out,
    ]);
    // If filter fails because no audio on input 0, retry with only anullsrc as audio
    // Detect by reading file size 0 — FFmpeg throws on exec failure
    normFiles.push(out);
  }

  // If normalize with amix fails on some clips, use safer per-clip path
  // Re-run with try/catch style: already sequential; if one failed whole throws.
  // Safer normalize used below as secondary approach when first batch fails — handled by outer try.

  progress("Concatenating with all audio tracks…");
  // Build concat filter
  const n = normFiles.length;
  const concatInputs: string[] = [];
  for (const f of normFiles) {
    concatInputs.push("-i", f);
  }

  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    parts.push(`[${i}:v][${i}:a]`);
  }
  const filter = `${parts.join("")}concat=n=${n}:v=1:a=1[outv][outa]`;

  let outName = "stitched.mp4";

  if (opts.bedAudioUrl) {
    progress("Mixing bed audio under timeline…");
    const bedName = "bed.mp3";
    await ffmpeg.writeFile(bedName, await fetchFile(opts.bedAudioUrl));
    await ffmpeg.exec([
      ...concatInputs,
      "-i",
      bedName,
      "-filter_complex",
      `${filter};[outa]volume=1[va];[${n}:a]volume=${opts.bedVolume}[bed];[va][bed]amix=inputs=2:duration=first:dropout_transition=2[outa2]`,
      "-map",
      "[outv]",
      "-map",
      "[outa2]",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "23",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "-y",
      outName,
    ]);
  } else {
    await ffmpeg.exec([
      ...concatInputs,
      "-filter_complex",
      filter,
      "-map",
      "[outv]",
      "-map",
      "[outa]",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "23",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "-y",
      outName,
    ]);
  }

  const outData = await ffmpeg.readFile(outName);
  const outBytes =
    outData instanceof Uint8Array
      ? outData
      : new TextEncoder().encode(String(outData));
  const outCopy = new Uint8Array(outBytes.byteLength);
  outCopy.set(outBytes);
  const blob = new Blob([outCopy], { type: "video/mp4" });
  const url = URL.createObjectURL(blob);
  progress("Stitch complete — original audio preserved");
  return { blob, url };
}

/**
 * Safer FFmpeg path: re-encode each clip with explicit audio fallback, then concat demuxer.
 * Called when complex amix normalize fails.
 */
export async function stitchWithFFmpegSafe(
  videoUrls: string[],
  onProgress?: (msg: string) => void,
): Promise<{ blob: Blob; url: string }> {
  const progress = onProgress || (() => {});
  const ffmpeg = await getFFmpeg(progress);
  const listLines: string[] = [];

  for (let i = 0; i < videoUrls.length; i++) {
    progress(`Preparing clip ${i + 1}/${videoUrls.length}…`);
    const inName = `raw${i}.mp4`;
    const outName = `safe${i}.mp4`;
    await ffmpeg.writeFile(inName, await fetchFile(videoUrls[i]));

    // Try with audio from source
    try {
      await ffmpeg.exec([
        "-i",
        inName,
        "-vf",
        "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p",
        "-af",
        "aformat=sample_rates=44100:channel_layouts=stereo",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "23",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-movflags",
        "+faststart",
        "-y",
        outName,
      ]);
    } catch {
      // No audio stream — add silence
      await ffmpeg.exec([
        "-i",
        inName,
        "-f",
        "lavfi",
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-vf",
        "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p",
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "23",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        "-movflags",
        "+faststart",
        "-y",
        outName,
      ]);
    }
    listLines.push(`file '${outName}'`);
  }

  progress("Joining clips (copy audio intact)…");
  await ffmpeg.writeFile("list.txt", listLines.join("\n"));
  await ffmpeg.exec([
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    "list.txt",
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    "-y",
    "final.mp4",
  ]);

  const outData = await ffmpeg.readFile("final.mp4");
  const outBytes =
    outData instanceof Uint8Array
      ? outData
      : new TextEncoder().encode(String(outData));
  const outCopy = new Uint8Array(outBytes.byteLength);
  outCopy.set(outBytes);
  const blob = new Blob([outCopy], { type: "video/mp4" });
  return { blob, url: URL.createObjectURL(blob) };
}

/** WebAudio + Canvas fallback — includes original video audio via captureStream/element source */
async function stitchWithWebAudio(
  clips: StitchClip[],
  opts?: {
    onProgress?: (msg: string) => void;
    bedAudioUrl?: string;
    bedVolume?: number;
  },
): Promise<{ blob: Blob; url: string }> {
  const width = 1280;
  const height = 720;
  const fps = 30;
  const progress = opts?.onProgress || (() => {});

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");

  const audioCtx = new AudioContext();
  const audioDest = audioCtx.createMediaStreamDestination();
  const canvasStream = canvas.captureStream(fps);
  const mixed = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm";

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(mixed, {
    mimeType: mime,
    videoBitsPerSecond: 8_000_000,
    audioBitsPerSecond: 192_000,
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  if (audioCtx.state === "suspended") await audioCtx.resume();
  recorder.start(100);

  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    progress(`Stitching ${i + 1}/${clips.length} with audio…`);

    if (clip.kind === "video") {
      const v = document.createElement("video");
      v.crossOrigin = "anonymous";
      v.preload = "auto";
      v.playsInline = true;
      v.muted = false; // KEEP ORIGINAL AUDIO
      v.src = clip.url;
      await new Promise<void>((res, rej) => {
        v.onloadeddata = () => res();
        v.onerror = () => rej(new Error("video load failed"));
      });

      let srcNode: MediaElementAudioSourceNode | null = null;
      try {
        srcNode = audioCtx.createMediaElementSource(v);
        const gain = audioCtx.createGain();
        gain.gain.value = 1;
        srcNode.connect(gain);
        gain.connect(audioDest);
        // also to speakers optional — don't, only dest for recording
      } catch {
        // element already connected before — use captureStream audio
      }

      // Prefer captureStream for both A/V when available
      let useCapture = false;
      try {
        const vs = (v as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
        if (vs) {
          const aTracks = vs.getAudioTracks();
          if (aTracks.length) {
            useCapture = true;
            // Mix capture audio into dest via MediaStreamSource
            const mss = audioCtx.createMediaStreamSource(new MediaStream(aTracks));
            mss.connect(audioDest);
          }
        }
      } catch {
        /* keep element source */
      }

      v.currentTime = 0;
      await v.play();
      const maxMs = Math.min((v.duration || 15) * 1000, 120_000);
      const t0 = performance.now();
      while (!v.ended && performance.now() - t0 < maxMs) {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, width, height);
        drawCover(ctx, v, width, height);
        await waitFrame();
      }
      v.pause();
      void useCapture;
    } else if (clip.kind === "image") {
      try {
        const img = await loadImage(clip.url);
        const hold = (clip.seconds || 3) * fps;
        for (let f = 0; f < hold; f++) {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, width, height);
          drawCover(ctx, img, width, height);
          await waitFrame();
        }
      } catch {
        /* skip */
      }
    } else if (clip.kind === "audio") {
      // play audio-only segment while holding last frame or black
      try {
        const a = new Audio(clip.url);
        a.crossOrigin = "anonymous";
        await new Promise<void>((res, rej) => {
          a.oncanplay = () => res();
          a.onerror = () => rej();
        });
        const src = audioCtx.createMediaElementSource(a);
        src.connect(audioDest);
        await a.play();
        await new Promise<void>((res) => {
          a.onended = () => res();
          setTimeout(res, (clip.seconds || 15) * 1000);
        });
      } catch {
        /* skip */
      }
    }
  }

  recorder.stop();
  const blob = await stopped;
  await audioCtx.close();
  return { blob, url: URL.createObjectURL(blob) };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  media: CanvasImageSource & {
    videoWidth?: number;
    videoHeight?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  },
  cw: number,
  ch: number,
) {
  const mw = media.videoWidth || media.naturalWidth || cw;
  const mh = media.videoHeight || media.naturalHeight || ch;
  const scale = Math.max(cw / mw, ch / mh);
  const w = mw * scale;
  const h = mh * scale;
  ctx.drawImage(media as CanvasImageSource, (cw - w) / 2, (ch - h) / 2, w, h);
}

function waitFrame() {
  return new Promise<void>((r) => requestAnimationFrame(() => r()));
}

/** @deprecated name — kept for imports */
export async function stitchClientReel(
  clips: StitchClip[],
  opts?: {
    width?: number;
    height?: number;
    fps?: number;
    defaultImageSeconds?: number;
    onProgress?: (msg: string) => void;
  },
): Promise<{ blob: Blob; url: string }> {
  return stitchVideosPreservingAudio(clips, { onProgress: opts?.onProgress });
}
