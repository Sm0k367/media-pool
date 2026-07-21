import { NextResponse } from "next/server";
import {
  buildPixioParams,
  getPixioParams,
  guessMime,
  pixioConfigured,
  startPixioGeneration,
  waitPixioGeneration,
} from "@/lib/pixio";
import type { MediaItem } from "@/lib/types";
import { uid } from "@/lib/id";

export type StitchMode =
  | "merge_videos"
  | "add_audio"
  | "auto"
  | "merge_then_audio";

/**
 * Stitch any Studio media via Pixio video-ops (merge + add-audio).
 * - merge_videos: concatenate video URLs in order
 * - add_audio: first video + first audio
 * - auto: smart pick from provided clips
 * - merge_then_audio: merge all videos, then lay audio under result
 */
export async function POST(req: Request) {
  try {
    if (!pixioConfigured()) {
      return NextResponse.json(
        { error: "PIXIO_API_KEY required for stitch" },
        { status: 401 },
      );
    }

    const body = (await req.json()) as {
      mode?: StitchMode;
      title?: string;
      videos?: { url: string; title?: string; generationId?: string }[];
      audios?: { url: string; title?: string }[];
      images?: { url: string; title?: string }[];
      audioVolume?: number;
    };

    const videos = (body.videos || []).filter((v) => v.url?.startsWith("http"));
    const audios = (body.audios || []).filter((a) => a.url?.startsWith("http"));
    const images = (body.images || []).filter((i) => i.url?.startsWith("http"));
    const mode: StitchMode = body.mode || "auto";

    if (!videos.length && !images.length && !audios.length) {
      return NextResponse.json(
        { error: "Select at least one media URL to stitch" },
        { status: 400 },
      );
    }

    // Images alone: can't merge on Pixio video-ops without conversion
    if (!videos.length && images.length) {
      return NextResponse.json(
        {
          error:
            "Image-only stitch needs client slideshow (or animate images to video first). Select MP4s, or use Cascade on images then merge.",
          needsClientSlideshow: true,
          imageCount: images.length,
        },
        { status: 400 },
      );
    }

    let resolved: StitchMode = mode;
    if (mode === "auto") {
      if (videos.length >= 2 && audios.length >= 1) resolved = "merge_then_audio";
      else if (videos.length >= 2) resolved = "merge_videos";
      else if (videos.length === 1 && audios.length >= 1) resolved = "add_audio";
      else if (videos.length === 1) {
        return NextResponse.json(
          {
            error: "Need 2+ videos to merge, or 1 video + 1 audio to mix",
          },
          { status: 400 },
        );
      }
    }

    const items: MediaItem[] = [];
    let workingVideoUrl = videos[0]?.url;

    // Step 1: merge videos if needed
    if (
      resolved === "merge_videos" ||
      resolved === "merge_then_audio" ||
      (resolved === "auto" && videos.length >= 2)
    ) {
      if (videos.length < 2 && resolved === "merge_videos") {
        return NextResponse.json(
          { error: "Merge needs at least 2 video URLs" },
          { status: 400 },
        );
      }
      if (videos.length >= 2) {
        const merged = await runPixioOp({
          modelId: "pixio/video-ops/merge",
          params: {
            videoUrls: videos.map((v) => v.url),
          },
          modality: "video",
          title:
            body.title ||
            `Stitch merge · ${videos.length} clips · ${new Date().toLocaleString()}`,
          notes: `Stitched ${videos.length} videos via Pixio merge`,
        });
        if (merged.error || !merged.item) {
          return NextResponse.json(
            { error: merged.error || "Merge failed", step: "merge" },
            { status: 502 },
          );
        }
        items.push(merged.item);
        workingVideoUrl = merged.item.mediaUrl || workingVideoUrl;
      }
    }

    // Step 2: add audio
    if (
      (resolved === "add_audio" || resolved === "merge_then_audio") &&
      workingVideoUrl &&
      audios[0]
    ) {
      const mixed = await runPixioOp({
        modelId: "pixio/video-ops/add-audio",
        params: {
          videoUrl: workingVideoUrl,
          audioUrl: audios[0].url,
          startAt: 0,
          audioVolume: body.audioVolume ?? 1,
        },
        modality: "video",
        title:
          body.title ||
          `Stitch + audio · ${new Date().toLocaleString()}`,
        notes: `Video + audio stitch · ${audios[0].title || "track"}`,
      });
      if (mixed.error || !mixed.item) {
        // If merge already succeeded, still return it
        if (items.length) {
          return NextResponse.json({
            items,
            warning: mixed.error || "Audio mix failed; merge kept",
            engine: { stitch: resolved, steps: ["merge"] },
          });
        }
        return NextResponse.json(
          { error: mixed.error || "Add audio failed", step: "add_audio" },
          { status: 502 },
        );
      }
      items.push(mixed.item);
    }

    if (!items.length && workingVideoUrl && videos.length === 1) {
      return NextResponse.json({
        error: "Nothing to stitch — add more clips or audio",
      }, { status: 400 });
    }

    return NextResponse.json({
      items,
      engine: {
        stitch: resolved,
        videoCount: videos.length,
        audioCount: audios.length,
        imageCount: images.length,
        ops: ["pixio/video-ops/merge", "pixio/video-ops/add-audio"],
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Stitch failed" },
      { status: 500 },
    );
  }
}

async function runPixioOp(opts: {
  modelId: string;
  params: Record<string, unknown>;
  modality: "video" | "audio" | "image";
  title: string;
  notes: string;
}): Promise<{ item?: MediaItem; error?: string }> {
  const { params: paramsDoc } = await getPixioParams(opts.modelId);
  // For ops models, pass params mostly as-is (don't over-filter file arrays)
  const built = buildPixioParams(
    String(opts.params.prompt || opts.title),
    paramsDoc,
    opts.params,
  );
  // Force critical fields back (schema filter can drop arrays)
  const finalParams = { ...built, ...opts.params };

  const started = await startPixioGeneration(opts.modelId, finalParams);
  if (started.error || !started.generationId) {
    return { error: started.error || "Failed to start stitch job" };
  }

  // Stitch ops are usually fast — wait up to 3 min, else pending card
  const done = await waitPixioGeneration(started.generationId, {
    timeoutMs: 180_000,
    intervalMs: 3_000,
  });

  if (done.status === "succeeded" && done.outputUrl) {
    return {
      item: {
        id: uid("media"),
        kind: "video_mp4",
        modality: "video",
        title: opts.title,
        prompt: opts.title,
        fullPrompt: opts.title,
        mediaUrl: done.outputUrl,
        mimeType: guessMime(done.outputUrl, "video"),
        aspect: "16:9",
        style: "",
        subject: "",
        model: opts.modelId,
        provider: "pixio",
        quality: "max",
        generationId: started.generationId,
        status: "succeeded",
        createdAt: new Date().toISOString(),
        notes: opts.notes,
      },
    };
  }

  return {
    item: {
      id: uid("media"),
      kind: "video_mp4",
      modality: "video",
      title: opts.title,
      prompt: opts.title,
      fullPrompt: opts.title,
      aspect: "16:9",
      style: "",
      subject: "",
      model: opts.modelId,
      provider: "pixio",
      quality: "max",
      generationId: started.generationId,
      status: "pending",
      createdAt: new Date().toISOString(),
      notes: `${opts.notes} · processing — Pull from Pixio when ready`,
    },
  };
}
