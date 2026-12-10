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
  const lookup = await fetch(`/api/download?${params.toString()}`, {
    signal,
    cache: "no-store",
  });
  const source = await lookup.json().catch(() => null) as { url?: string; error?: string } | null;
  if (!lookup.ok || !source?.url) {
    throw new Error(source?.error ?? `Could not resolve download source (${lookup.status})`);
  }

  const response = await fetch(source.url, {
    signal,
    cache: "no-store",
    mode: "cors",
  });
  if (!response.ok) {
    throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  }
  return response;
}
