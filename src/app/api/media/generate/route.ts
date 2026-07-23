import { NextResponse } from "next/server";
import {
  buildFullPrompt,
  createLocalSwarm,
  MEDIA_KINDS,
} from "./_shared";
import {
  buildPixioParams,
  getPixioParams,
  guessMime,
  isMakerModeModel,
  listPixioModels,
  pixioConfiguredAsync,
  resolveVideoDuration,
  startPixioGeneration,
  waitPixioGeneration,
  type PixioModel,
} from "@/lib/pixio";
import {
  compileFrontierPrompt,
  ensembleCount,
  ENGINE,
  pickEnsemble,
  pickFrontierModel,
  PIPELINE_META,
  rankModels,
  resolvePipeline,
  type PipelineId,
} from "@/lib/frontier-engine";
import type { MediaItem, MediaKind, QualityTier } from "@/lib/types";
import { uid } from "@/lib/id";

export async function POST(req: Request) {
  const t0 = Date.now();
  try {
    const body = (await req.json()) as {
      prompt?: string;
      kind?: MediaKind;
      style?: string;
      aspect?: string;
      subject?: string;
      displayName?: string;
      quality?: QualityTier;
      count?: number;
      modelId?: string;
      wait?: boolean;
      pipeline?: PipelineId;
    };

    if (!body.prompt?.trim()) {
      return NextResponse.json({ error: "prompt required" }, { status: 400 });
    }

    const kind = body.kind || "anything";
    const meta = MEDIA_KINDS.find((k) => k.id === kind);
    const modality = (meta?.modality || "image") as
      | "image"
      | "video"
      | "audio"
      | "package";
    const quality = body.quality || "max"; // frontier default
    const style = body.style || "Cinematic film still";
    const aspect = body.aspect || (modality === "video" ? "16:9" : "1:1");
    const subject = body.subject || "";
    const prompt = body.prompt.trim();
    const pipeline = resolvePipeline(body.pipeline, modality, kind);

    const compiled = compileFrontierPrompt({
      prompt,
      kind,
      style,
      subject,
      quality,
      modality,
      pipeline,
    });

    // Multi-frame boards (local plates + director text) — still use frontier compile
    if (meta?.multiFrame || modality === "package") {
      const local = createLocalSwarm(
        {
          prompt: compiled.positive,
          kind,
          style,
          aspect,
          subject,
          displayName: body.displayName,
          quality,
        },
        1,
      ).map((item) => ({
        ...item,
        fullPrompt: compiled.positive,
        notes: `Frontier ${ENGINE.version} · ${pipeline} · board`,
        textBody:
          (item.textBody || "") +
          `\n\n— FRONTIER COMPILE —\n${compiled.positive.slice(0, 500)}`,
      }));
      return NextResponse.json({
        items: local,
        engine: {
          ...ENGINE,
          pipeline,
          modality,
          makerMode: true,
          ms: Date.now() - t0,
        },
      });
    }

    const forceLocal =
      process.env.EPIC_LOCAL_ONLY === "1" ||
      process.env.EPIC_LOCAL_ONLY === "true";
    const hasPixio = await pixioConfiguredAsync();

    // Fully local path — no cloud key (env or user BYOK) required
    if (
      forceLocal ||
      !hasPixio ||
      (modality !== "image" && modality !== "video" && modality !== "audio")
    ) {
      const items = createLocalSwarm(
        {
          prompt: compiled.positive,
          kind,
          style,
          aspect,
          subject,
          quality,
          displayName: body.displayName,
        },
        body.count ?? (modality === "image" ? 4 : 1),
      );
      return NextResponse.json({
        items,
        engine: {
          ...ENGINE,
          pipeline,
          provider: "local-sota",
          makerMode: false,
          localOnly: true,
          note:
            modality === "video" || modality === "audio"
              ? "Local SOTA package (storyboard/plan). Optional PIXIO_API_KEY unlocks real MP4/MP3."
              : "Local SOTA images",
          ms: Date.now() - t0,
        },
      });
    }

    const { models, error: listErr } = await listPixioModels();
    if (listErr) {
      // Soft-fail to local rather than hard 502
      const items = createLocalSwarm(
        {
          prompt: compiled.positive,
          kind,
          style,
          aspect,
          subject,
          quality,
          displayName: body.displayName,
        },
        body.count ?? 4,
      );
      return NextResponse.json({
        items,
        engine: {
          ...ENGINE,
          pipeline,
          provider: "local-sota",
          fallbackFrom: "pixio_list_error",
          error: listErr,
          ms: Date.now() - t0,
        },
      });
    }

    const makerModels = models.filter(isMakerModeModel);
    if (!makerModels.length) {
      return NextResponse.json(
        { error: "No Maker Mode models on this Pixio account." },
        { status: 400 },
      );
    }

    // --- PIPELINES ---
    if (pipeline === "ensemble" && modality === "image") {
      const n = ensembleCount(quality, pipeline, body.count);
      const picks = body.modelId
        ? ([models.find((m) => m.id === body.modelId)].filter(
            Boolean,
          ) as PixioModel[])
        : pickEnsemble(models, "image", quality, n);

      // Parallel fire — never serial-wait 4×90s (that caused 5min 502s)
      // Return pending cards fast; client auto-polls + wall updates
      const results = await Promise.all(
        picks.map((model, i) =>
          runOnePixio({
            model,
            prompt: compiled.positive,
            negative: compiled.negative,
            kind,
            modality: "image",
            aspect,
            style,
            subject,
            quality,
            wait: false,
            variantLabel: `Ensemble ${i + 1}/${picks.length} · ${model.name || model.id}`,
          }),
        ),
      );

      const items = results
        .map((r) => r.item)
        .filter(Boolean) as MediaItem[];

      if (!items.length) {
        const firstErr =
          results.find((r) => r.error)?.error ||
          "Ensemble produced no outputs — try One shot or check Pixio credits";
        return NextResponse.json({ error: firstErr }, { status: 502 });
      }

      return NextResponse.json({
        items,
        engine: {
          ...ENGINE,
          pipeline,
          makerMode: true,
          models: picks.map((p) => p.id),
          ms: Date.now() - t0,
          meta: PIPELINE_META.ensemble,
          note: "pending cards auto-refresh on the wall",
        },
      });
    }

    if (pipeline === "cascade" && modality === "video") {
      // 1) Best Maker still
      const imgModel =
        pickFrontierModel(models, "image", quality) ||
        rankModels(models, "txt2img", quality, true)[0];
      // 2) Best Maker img2vid or txt2vid
      const vidImg2Vid = rankModels(models, "img2vid", quality, true)[0];
      const vidTxt = rankModels(models, "txt2vid", quality, true)[0];

      const items: MediaItem[] = [];

      let plateUrl: string | undefined;
      if (imgModel) {
        const plate = await runOnePixio({
          model: imgModel,
          prompt: compiled.positive,
          negative: compiled.negative,
          kind: "cinematic_still" as MediaKind,
          modality: "image",
          aspect: aspect === "9:16" ? "9:16" : "16:9",
          style,
          subject,
          quality,
          wait: true,
          variantLabel: `Cascade plate · ${imgModel.name || imgModel.id}`,
        });
        if (plate.item) {
          items.push(plate.item);
          plateUrl = plate.item.mediaUrl || plate.item.imageUrl;
        }
      }

      // Prefer txt2vid with full compile; if img2vid available and we have plate, try with image param
      const vidModel = body.modelId
        ? models.find((m) => m.id === body.modelId)
        : plateUrl && vidImg2Vid
          ? vidImg2Vid
          : vidTxt;

      if (vidModel) {
        // Never block HTTP on video — return pending card; client polls / history sync
        const vid = await runOnePixio({
          model: vidModel,
          prompt: compiled.positive,
          negative: compiled.negative,
          kind,
          modality: "video",
          aspect,
          style,
          subject,
          quality,
          wait: false,
          imageUrl: plateUrl,
          variantLabel: `Cascade motion · ${vidModel.name || vidModel.id}`,
        });
        if (vid.item) items.push(vid.item);
        if (vid.error && !items.length) {
          return NextResponse.json({ error: vid.error }, { status: 502 });
        }
      }

      if (!items.length) {
        return NextResponse.json(
          { error: "Cascade pipeline failed — no plate or video" },
          { status: 502 },
        );
      }

      return NextResponse.json({
        items,
        engine: {
          ...ENGINE,
          pipeline: "cascade",
          makerMode: true,
          ms: Date.now() - t0,
          meta: PIPELINE_META.cascade,
        },
      });
    }

    if (pipeline === "director") {
      const imgModel = pickFrontierModel(models, "image", quality);
      const items: MediaItem[] = [];
      if (imgModel) {
        const hero = await runOnePixio({
          model: imgModel,
          prompt: compiled.positive,
          negative: compiled.negative,
          kind,
          modality: "image",
          aspect,
          style,
          subject,
          quality,
          wait: true,
          variantLabel: `Director key art · ${imgModel.name || imgModel.id}`,
        });
        if (hero.item) items.push(hero.item);
      }
      // package text card
      items.push({
        id: uid("media"),
        kind,
        modality: "package",
        title: `Director package · ${prompt.slice(0, 48)}`,
        prompt,
        fullPrompt: compiled.positive,
        aspect,
        style,
        subject,
        provider: "pixio",
        quality,
        status: "succeeded",
        createdAt: new Date().toISOString(),
        notes: `Frontier director · ${ENGINE.version}`,
        textBody: [
          `DIRECTOR PACKAGE · Epic Frontier ${ENGINE.version}`,
          `Brief: ${prompt}`,
          subject ? `Identity: ${subject}` : "",
          `Look: ${style}`,
          ``,
          `POSITIVE COMPILE`,
          compiled.positive,
          ``,
          `NEGATIVE`,
          compiled.negative,
          ``,
          `DELIVERABLES`,
          `- Key art (Maker image)`,
          `- Optional: run Cascade for MP4`,
          `- Optional: Audio MP3 for bed/VO`,
          `- Captions · 9:16 + 16:9 cuts`,
        ]
          .filter(Boolean)
          .join("\n"),
      });

      return NextResponse.json({
        items,
        engine: {
          ...ENGINE,
          pipeline: "director",
          makerMode: true,
          ms: Date.now() - t0,
          meta: PIPELINE_META.director,
        },
      });
    }

    // --- SINGLE (default path for explicit single or audio) ---
    const singleModality = modality as "image" | "video" | "audio";
    const model =
      (body.modelId && models.find((m) => m.id === body.modelId)) ||
      pickFrontierModel(models, singleModality, quality);

    if (!model) {
      return NextResponse.json(
        {
          error: `No Maker Mode model for ${modality}`,
          makerCount: makerModels.length,
        },
        { status: 400 },
      );
    }

    // Video/audio: never wait on the request (timeout used to drop finished files)
    const waitInline =
      singleModality === "image" && body.wait !== false;

    const result = await runOnePixio({
      model,
      prompt: compiled.positive,
      negative: compiled.negative,
      kind,
      modality: singleModality,
      aspect,
      style,
      subject,
      quality,
      wait: waitInline,
      variantLabel: `${model.name || model.id}`,
    });

    if (result.error && !result.item) {
      return NextResponse.json({ error: result.error }, { status: 502 });
    }

    const items = result.item ? [result.item] : [];

    // Optional extra ensemble members if count > 1 on single image
    if (modality === "image" && (body.count || 1) > 1) {
      const extras = pickEnsemble(
        models,
        "image",
        quality,
        Math.min((body.count || 1) - 1, 4),
      ).filter((m) => m.id !== model.id);
      for (const m of extras) {
        const r = await runOnePixio({
          model: m,
          prompt: compiled.positive,
          negative: compiled.negative,
          kind,
          modality: "image",
          aspect,
          style,
          subject,
          quality,
          wait: true,
          variantLabel: m.name || m.id,
        });
        if (r.item) items.push(r.item);
      }
    }

    return NextResponse.json({
      items,
      engine: {
        ...ENGINE,
        pipeline: "single",
        makerMode: true,
        modelId: model.id,
        company: model.company,
        ms: Date.now() - t0,
        meta: PIPELINE_META.single,
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Generation failed" },
      { status: 500 },
    );
  }
}

async function runOnePixio(opts: {
  model: PixioModel;
  prompt: string;
  negative: string;
  kind: MediaKind;
  modality: "image" | "video" | "audio";
  aspect: string;
  style: string;
  subject: string;
  quality: QualityTier;
  wait: boolean;
  imageUrl?: string;
  variantLabel?: string;
}): Promise<{ item?: MediaItem; error?: string }> {
  const { params: paramsDoc } = await getPixioParams(opts.model.id);
  const size = aspectToSize(opts.aspect);

  // MP4: always request ≥15s when the model allows it
  const videoDur =
    opts.modality === "video"
      ? resolveVideoDuration(paramsDoc, 15)
      : null;

  const extras: Record<string, unknown> = {
    aspect_ratio: opts.aspect,
    aspectRatio: opts.aspect,
    width: size.w,
    height: size.h,
    negative_prompt: opts.negative,
    negativePrompt: opts.negative,
    resolution: opts.quality === "max" ? "1080p" : "720p",
    input_mode: "text",
  };

  if (videoDur) {
    if (videoDur.duration !== undefined) extras.duration = videoDur.duration;
    if (videoDur.duration_seconds !== undefined)
      extras.duration_seconds = videoDur.duration_seconds;
  } else {
    extras.duration = "5";
  }

  if (opts.imageUrl) {
    extras.image = opts.imageUrl;
    extras.image_url = opts.imageUrl;
    extras.imageUrl = opts.imageUrl;
    extras.input_image = opts.imageUrl;
  }

  const params = buildPixioParams(opts.prompt, paramsDoc, extras);
  // Re-assert duration after schema filter (must not drop back to 5)
  if (videoDur) {
    if (videoDur.field === "duration_seconds" && videoDur.duration_seconds !== undefined) {
      params.duration_seconds = videoDur.duration_seconds;
    } else if (videoDur.duration !== undefined) {
      params.duration = videoDur.duration;
    }
  }

  const started = await startPixioGeneration(opts.model.id, params);
  if (started.error || !started.generationId) {
    return { error: started.error || "Failed to start Pixio job" };
  }

  const durNote = videoDur
    ? videoDur.meetsMin
      ? `${videoDur.maxAvailable}s`
      : `${videoDur.maxAvailable}s (model max; prefer Kling/Seedance 2 for 15s+)`
    : "";

  const pendingItem = (): MediaItem => ({
    id: uid("media"),
    kind: opts.kind,
    modality: opts.modality,
    title: (opts.variantLabel || opts.prompt).slice(0, 80),
    prompt: opts.prompt,
    fullPrompt: opts.prompt,
    aspect: opts.aspect,
    style: opts.style,
    subject: opts.subject,
    model: opts.model.id,
    provider: "pixio",
    quality: opts.quality,
    generationId: started.generationId,
    status: "pending",
    createdAt: new Date().toISOString(),
    notes: [
      "Maker Mode · processing on Pixio",
      opts.model.id,
      durNote ? `duration ${durNote}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
  });

  // Video/audio never block — client polls + "Sync from Pixio"
  if (!opts.wait || opts.modality === "video" || opts.modality === "audio") {
    return { item: pendingItem() };
  }

  // Images: brief wait only (client polls after — avoid 5min HTTP death)
  const done = await waitPixioGeneration(started.generationId, {
    timeoutMs: 28_000,
    intervalMs: 2_500,
  });

  if (done.status === "succeeded" && done.outputUrl) {
    const mime = guessMime(done.outputUrl, opts.modality);
    return {
      item: {
        ...pendingItem(),
        mediaUrl: done.outputUrl,
        imageUrl: opts.modality === "image" ? done.outputUrl : undefined,
        mimeType: mime,
        status: "succeeded",
        notes: `Maker Mode · ${opts.model.company || "Pixio"} · ${opts.model.id}`,
      },
    };
  }

  // Not done yet — still return a card so Studio can poll / history-import
  return {
    item: {
      ...pendingItem(),
      notes:
        done.error ||
        `Still ${done.status} on Pixio · auto-poll or Sync from Pixio`,
    },
  };
}

function aspectToSize(aspect: string): { w: number; h: number } {
  const map: Record<string, { w: number; h: number }> = {
    "1:1": { w: 1024, h: 1024 },
    "16:9": { w: 1280, h: 720 },
    "9:16": { w: 720, h: 1280 },
    "4:5": { w: 1080, h: 1350 },
    "3:2": { w: 1200, h: 800 },
    "21:9": { w: 1680, h: 720 },
  };
  return map[aspect] || map["1:1"];
}

// silence unused import if build complains about buildFullPrompt
void buildFullPrompt;
