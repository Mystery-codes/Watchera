"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MoviePlayer } from "@/components/movie-player";
import { AuthDialog } from "@/components/auth-dialog";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { createClient } from "@/lib/supabase/client";
import { getDownloadedVideo, getOfflineVideoKey } from "@/lib/offline-downloads";

export default function WatchPlayerPage({
  detailPath,
  type,
  sea,
  eps,
  title,
}: {
  detailPath: string;
  type: number;
  sea: number;
  eps: number;
  title: string;
}) {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [offlineBlob, setOfflineBlob] = useState<Blob | null>(null);
  const [offlineChecked, setOfflineChecked] = useState(false);
  const offlineKey = getOfflineVideoKey({ detailPath, type, sea, eps });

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
    let cancelled = false;
    setOfflineChecked(false);
    getDownloadedVideo(offlineKey)
      .then((record) => {
        if (!cancelled) setOfflineBlob(record?.blob ?? null);
      })
      .catch(() => {
        if (!cancelled) setOfflineBlob(null);
      })
      .finally(() => {
        if (!cancelled) setOfflineChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [offlineKey]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto min-h-[70vh] max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/movies" className="text-sm text-muted-foreground hover:text-white">
              ← Browse titles
            </Link>
            <h1 className="mt-2 text-xl font-semibold text-white sm:text-2xl">{title}</h1>
            {type === 2 && (
              <p className="mt-1 text-sm text-muted-foreground">Season {sea}, Episode {eps}</p>
            )}
          </div>
        </div>

        {offlineChecked ? (
          <MoviePlayer
            detailPath={detailPath}
            type={type}
            sea={sea}
            eps={eps}
            offlineBlob={offlineBlob}
            isSignedIn={isSignedIn}
            enforceSignInGate={!offlineBlob}
            onSignInRequired={() => setAuthOpen(true)}
          />
        ) : (
          <div className="flex aspect-video items-center justify-center rounded-lg bg-black text-sm text-zinc-400">
            Preparing playback…
          </div>
        )}
      </main>
      <Footer />
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
}
