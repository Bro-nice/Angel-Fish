import {
  Archive,
  BookOpen,
  Compass,
  Download,
  Flame,
  Infinity as InfinityIcon,
  Layers,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  getArchiveDateKeys,
  getTimeUntilNextUtcReset,
  getUtcDateKey,
} from "../data/prompts";
import type {
  GameMode,
  GraphicsQuality,
  PaceMode,
  SavedStats,
  ThemePackId,
  UserProfile,
} from "../types/game";
import { THEME_PACKS } from "../types/game";
import { PelagiaLogoMark } from "./Icons";

interface TitleScreenProps {
  stats: SavedStats;
  profile: UserProfile | null;
  pendingAlertCount: number;
  selectedMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  pace: PaceMode;
  onChangePace: (pace: PaceMode) => void;
  selectedArchiveDate: string;
  onSelectArchiveDate: (dateKey: string) => void;
  selectedTheme: ThemePackId;
  onSelectTheme: (theme: ThemePackId) => void;
  quality: GraphicsQuality;
  onToggleQuality: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onStartDaily: () => void;
  onStartEndless: () => void;
  onStartParty: () => void;
  onStartArchive: () => void;
  onStartThemed: () => void;
  onOpenLogbook: () => void;
  onOpenSocial: (tab: "leaderboard" | "profile" | "friends" | "challenges") => void;
}

export function TitleScreen({
  stats,
  profile,
  pendingAlertCount,
  selectedMode,
  onSelectMode,
  pace,
  onChangePace,
  selectedArchiveDate,
  onSelectArchiveDate,
  selectedTheme,
  onSelectTheme,
  quality,
  onToggleQuality,
  muted,
  onToggleMute,
  onStartDaily,
  onStartEndless,
  onStartParty,
  onStartArchive,
  onStartThemed,
  onOpenLogbook,
  onOpenSocial,
}: TitleScreenProps) {
  const todayKey = getUtcDateKey();
  const todayResult = stats.completedDailyScores[todayKey];
  const archiveDates = getArchiveDateKeys(14);
  const [utcCountdown, setUtcCountdown] = useState(() => getTimeUntilNextUtcReset());

  useEffect(() => {
    const timer = setInterval(() => {
      setUtcCountdown(getTimeUntilNextUtcReset());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handlePrimaryStart = () => {
    if (selectedMode === "daily") onStartDaily();
    else if (selectedMode === "endless") onStartEndless();
    else if (selectedMode === "party") onStartParty();
    else if (selectedMode === "archive") onStartArchive();
    else onStartThemed();
  };

  const displayBestDepth = Math.max(stats.bestDepth, profile?.bestDepth ?? 0);
  const displayStreak = Math.max(stats.dailyStreak, profile?.dailyStreak ?? 0);
  const displayDives = Math.max(stats.totalDives, profile?.totalDives ?? 0);

  return (
    <div className="relative z-10 flex flex-col justify-between h-[100dvh] w-full px-4 py-4 sm:px-8 sm:py-6 pointer-events-none">
      {/* Top quiet utility bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap pointer-events-auto">
        <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-300 font-medium">
          <span className="font-mono-num text-cyan-300">Best {displayBestDepth.toLocaleString()}m</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="font-mono-num">{displayStreak}d Streak</span>
          <span aria-hidden="true" className="text-slate-500 hidden sm:inline">·</span>
          <span className="font-mono-num hidden sm:inline">{displayDives} Dives</span>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenSocial("leaderboard")}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#081A2D]/92 border border-sky-400/25 text-xs font-medium text-slate-200 hover:border-cyan-300/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300" />
            <span>Ranks</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSocial(pendingAlertCount > 0 ? "challenges" : "profile")}
            className="relative inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#081A2D]/92 border border-sky-400/25 text-xs font-medium text-slate-200 hover:border-cyan-300/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="w-3.5 h-3.5 text-cyan-300" />
            <span>{profile ? profile.displayName : "Sign In"}</span>
            {pendingAlertCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-400" aria-label="Pending invites" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenLogbook}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#081A2D]/92 border border-sky-400/25 text-xs font-medium text-slate-200 hover:border-cyan-300/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-cyan-300" />
            <span className="hidden sm:inline">Logbook</span>
          </button>

          <a
            href="./angelfish.html"
            download="angelfish.html"
            title="Download standalone HTML website version"
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#081A2D]/92 border border-sky-400/25 text-xs font-medium text-slate-200 hover:border-cyan-300/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-300" />
            <span className="hidden sm:inline">HTML</span>
          </a>

          <button
            type="button"
            onClick={onToggleQuality}
            title="Switch graphics quality"
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#081A2D]/92 border border-sky-400/25 text-xs font-medium text-slate-200 hover:border-cyan-300/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">{quality === "high" ? "High FX" : "Smooth"}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#081A2D]/92 border border-sky-400/25 text-slate-200 hover:border-cyan-300/50 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
          </button>
        </div>
      </div>

      {/* Center / Right-offset Hero Lockup */}
      <div className="flex-1 flex items-center justify-center lg:justify-end lg:pr-10 xl:pr-16">
        <div className="w-full max-w-xl pointer-events-auto bg-[#061322]/90 border border-sky-400/20 rounded-2xl p-6 sm:p-8 shadow-2xl">
          {/* Brand Title Lockup */}
          <div className="flex items-center gap-4 mb-5">
            <PelagiaLogoMark className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 animate-float-slow" />
            <div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-none">
                ANGEL FISH
              </h1>
              <p className="text-sm text-cyan-200/85 mt-1.5 font-medium">
                Obscure answers sink deeper. Common ones float.
              </p>
            </div>
          </div>

          {/* 5 Mode Selector Tabs */}
          <div className="grid grid-cols-5 gap-1 p-1 bg-[#040B14]/85 border border-sky-400/15 rounded-xl mb-5">
            {(
              [
                { id: "daily", label: "Daily", icon: Compass },
                { id: "endless", label: "Unlimited", icon: InfinityIcon },
                { id: "party", label: "Party", icon: Flame },
                { id: "archive", label: "Archive", icon: Archive },
                { id: "themed", label: "Themed", icon: Layers },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = selectedMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectMode(id)}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1 px-1.5 py-2 min-h-[42px] rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-cyan-400 text-[#04101E] shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Mode Details Panel */}
          <div className="mb-5 min-h-[126px]">
            {selectedMode === "daily" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Global UTC {todayKey}</span>
                  <span className="font-mono-num text-cyan-300">Next reset in {utcCountdown}</span>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  7 worldwide prompts · 25s timer. Every point sinks{" "}
                  <span className="font-mono-num text-cyan-300 font-semibold">10m</span> toward the{" "}
                  <span className="font-mono-num text-amber-300 font-semibold">7,000m</span> Hadal Trench.
                </p>
                {todayResult ? (
                  <div className="text-xs text-cyan-200/95 font-medium">
                    Today logged: <span className="font-mono-num text-white">{todayResult.depth.toLocaleString()}m</span>
                    <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
                    <span className="font-mono-num">{todayResult.score}/700 pts</span>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 leading-relaxed">
                    Plankton 10 · Too Clever 15 · Schooler 30 · Rare 60 · Deep Cut 85 · One in a Krillion 100
                  </div>
                )}
              </div>
            )}

            {selectedMode === "endless" && (
              <div className="space-y-3">
                <p className="text-sm text-slate-300 leading-relaxed">
                  Unlimited randomized prompts with <span className="text-rose-300 font-semibold">3 Hull Hearts</span>.
                  Landing a <span className="text-amber-300 font-semibold">One in a Krillion</span> repairs +1 heart.
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-slate-400 mr-1">Timer:</span>
                  {(
                    [
                      { id: "standard", label: "Standard 25s" },
                      { id: "blitz", label: "Blitz 15s" },
                      { id: "zen", label: "Zen ∞" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangePace(opt.id)}
                      className={`px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        pace === opt.id
                          ? "bg-sky-400/20 text-cyan-200 border border-cyan-400/40"
                          : "bg-white/5 text-slate-400 hover:text-slate-200 border border-transparent"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedMode === "party" && (
              <div className="space-y-2.5">
                <p className="text-sm text-slate-300 leading-relaxed">
                  Real-time multiplayer rooms via Room Code or shareable invite link. Play{" "}
                  <span className="text-amber-300 font-semibold">Puffer Pass</span> or{" "}
                  <span className="text-cyan-300 font-semibold">5-Round Dive Race</span>.
                </p>
                <div className="text-xs text-slate-400">
                  Supports up to 8 divers · Optional AI Practice Bots for solo warm-ups
                </div>
              </div>
            )}

            {selectedMode === "archive" && (
              <div className="space-y-2.5">
                <div className="text-xs text-slate-400">Replay past 14 UTC Daily Challenges (unranked):</div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {archiveDates.map((d) => {
                    const done = stats.completedDailyScores[d];
                    const selected = selectedArchiveDate === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onSelectArchiveDate(d)}
                        className={`px-1.5 py-2 rounded-lg border text-[11px] font-mono-num cursor-pointer ${
                          selected
                            ? "bg-cyan-400 text-[#04101E] border-cyan-300 font-bold"
                            : done
                              ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-200"
                              : "bg-[#040B14] border-white/10 text-slate-300 hover:border-cyan-400/40"
                        }`}
                      >
                        {d.slice(5)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedMode === "themed" && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {THEME_PACKS.map((pack) => {
                  const active = selectedTheme === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => onSelectTheme(pack.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? "bg-cyan-400/15 border-cyan-400 text-white"
                          : "bg-[#040B14] border-white/10 text-slate-300 hover:border-sky-400/40"
                      }`}
                    >
                      <div className="text-xs font-bold truncate">{pack.name}</div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{pack.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={handlePrimaryStart}
            className="w-full py-3.5 px-6 min-h-[48px] rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 active:scale-[0.99] text-[#04101E] font-display font-bold text-sm sm:text-base tracking-wide shadow-lg shadow-cyan-500/20 transition-all cursor-pointer whitespace-nowrap"
          >
            {selectedMode === "daily"
              ? todayResult
                ? "Replay Today's Daily Dive"
                : "Start Daily Dive"
              : selectedMode === "endless"
                ? "Start Unlimited Dive"
                : selectedMode === "party"
                  ? "Enter Multiplayer Party"
                  : selectedMode === "archive"
                    ? `Dive Archive (${selectedArchiveDate.slice(5)})`
                    : `Start ${THEME_PACKS.find((t) => t.id === selectedTheme)?.name ?? "Themed"} Dive`}
          </button>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="text-center text-xs text-slate-400/90 pointer-events-none select-none pb-1">
        Type answer · Enter Submit · Tab Fix spelling · Esc Pause
      </div>
    </div>
  );
}
