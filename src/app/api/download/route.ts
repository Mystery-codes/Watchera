import { NextRequest, NextResponse } from "next/server";
import { fetchVidSource } from "@/lib/plexhd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_URL = process.env.PLEXHD_API_URL ?? "https://streamapinuxt.hdplexv.workers.dev";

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
  const best = source?.streams
    .filter((stream) => !/\.m3u8(?:$|\?)/i.test(stream.url))
    .slice()
    .sort((a, b) => b.quality - a.quality)[0];

  if (!best) {
    return NextResponse.json({ error: "No direct video download is available for this title." }, { status: 404 });
  }

  const proxyUrl = new URL("/api/stream/streaming-proxy", API_URL);
  proxyUrl.searchParams.set("url", best.url);
  return NextResponse.json(
    { url: proxyUrl.toString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
