type PlaySourceResponse = {
  streamUrl?: string;
  error?: string;
};

export async function fetchDirectVideoDownload(
  detailPath: string,
  type: string | number,
  sea: number,
  eps: number,
  signal?: AbortSignal
): Promise<Response> {
  const params = new URLSearchParams({
    detailPath,
    type: String(type),
    sea: String(sea),
    eps: String(eps),
  });
  const lookup = await fetch(`/api/play?${params.toString()}`, { signal });
  const source = await lookup.json().catch(() => null) as PlaySourceResponse | null;

  if (!lookup.ok || !source?.streamUrl) {
    throw new Error(source?.error ?? `Could not resolve video source (${lookup.status})`);
  }

  const response = await fetch(source.streamUrl, { signal, cache: "no-store" });
  if (!response.ok) {
    const message = await response.text().catch(() => response.statusText);
    throw new Error(`Download failed: ${response.status} ${message}`);
  }

  return response;
}