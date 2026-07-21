import { NextResponse } from "next/server";
import { pixioConfigured } from "@/lib/pixio";
import { NARRATION_VERSION } from "@/lib/narration-script";

/**
 * Same-origin stream for intro VO.
 * Avoids flaky cross-origin / expired signed-URL playback in <audio>.
 * Reads server cache set by /api/media/narration POST, or triggers a lightweight GET.
 */

type CacheEntry = {
  url: string;
  modelId: string;
  generationId?: string;
  at: number;
  version: string;
};

const g = globalThis as unknown as {
  __epicNarrationCache?: CacheEntry | null;
};

export async function GET() {
  try {
    if (!pixioConfigured()) {
      return NextResponse.json({ error: "no_pixio" }, { status: 503 });
    }

    const cached = g.__epicNarrationCache;
    if (
      !cached?.url ||
      cached.version !== NARRATION_VERSION ||
      !cached.url.startsWith("http")
    ) {
      return NextResponse.json(
        { error: "no_narration_yet", hint: "POST /api/media/narration first" },
        { status: 404 },
      );
    }

    const upstream = await fetch(cached.url, {
      // Fresh pull each stream request (signed URL may forbid HEAD)
      cache: "no-store",
    });

    if (!upstream.ok || !upstream.body) {
      // Bust dead cache so client re-forges
      g.__epicNarrationCache = null;
      return NextResponse.json(
        { error: "upstream_failed", status: upstream.status },
        { status: 502 },
      );
    }

    const contentType =
      upstream.headers.get("content-type") || "audio/mpeg";
    const len = upstream.headers.get("content-length");

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        ...(len ? { "Content-Length": len } : {}),
        "Cache-Control": "public, max-age=3600",
        "Accept-Ranges": "bytes",
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "stream_error" },
      { status: 500 },
    );
  }
}
