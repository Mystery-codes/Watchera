"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Check, Play, Plus, ThumbsUp, X, Download, Trash2 } from "lucide-react";
import type { Movie } from "@/lib/movies";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SeasonEpisodePicker } from "@/components/season-episode-picker";
import { AuthDialog } from "@/components/auth-dialog";
import { useDownloadQueue } from "@/components/download-queue-provider";
import { createClient } from "@/lib/supabase/client";
import { fetchDirectVideoDownload } from "@/lib/direct-download";
import { formatDownloadedBytes } from "@/lib/download-format";
import {
  deleteDownloadedVideo,
  getDownloadedVideo,
  getOfflineVideoKey,
  type OfflineDownloadMeta,
} from "@/lib/offline-downloads";
import { isMovieInMyList, toggleMovieInMyList } from "@/lib/my-list";

export function MovieModal({
  movie,
  onClose,
  onDownloadChange,
}: {
  movie: Movie | null;
  onClose: () => void;
  onDownloadChange?: () => void | Promise<void>;
}) {
  const router = useRouter();
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [seasonsList, setSeasonsList] = useState<
    { season: number; episodes: number }[]
  >([]);
  const [seasonsLoading, setSeasonsLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [details, setDetails] = useState<{
    description?: string;
    title?: string;
    year?: number;
    rating?: string;
    duration?: string;
    genres?: string[];
    poster?: string;
    banner?: string;
    subjectType?: number;
  }>({});
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const downloadStatusLabel = downloadProgress === null
    ? `Downloading · ${formatDownloadedBytes(downloadedBytes)}`
    : `${downloadProgress}%`;
  const [offlineRecord, setOfflineRecord] = useState<OfflineDownloadMeta | null>(null);
  const [offlineBlob, setOfflineBlob] = useState<Blob | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const { items: queueItems, ready: queueReady, enqueue } = useDownloadQueue();

  const displayMovie = {
    ...movie,
    ...details,
  };

  const isSeries = Number(displayMovie.subjectType ?? movie?.subjectType ?? 2) === 2;
  const streamEnabled = process.env.NEXT_PUBLIC_STREAM_ENABLED !== "false";

  const playId = displayMovie.detailPath ?? movie?.detailPath ?? String(displayMovie.id ?? movie?.id);
  const offlineKey = getOfflineVideoKey({
    detailPath: playId,
    type: displayMovie.subjectType ?? movie?.subjectType ?? 1,
    sea: isSeries ? season : 0,
    eps: isSeries ? episode : 0,
  });
  const queueItem = queueItems.find((item) => item.key === offlineKey);

  function handlePlay() {
    if (!movie || (!streamEnabled && !offlineBlob)) return;
    const params = new URLSearchParams({
      detailPath: playId,
      type: String(displayMovie.subjectType ?? movie.subjectType ?? 1),
      sea: String(isSeries ? season : 0),
      eps: String(isSeries ? episode : 0),
      title: displayMovie.title ?? movie.title,
    });
    onClose();
    router.push(`/watch?${params.toString()}`);
  }

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setIsSignedIn(Boolean(data.user)));
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsSignedIn(Boolean(session?.user));
      if (session?.user) setAuthOpen(false);
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!movie) return;
    const syncSavedState = () => setIsSaved(isMovieInMyList(movie));
    syncSavedState();
    window.addEventListener("watchera:my-list-changed", syncSavedState);
    return () => window.removeEventListener("watchera:my-list-changed", syncSavedState);
  }, [movie]);

  useEffect(() => {
    if (!movie || !playId) return;
    setOfflineRecord(null);
    setOfflineBlob(null);

    getDownloadedVideo(offlineKey)
      .then((record) => {
        if (!record) return;
        setOfflineRecord({ ...record, url: record.url ?? "" });
        setOfflineBlob(record.blob ?? null);
      })
      .catch(() => {
        setOfflineRecord(null);
        setOfflineBlob(null);
      });
  }, [movie, offlineKey, playId]);

  useEffect(() => {
    if (queueItem?.status !== "completed") return;
    let cancelled = false;
    getDownloadedVideo(offlineKey).then((record) => {
      if (cancelled || !record) return;
      setOfflineRecord({ ...record, url: record.url ?? "" });
      setOfflineBlob(record.blob ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [queueItem?.status, offlineKey]);

  useEffect(() => {
    if (!movie) return;
    const idOrPath = movie.subjectId ?? movie.detailPath ?? String(movie.id);
    if (!idOrPath) return;

    let cancelled = false;

    if (isSeries) {
      setSeasonsLoading(true);
      setSeasonsList([]);
      setSeason(1);
      setEpisode(1);
    }

    setDetailsLoading(true);
    setDetails({});

    fetch(`/api/episodes?id=${encodeURIComponent(idOrPath)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load details");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setDetails({
          description: data.description ?? movie.description ?? "",
          title: data.title ?? movie.title,
          year: data.year ?? movie.year,
          rating: data.rating ?? movie.rating,
          duration: data.duration ?? movie.duration,
          genres: data.genres?.length ? data.genres : movie.genres,
          poster: data.poster ?? movie.poster,
          banner: data.banner ?? movie.banner,
          subjectType: data.subjectType ?? movie.subjectType,
        });

        if (isSeries && data.seasons?.length) {
          setSeasonsList(data.seasons);
          setSeason(data.seasons[0].season);
          setEpisode(1);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Details fetch error:", err);
          setDetailsError(err instanceof Error ? err.message : "Failed to load synopsis");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSeasonsLoading(false);
          setDetailsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isSeries, movie?.detailPath, movie?.subjectId, movie?.id, movie]);

  function handleSeasonChange(s: number) {
    setSeason(s);
    setEpisode(1);
  }

  function handleEpisodeChange(ep: number) {
    setEpisode(ep);
  }

  async function handleDownloadToDevice() {
    if (!movie) return;
    if (!isSignedIn) {
      setAuthOpen(true);
      return;
    }
    setDownloading(true);
    setDownloadProgress(null);
    setDownloadedBytes(0);

    try {
      const response = await fetchDirectVideoDownload(
        playId,
        displayMovie.subjectType ?? movie.subjectType ?? 1,
        isSeries ? season : 0,
        isSeries ? episode : 0
      );

      const contentLength = Number(response.headers.get("Content-Length")) || 0;
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Streaming not supported in this browser");
      }

      const chunks: Uint8Array[] = [];
      let received = 0;
      let lastReportedBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        if (contentLength > 0) {
          setDownloadProgress(Math.round((received / contentLength) * 100));
        } else if (received - lastReportedBytes >= 256 * 1024) {
          lastReportedBytes = received;
          setDownloadedBytes(received);
        }
      }
      setDownloadedBytes(received);

      const blob = new Blob(chunks as BlobPart[], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);
      const fileName = `${(displayMovie.title ?? movie.title).replace(/[^a-z0-9]/gi, "_")}_${isSeries ? `S${season}_E${episode}` : ""}.mp4`;
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setDownloadProgress(null);
    } catch (err) {
      console.error("Download error:", err);
      alert(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloading(false);
    }
  }

  async function handleDownloadToWatchera() {
    if (!movie) return;
    if (!isSignedIn) {
      setAuthOpen(true);
      return;
    }
    if (offlineRecord || !queueReady) return;

    try {
      await enqueue({
        key: offlineKey,
        title: displayMovie.title ?? movie.title,
        detailPath: playId,
        type: displayMovie.subjectType ?? movie.subjectType ?? 1,
        sea: isSeries ? season : 0,
        eps: isSeries ? episode : 0,
      });
    } catch (err) {
      console.error("Download error:", err);
      alert(err instanceof Error ? err.message : "Could not add download to queue.");
    }
  }

  async function handleDeleteOffline() {
    try {
      await deleteDownloadedVideo(offlineKey);
      setOfflineRecord(null);
      setOfflineBlob(null);
      await onDownloadChange?.();
    } catch (err) {
      console.error("Delete download error:", err);
      alert(err instanceof Error ? err.message : "Failed to remove download");
    }
  }

  if (!movie) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#08090b] text-white"
      onClick={onClose}
    >
      <div
        className="relative mx-auto min-h-screen w-full max-w-[1440px] overflow-hidden bg-[#08090b] text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute right-5 top-[calc(100vh+1rem)] z-[60] grid size-10 place-items-center rounded-full border border-white/15 bg-black/70 text-white hover:bg-black sm:right-8"
          aria-label="Close"
        >
          <X className="size-4" />
        </button>

        <div className="relative aspect-video w-full bg-black">
          <Image
            src={displayMovie.banner ?? movie.banner}
            alt={displayMovie.title ?? movie.title}
            fill
            sizes="(max-width: 768px) 100vw, 1200px"
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
          <Button
            onClick={handlePlay}
            disabled={!streamEnabled && !offlineBlob}
            className="absolute bottom-5 left-5 z-10"
          >
            <Play className="size-4 fill-white" /> Play
          </Button>
        </div>

        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-10">
          <section className="space-y-5">
          <h1 className="text-3xl font-bold">{displayMovie.title ?? movie.title}</h1>
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="font-semibold text-green-500">98% Match</span>
            <span>{displayMovie.year ?? movie.year}</span>
            <Badge variant="outline">{displayMovie.rating ?? movie.rating}</Badge>
            <span>{displayMovie.duration ?? movie.duration}</span>
          </div>

          {isSeries && seasonsLoading && (
            <p className="text-xs text-muted-foreground">Loading episodes...</p>
          )}

          {isSeries && !seasonsLoading && seasonsList.length > 0 && (
            <SeasonEpisodePicker
              seasons={seasonsList}
              selectedSeason={season}
              selectedEpisode={episode}
              onSeasonChange={handleSeasonChange}
              onEpisodeChange={handleEpisodeChange}
            />
          )}

          {isSeries && !seasonsLoading && seasonsList.length === 0 && (
            <p className="text-xs text-muted-foreground">Episode info unavailable for this title.</p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handlePlay} disabled={!streamEnabled && !offlineBlob}>
              <Play className="size-4 fill-white" /> Play
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label={isSaved ? "Remove from My List" : "Add to My List"}
              title={isSaved ? "Remove from My List" : "Add to My List"}
              onClick={() => setIsSaved(toggleMovieInMyList(movie))}
            >
              {isSaved ? <Check className="size-4" /> : <Plus className="size-4" />}
            </Button>
            <Button variant="secondary" size="icon" aria-label="Like">
              <ThumbsUp className="size-4" />
            </Button>
            <Button
              variant="secondary"
              onClick={handleDownloadToDevice}
              disabled={downloading || !streamEnabled}
              className="flex items-center gap-2 border border-primary/40 hover:border-primary hover:bg-primary/10"
            >
              <Download className="size-4" />
              <span>{downloading ? downloadStatusLabel : "Download to device"}</span>
            </Button>
            {offlineRecord ? (
              <Button
                variant="secondary"
                onClick={handleDeleteOffline}
                className="flex items-center gap-2"
                aria-label="Remove downloaded video"
              >
                <Trash2 className="size-4" />
                <span>Remove</span>
              </Button>
            ) : (
              <Button
                variant="default"
                onClick={handleDownloadToWatchera}
                disabled={downloading || !streamEnabled}
                className="flex items-center gap-2"
              >
                {downloading ? (
                  <>
                    <svg
                      className="-ml-1 size-4 animate-spin"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 8 0 16 8 8 0 0 8-8-16z"
                      />
                    </svg>
                    <span>{downloadStatusLabel}</span>
                  </>
                ) : (
                  <>
                    <Download className="size-4" />
                    <span>Download to Watchera</span>
                  </>
                )}
              </Button>
            )}
          </div>

          {offlineRecord && (
            <p className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              Available offline for viewing without internet.
            </p>
          )}

          {!streamEnabled && (
            <p className="rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
              Playback is disabled — set{" "}
              <code>NEXT_PUBLIC_STREAM_ENABLED=true</code> in your environment
              to enable streaming.
            </p>
          )}

          {detailsLoading ? (
            <p className="text-sm leading-relaxed text-muted-foreground">Loading synopsis...</p>
          ) : detailsError ? (
            <p className="text-sm leading-relaxed text-destructive">{detailsError}</p>
          ) : (
            <p className="text-sm leading-relaxed text-zinc-300">
              {displayMovie.description || "No description available."}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            {(displayMovie.genres?.length ? displayMovie.genres : movie.genres).map((g) => (
              <Badge key={g} className="bg-secondary text-secondary-foreground">
                {g}
              </Badge>
            ))}
          </div>
          </section>
          <aside className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="text-lg font-semibold">About this title</h2>
            <p className="text-sm leading-6 text-zinc-400">{displayMovie.description || "No description available."}</p>
          </aside>
        </div>
      </div>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
}
