import { NextResponse } from "next/server";
import {
  isMakerModeModel,
  listPixioModels,
  pixioConfigured,
  type PixioModel,
} from "@/lib/pixio";

/** In-memory catalog cache — stops /api/pixio/models spam on every intro/page */
const g = globalThis as unknown as {
  __epicModelsCache?: { at: number; models: PixioModel[]; error?: string };
};
const TTL_MS = 60_000;

export async function GET(req: Request) {
  if (!pixioConfigured()) {
    return NextResponse.json({
      configured: false,
      models: [],
      message:
        "Set PIXIO_API_KEY in Desktop/epic-os/.env.local (from pixio.myapps.ai)",
    });
  }

  const now = Date.now();
  let models: PixioModel[] = [];
  let error: string | undefined;

  if (g.__epicModelsCache && now - g.__epicModelsCache.at < TTL_MS) {
    models = g.__epicModelsCache.models;
    error = g.__epicModelsCache.error;
  } else {
    const res = await listPixioModels();
    models = res.models;
    error = res.error;
    if (!error) {
      g.__epicModelsCache = { at: now, models, error };
    }
  }

  if (error && !models.length) {
    return NextResponse.json(
      { configured: true, models: [], error },
      { status: 502 },
    );
  }

  // Default: Maker Mode only (UI + auto-route)
  const url = new URL(req.url);
  const all = url.searchParams.get("all") === "1";
  const filtered = all ? models : models.filter(isMakerModeModel);
  const makerCount = models.filter(isMakerModeModel).length;

  return NextResponse.json({
    configured: true,
    makerMode: !all,
    models: filtered,
    count: filtered.length,
    makerCount,
    totalCount: models.length,
    cached: true,
  });
}
