import { NextResponse } from "next/server";
import {
  getPixioGeneration,
  guessMime,
  modalityFromPixioType,
  pixioConfigured,
} from "@/lib/pixio";

export async function GET(req: Request) {
  if (!pixioConfigured()) {
    return NextResponse.json(
      { error: "PIXIO_API_KEY not set" },
      { status: 401 },
    );
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  const r = await getPixioGeneration(id);
  const modality = modalityFromPixioType(r.type, r.modelId);
  return NextResponse.json({
    generationId: r.generationId,
    status: r.status,
    outputUrl: r.outputUrl,
    error: r.error,
    type: r.type,
    modelId: r.modelId,
    modality,
    mimeType: r.outputUrl ? guessMime(r.outputUrl, modality) : undefined,
  });
}
