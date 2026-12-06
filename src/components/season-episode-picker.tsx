"use client";

import { cn } from "@/lib/utils";

interface SeasonData {
  season: number;
  episodes: number;
}

interface SeasonEpisodePickerProps {
  seasons: SeasonData[];
  selectedSeason: number;
  selectedEpisode: number;
  onSeasonChange: (season: number) => void;
  onEpisodeChange: (episode: number) => void;
}

export function SeasonEpisodePicker({
  seasons,
  selectedSeason,
  selectedEpisode,
  onSeasonChange,
  onEpisodeChange,
}: SeasonEpisodePickerProps) {
  if (!seasons.length) return null;

  const currentSeason = seasons.find((s) => s.season === selectedSeason) ?? seasons[0];
  const episodeCount = currentSeason?.episodes ?? 1;

  return (
    <div className="space-y-5 rounded-xl border border-white/10 bg-[#111318] p-4 sm:p-5">
      {/* Season tabs */}
      <div>
        <span className="mb-3 block text-sm font-semibold text-white">Select season</span>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {seasons.map((s) => (
            <button
              key={s.season}
              onClick={() => onSeasonChange(s.season)}
              className={cn(
                "shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
                selectedSeason === s.season
                  ? "bg-primary text-primary-foreground"
                  : "bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white"
              )}
            >
              {s.season}
            </button>
          ))}
        </div>
      </div>

      {/* Episode grid */}
      <div>
        <span className="mb-3 block text-sm font-semibold text-white">
          Episodes — Season {selectedSeason}
        </span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: episodeCount }, (_, i) => i + 1).map((ep) => (
            <button
              key={ep}
              onClick={() => onEpisodeChange(ep)}
              className={cn(
                "rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors",
                selectedEpisode === ep
                  ? "border-primary/70 bg-primary/15 text-white"
                  : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
              )}
            >
              <span className="mr-2 text-xs text-zinc-500">E{String(ep).padStart(2, "0")}</span>
              Episode {ep}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
