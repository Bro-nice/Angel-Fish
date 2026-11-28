import { Award, Check, Home, RotateCcw, Share2, Swords, Trophy } from "lucide-react";
import { useState } from "react";
import type { ChallengeInvite, GameMode, RoundResult } from "../types/game";
import { ACHIEVEMENTS, getTierColor, getZoneForDepth } from "../types/game";
import { AchievementBadgeSvg } from "./Icons";

interface SummaryModalProps {
  mode: GameMode;
  results: RoundResult[];
  totalScore: number;
  totalDepth: number;
  newlyUnlockedAchievements: string[];
  activeChallenge: ChallengeInvite | null;
  onOpenLeaderboard: () => void;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

function getModeTitle(mode: GameMode): string {
  switch (mode) {
    case "daily":
      return "Daily Dive Complete";
    case "endless":
      return "Unlimited Dive Ended";
    case "archive":
      return "Archive Dive Complete";
    case "themed":
      return "Themed Dive Complete";
    default:
      return "Dive Complete";
  }
}

export function SummaryModal({
  mode,
  results,
  totalScore,
  totalDepth,
  newlyUnlockedAchievements,
  activeChallenge,
  onOpenLeaderboard,
  onPlayAgain,
  onBackToTitle,
}: SummaryModalProps) {
  const [copied, setCopied] = useState(false);
  const zone = getZoneForDepth(totalDepth);
  const maxPossible = mode === "themed" ? 500 : mode === "daily" || mode === "archive" ? 700 : null;

  const bestRound = results.reduce<RoundResult | null>((best, r) => {
    if (!r.valid) return best;
    if (!best || r.score > best.score) return r;
    return best;
  }, null);

  const unlockedDefs = ACHIEVEMENTS.filter((a) => newlyUnlockedAchievements.includes(a.id));

  const handleShare = async () => {
    const line = [
      `ANGEL FISH · ${mode === "daily" ? "Daily Dive" : mode === "archive" ? "Archive Dive" : mode === "themed" ? "Themed Dive" : "Unlimited Dive"}`,
      `🌊 ${totalDepth.toLocaleString()}m (${zone.name})`,
      `⚡ ${totalScore}${maxPossible ? `/${maxPossible}` : ""} pts`,
      results.map((r) => getTierColor(r.tier).emoji).join(" "),
      window.location.origin,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#020812]/80">
      <div className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-[#061322] border border-sky-400/25 rounded-2xl shadow-2xl overflow-hidden animate-pop-in">
        {/* Header */}
        <div className="p-6 pb-4 border-b border-white/10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-cyan-300 mb-1">
                {getModeTitle(mode)}
                <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                <span>{zone.name}</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white font-mono-num">
                {totalDepth.toLocaleString()}m
              </h2>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Score</div>
              <div className="font-mono-num text-2xl font-bold text-amber-300">
                {totalScore}
                {maxPossible ? `/${maxPossible}` : ""}
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {activeChallenge && (
            <div
              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                totalDepth >= activeChallenge.creatorDepth
                  ? "bg-emerald-500/10 border-emerald-400/40 text-emerald-200"
                  : "bg-rose-500/10 border-rose-400/35 text-rose-200"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Swords className="w-4 h-4 shrink-0" />
                <span>
                  {totalDepth >= activeChallenge.creatorDepth
                    ? `Challenge Won! You beat ${activeChallenge.creatorName}'s ${activeChallenge.creatorDepth.toLocaleString()}m!`
                    : `${activeChallenge.creatorName} held the lead (${activeChallenge.creatorDepth.toLocaleString()}m).`}
                </span>
              </div>
            </div>
          )}

          {unlockedDefs.length > 0 && (
            <div className="p-3.5 rounded-xl bg-[#040B14] border border-amber-400/35 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Award className="w-4 h-4" />
                <span>Achievements Unlocked!</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {unlockedDefs.map((ach) => (
                  <div key={ach.id} className="flex items-center gap-2 pr-2 py-1">
                    <AchievementBadgeSvg color={ach.badgeColor} unlocked />
                    <span className="text-xs font-semibold text-white">{ach.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {bestRound && (
            <div className="p-4 rounded-xl bg-[#040B14] border border-amber-400/25 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs text-amber-300 font-semibold">Deepest Find</div>
                <div className="font-display text-lg font-bold text-white truncate">{bestRound.canonicalAnswer}</div>
                <div className="text-xs text-slate-400 truncate">{bestRound.promptText}</div>
              </div>
              <div className="text-right shrink-0">
                <div className={`text-xs font-bold ${getTierColor(bestRound.tier).text}`}>{bestRound.tier}</div>
                <div className="font-mono-num text-base font-bold text-white">+{bestRound.score} pts</div>
              </div>
            </div>
          )}

          <div className="divide-y divide-white/10">
            {results.map((r) => {
              const tc = getTierColor(r.tier);
              return (
                <div key={`${r.roundIndex}-${r.promptId}`} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400 truncate">{r.promptText}</div>
                    <div className="text-sm font-semibold text-white truncate">
                      {r.valid ? r.canonicalAnswer : r.timedOut ? "Timed out" : r.skipped ? "Skipped" : r.playerAnswer || "Missed"}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-xs font-semibold ${tc.text}`}>
                      <span aria-hidden="true" className="mr-1">{tc.emoji}</span>
                      {r.tier}
                    </div>
                    <div className="font-mono-num text-xs text-slate-300">+{r.metersGained.toLocaleString()}m</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="p-5 pt-4 border-t border-white/10 flex flex-wrap sm:flex-nowrap items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-3 min-h-[44px] rounded-xl bg-white/8 hover:bg-white/15 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Share2 className="w-4 h-4 text-cyan-300" />}
            <span>{copied ? "Copied!" : "Share"}</span>
          </button>

          {mode === "daily" && (
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-3 min-h-[44px] rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-sm font-semibold text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4" />
              <span>Ranks</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-3 min-h-[44px] rounded-xl bg-white/8 hover:bg-white/15 text-sm font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>Surface</span>
          </button>

          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full sm:w-auto sm:flex-1 inline-flex items-center justify-center gap-1.5 px-5 py-3 min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#04101E] font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
}
