import type { DiveRecord, GameMode, RarityTier, RoundResult, SavedStats } from "../types/game";
import { getUtcDateKey } from "../data/prompts";

const STORAGE_KEY = "pelagia_dive_stats_v2";

const DEFAULT_STATS: SavedStats = {
  bestDepth: 0,
  bestScore: 0,
  endlessBestDepth: 0,
  partyWins: 0,
  totalDives: 0,
  krillionCount: 0,
  dailyStreak: 0,
  lastDailyDate: null,
  achievements: [],
  completedDailyScores: {},
  rareDiscoveries: [],
  recentDives: [],
};

export function loadStats(): SavedStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<SavedStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      achievements: parsed.achievements ?? [],
      completedDailyScores: parsed.completedDailyScores ?? {},
      rareDiscoveries: parsed.rareDiscoveries ?? [],
      recentDives: parsed.recentDives ?? [],
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: SavedStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota errors
  }
}

function getYesterdayKey(todayKey: string): string {
  const [y, m, d] = todayKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function evaluateUnlockedAchievements(params: {
  existing: string[];
  totalDepth: number;
  dailyStreak: number;
  results: RoundResult[];
  partyWon: boolean;
  krillionCount: number;
}): { all: string[]; newlyUnlocked: string[] } {
  const set = new Set(params.existing);
  const before = new Set(params.existing);

  set.add("first_plunge");
  if (params.totalDepth >= 200) set.add("twilight_diver");
  if (params.totalDepth >= 1000) set.add("midnight_explorer");
  if (params.totalDepth >= 4000) set.add("abyssal_voyager");
  if (params.totalDepth >= 6000) set.add("hadal_legend");
  if (params.krillionCount > 0 || params.results.some((r) => r.valid && r.score >= 100)) {
    set.add("krillion_find");
  }
  const rareHitsInDive = params.results.filter((r) => r.valid && r.score >= 60).length;
  if (rareHitsInDive >= 3) set.add("deep_scholar");
  if (params.dailyStreak >= 3) set.add("streak_3");
  if (params.dailyStreak >= 7) set.add("streak_7");
  if (params.partyWon) set.add("party_champ");

  const all = Array.from(set);
  const newlyUnlocked = all.filter((id) => !before.has(id));
  return { all, newlyUnlocked };
}

export function recordCompletedDive(
  mode: GameMode,
  totalScore: number,
  totalDepth: number,
  results: RoundResult[],
  partyWon = false,
  customDateKey?: string
): { stats: SavedStats; newlyUnlocked: string[] } {
  const current = loadStats();
  const today = customDateKey ?? getUtcDateKey();

  const bestRound = results.reduce<RoundResult | null>((best, r) => {
    if (!r.valid) return best;
    if (!best || r.score > best.score) return r;
    return best;
  }, null);

  const krillionHitsThisDive = results.filter((r) => r.valid && r.score >= 100).length;

  const newRare = results
    .filter((r) => r.valid && (r.tier === "Deep Cut" || r.tier === "One in a Krillion"))
    .map((r) => ({
      answer: r.canonicalAnswer,
      prompt: r.promptText,
      tier: r.tier as RarityTier,
      score: r.score,
      date: today,
    }));

  const mergedRare = [...newRare, ...current.rareDiscoveries]
    .filter((item, idx, arr) => arr.findIndex((x) => x.answer.toLowerCase() === item.answer.toLowerCase()) === idx)
    .slice(0, 36);

  const diveRecord: DiveRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode,
    date: today,
    totalScore,
    totalDepth,
    roundsPlayed: results.length,
    bestTier: bestRound ? bestRound.tier : "Missed",
  };

  let dailyStreak = current.dailyStreak;
  let lastDailyDate = current.lastDailyDate;
  const completedDailyScores = { ...current.completedDailyScores };

  if (mode === "daily") {
    if (lastDailyDate === today) {
      // already played today
    } else if (lastDailyDate === getYesterdayKey(today)) {
      dailyStreak += 1;
    } else {
      dailyStreak = 1;
    }
    lastDailyDate = today;
    const prev = completedDailyScores[today];
    if (!prev || totalDepth > prev.depth) {
      completedDailyScores[today] = { score: totalScore, depth: totalDepth, results };
    }
  } else if (mode === "archive") {
    const prev = completedDailyScores[today];
    if (!prev || totalDepth > prev.depth) {
      completedDailyScores[today] = { score: totalScore, depth: totalDepth, results };
    }
  }

  const nextKrillionCount = current.krillionCount + krillionHitsThisDive;
  const { all: achievements, newlyUnlocked } = evaluateUnlockedAchievements({
    existing: current.achievements,
    totalDepth,
    dailyStreak,
    results,
    partyWon,
    krillionCount: nextKrillionCount,
  });

  const updated: SavedStats = {
    bestDepth: Math.max(current.bestDepth, totalDepth),
    bestScore: Math.max(current.bestScore, totalScore),
    endlessBestDepth: mode === "endless" ? Math.max(current.endlessBestDepth, totalDepth) : current.endlessBestDepth,
    partyWins: current.partyWins + (partyWon ? 1 : 0),
    totalDives: current.totalDives + 1,
    krillionCount: nextKrillionCount,
    dailyStreak,
    lastDailyDate,
    achievements,
    completedDailyScores,
    rareDiscoveries: mergedRare,
    recentDives: [diveRecord, ...current.recentDives].slice(0, 14),
  };

  saveStats(updated);
  return { stats: updated, newlyUnlocked };
}
