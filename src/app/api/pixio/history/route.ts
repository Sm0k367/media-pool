import { NextResponse } from "next/server";
import {
  guessMime,
  listPixioGenerations,
  modalityFromPixioType,
  pixioConfigured,
} from "@/lib/pixio";
import type { MediaItem } from "@/lib/types";
import { uid } from "@/lib/id";

/**
 * Import recent Pixio generations into Media Studio shape.
 * Fixes: videos finished on Pixio but never landed in the app (request timeout).
 */
export async function GET(req: Request) {
  if (!pixioConfigured()) {
    return NextResponse.json(
      { error: "PIXIO_API_KEY not set", items: [] },
      { status: 401 },
    );
  }

  const limit = Number(new URL(req.url).searchParams.get("limit") || "40");
  const onlySucceeded =
    new URL(req.url).searchParams.get("succeeded") !== "0";

  const { items: gens, error } = await listPixioGenerations(
    Math.min(Math.max(limit, 1), 100),
  );
  if (error) {
    return NextResponse.json({ error, items: [] }, { status: 502 });
  }

  const filtered = onlySucceeded
    ? gens.filter((g) => g.status === "succeeded" && g.outputUrl)
    : gens;

  const items: MediaItem[] = filtered.map((g) => {
    const modality = modalityFromPixioType(g.type, g.modelId);
    const prompt =
      (g.params?.prompt as string) ||
      (g.params?.positive_prompt as string) ||
      `Pixio ${g.modelId || "generation"}`;
    const mime = g.outputUrl
      ? guessMime(g.outputUrl, modality)
      : modality === "video"
        ? "video/mp4"
        : "image/png";

    return {
      id: uid("media"),
      kind: modality === "video" ? "video_mp4" : modality === "audio" ? "audio_mp3" : "image",
      modality,
      title: String(prompt).slice(0, 80),
      prompt: String(prompt),
      fullPrompt: String(prompt),
      mediaUrl: g.outputUrl,
      imageUrl: modality === "image" ? g.outputUrl : undefined,
      mimeType: mime,
      aspect: String(g.params?.aspect_ratio || g.params?.aspectRatio || "16:9"),
      style: "",
      subject: "",
      model: g.modelId,
      provider: "pixio",
      quality: "high",
      generationId: g.generationId,
      status:
        g.status === "succeeded"
          ? "succeeded"
          : g.status === "failed"
            ? "failed"
            : "pending",
      createdAt: g.createdAt || new Date().toISOString(),
      notes: `Imported from Pixio · ${g.modelId || g.generationId}`,
    };
  });

  return NextResponse.json({
    items,
    count: items.length,
    totalFetched: gens.length,
  });
}
