import { NextRequest, NextResponse } from "next/server";
import { fetchVidSource } from "@/lib/plexhd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_URL = process.env.PLEXHD_API_URL ?? "https://streamapinuxt.hdplexv.workers.dev";

function mediaTypeForUrl(url: string): string | null {
  const pathname = new URL(url).pathname.toLowerCase();
  if (/\.(mp4|m4v)$/.test(pathname)) return "video/mp4";
  if (/\.webm$/.test(pathname)) return "video/webm";
  if (/\.mov$/.test(pathname)) return "video/quicktime";
  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const detailPath = searchParams.get("detailPath");
  if (!detailPath) {
    return NextResponse.json({ error: "Missing detailPath" }, { status: 400 });
  }

  const type = Number(searchParams.get("type") ?? "1");
  const isSeries = type === 2;
  const sea = isSeries ? Number(searchParams.get("sea") ?? "1") : 0;
  const eps = isSeries ? Number(searchParams.get("eps") ?? "1") : 0;
  const source = await fetchVidSource(detailPath, isSeries, sea, eps);
  const streams = source?.streams
    .filter((stream) => !/\.m3u8(?:$|\?)/i.test(stream.url))
    .slice()
    .sort((a, b) => b.quality - a.quality);

  if (!streams?.length) {
    return NextResponse.json({ error: "No direct video download is available for this title." }, { status: 404 });
  }

  let rateLimited: Response | null = null;
  for (const stream of streams) {
    try {
      const proxyUrl = new URL("/api/stream/streaming-proxy", API_URL);
      proxyUrl.searchParams.set("url", stream.url);
      const range = request.headers.get("range");
      const upstream = await fetch(proxyUrl, {
        headers: range ? { Range: range } : undefined,
        signal: request.signal,
        cache: "no-store",
        redirect: "follow",
      });

      if (upstream.status === 429) {
        rateLimited = upstream;
        await upstream.body?.cancel();
        continue;
      }
      if (!upstream.ok && upstream.status !== 206) {
        await upstream.body?.cancel();
        continue;
      }

      const headers = new Headers();
      for (const name of ["content-length", "content-range", "accept-ranges", "last-modified", "etag"]) {
        const value = upstream.headers.get(name);
        if (value) headers.set(name, value);
      }
      headers.set("Content-Type", upstream.headers.get("content-type") ?? mediaTypeForUrl(stream.url) ?? "application/octet-stream");
      headers.set("Content-Disposition", "attachment; filename=watchera-video.mp4");
      headers.set("Cache-Control", "no-store");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(upstream.body, { status: upstream.status, headers });
    } catch (error) {
      if (request.signal.aborted) throw error;
      console.error("[download] Provider streaming proxy failed", error);
    }
  }

  if (rateLimited) {
    const retryAfter = rateLimited.headers.get("retry-after");
    return NextResponse.json(
      { error: "The provider is rate limiting downloads. Please wait and try again." },
      { status: 429, headers: retryAfter ? { "Retry-After": retryAfter } : undefined }
    );
  }
  return NextResponse.json({ error: "Could not open a direct video download." }, { status: 502 });
}
