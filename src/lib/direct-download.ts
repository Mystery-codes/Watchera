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
  const response = await fetch(`/api/download?${params.toString()}`, {
    signal,
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.clone().json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? `Download failed: ${response.status} ${response.statusText}`);
  }

  return response;
}
