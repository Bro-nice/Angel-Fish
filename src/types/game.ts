export type GameMode = "daily" | "endless" | "party" | "archive" | "themed";

export type PaceMode = "standard" | "blitz" | "zen";

export type ThemePackId =
  | "science"
  | "geography"
  | "animals"
  | "cinema_gaming"
  | "history_myth"
  | "food_culture";

export type GamePhase =
  | "TITLE"
  | "PREVIEW"
  | "ACTIVE"
  | "ROUND_RESULT"
  | "PAUSED"
  | "SUMMARY"
  | "PARTY_LOBBY"
  | "PARTY_PLAY";

export type RarityTier =
  | "Plankton"
  | "Too Clever"
  | "Schooler"
  | "Rare"
  | "Deep Cut"
  | "One in a Krillion";

export type GraphicsQuality = "high" | "smooth";

export interface AnswerEntry {
  name: string;
  aliases?: string[];
  score: number; // 10, 15, 30, 60, 85, 100
  tier: RarityTier;
  fact?: string;
}

export interface PromptItem {
  id: string;
  prompt: string;
  category: string;
  themeGroup: ThemePackId;
  hint: string;
  surfaceExample: string;
  abyssalExample: string;
  answers: AnswerEntry[];
}

export interface RoundResult {
  roundIndex: number;
  promptId: string;
  promptText: string;
  category: string;
  playerAnswer: string;
  canonicalAnswer: string;
  valid: boolean;
  timedOut: boolean;
  skipped: boolean;
  score: number; // 0, 10, 15, 30, 60, 85, 100
  metersGained: number; // score * 10
  tier: RarityTier | "Missed";
  fact: string;
  surfaceExample: string;
  abyssalExample: string;
  responseTimeMs: number;
}

export interface OceanZone {
  name: string;
  subtitle: string;
  minDepth: number;
  accentHex: string;
  bgTop: string;
  bgBottom: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  friendCode: string;
  avatarColor: string;
  bestDepth: number;
  bestDailyScore: number;
  dailyStreak: number;
  lastDailyDate: string;
  totalDives: number;
  krillionCount: number;
  achievements: string[];
}

export interface DailyLeaderboardEntry {
  id: string;
  uid: string;
  displayName: string;
  avatarColor: string;
  dateKey: string;
  score: number;
  depth: number;
  krillionHits: number;
  tiers: string[];
}

export interface FriendLink {
  id: string;
  users: string[];
  senderId: string;
  receiverId: string;
  senderName: string;
  receiverName: string;
  status: "pending" | "accepted";
}

export interface ChallengeInvite {
  id: string;
  creatorId: string;
  creatorName: string;
  targetId: string;
  mode: "daily" | "themed" | "party";
  seedKey: string;
  creatorScore: number;
  creatorDepth: number;
  status: "open" | "completed";
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  badgeColor: string;
}

export interface DiveRecord {
  id: string;
  mode: GameMode;
  date: string;
  totalScore: number;
  totalDepth: number;
  roundsPlayed: number;
  bestTier: RarityTier | "Missed";
}

export interface RareDiscovery {
  answer: string;
  prompt: string;
  tier: RarityTier;
  score: number;
  date: string;
}

export interface SavedStats {
  bestDepth: number;
  bestScore: number;
  endlessBestDepth: number;
  partyWins: number;
  totalDives: number;
  krillionCount: number;
  dailyStreak: number;
  lastDailyDate: string | null;
  achievements: string[];
  completedDailyScores: Record<string, { score: number; depth: number; results: RoundResult[] }>;
  rareDiscoveries: RareDiscovery[];
  recentDives: DiveRecord[];
}

export const OCEAN_ZONES: OceanZone[] = [
  { name: "Sunlight Zone", subtitle: "0m · Reef Shelf", minDepth: 0, accentHex: "#38BDF8", bgTop: "#0D4E78", bgBottom: "#08304F" },
  { name: "Twilight Zone", subtitle: "200m · Mesopelagic", minDepth: 200, accentHex: "#22D3EE", bgTop: "#08304F", bgBottom: "#051E38" },
  { name: "Midnight Zone", subtitle: "1,000m · Bathypelagic", minDepth: 1000, accentHex: "#818CF8", bgTop: "#051933", bgBottom: "#030E21" },
  { name: "Abyssal Zone", subtitle: "4,000m · Thermal Vents", minDepth: 4000, accentHex: "#E879F9", bgTop: "#040D1E", bgBottom: "#020612" },
  { name: "Hadal Trench", subtitle: "6,000m+ · Deep Core", minDepth: 6000, accentHex: "#FACC15", bgTop: "#030714", bgBottom: "#010308" },
];

export const THEME_PACKS: Array<{ id: ThemePackId; name: string; subtitle: string }> = [
  { id: "science", name: "Science & Cosmos", subtitle: "Elements, moons, clouds & bones" },
  { id: "geography", name: "World Geography", subtitle: "Nations, capitals, deserts & rivers" },
  { id: "animals", name: "Animals & Ocean", subtitle: "Deep-sea fauna, dogs & dinosaurs" },
  { id: "cinema_gaming", name: "Movies & Gaming", subtitle: "Animation, consoles & tabletop" },
  { id: "history_myth", name: "History & Myth", subtitle: "Nobelists, legends & landmarks" },
  { id: "food_culture", name: "Food & Culture", subtitle: "Pasta, cheese, coffee, music & sports" },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first_plunge", name: "First Plunge", description: "Complete your first Pelagia dive", badgeColor: "#38BDF8" },
  { id: "twilight_diver", name: "Twilight Diver", description: "Reach the Twilight Zone (200m+)", badgeColor: "#22D3EE" },
  { id: "midnight_explorer", name: "Midnight Explorer", description: "Descend past 1,000m in one run", badgeColor: "#818CF8" },
  { id: "abyssal_voyager", name: "Abyssal Voyager", description: "Descend past 4,000m in one run", badgeColor: "#E879F9" },
  { id: "hadal_legend", name: "Hadal Legend", description: "Reach 6,000m+ in the Hadal Trench", badgeColor: "#FACC15" },
  { id: "krillion_find", name: "One in a Krillion", description: "Score a 100-pt Krillion answer", badgeColor: "#FACC15" },
  { id: "deep_scholar", name: "Deep Scholar", description: "Find 3+ Rare or higher answers in one dive", badgeColor: "#34D399" },
  { id: "streak_3", name: "Tide Keeper", description: "Reach a 3-day Daily Challenge streak", badgeColor: "#FB923C" },
  { id: "streak_7", name: "Oceanic Habit", description: "Reach a 7-day Daily Challenge streak", badgeColor: "#F472B6" },
  { id: "party_champ", name: "Puffer Survivor", description: "Win a Multiplayer Party match", badgeColor: "#FBBF24" },
];

export function getZoneForDepth(depth: number): OceanZone {
  for (let i = OCEAN_ZONES.length - 1; i >= 0; i--) {
    if (depth >= OCEAN_ZONES[i].minDepth) {
      return OCEAN_ZONES[i];
    }
  }
  return OCEAN_ZONES[0];
}

export function normalizeKrillionScore(rawScore: number): { score: number; tier: RarityTier } {
  if (rawScore >= 95) return { score: 100, tier: "One in a Krillion" };
  if (rawScore >= 75) return { score: 85, tier: "Deep Cut" };
  if (rawScore >= 50) return { score: 60, tier: "Rare" };
  if (rawScore >= 25) return { score: 30, tier: "Schooler" };
  if (rawScore >= 13) return { score: 15, tier: "Too Clever" };
  return { score: 10, tier: "Plankton" };
}

export function getTierColor(tier: RarityTier | "Missed"): {
  text: string;
  bg: string;
  border: string;
  particle: string;
  emoji: string;
} {
  switch (tier) {
    case "One in a Krillion":
      return { text: "text-amber-300", bg: "bg-amber-400/15", border: "border-amber-400/50", particle: "#FACC15", emoji: "👑" };
    case "Deep Cut":
      return { text: "text-fuchsia-300", bg: "bg-fuchsia-400/15", border: "border-fuchsia-400/50", particle: "#E879F9", emoji: "💎" };
    case "Rare":
      return { text: "text-cyan-300", bg: "bg-cyan-400/15", border: "border-cyan-400/50", particle: "#22D3EE", emoji: "🌊" };
    case "Schooler":
      return { text: "text-emerald-300", bg: "bg-emerald-400/15", border: "border-emerald-400/45", particle: "#34D399", emoji: "🐟" };
    case "Too Clever":
      return { text: "text-orange-300", bg: "bg-orange-400/15", border: "border-orange-400/45", particle: "#FB923C", emoji: "😏" };
    case "Plankton":
      return { text: "text-slate-200", bg: "bg-slate-400/15", border: "border-slate-400/35", particle: "#CBD5E1", emoji: "🦠" };
    default:
      return { text: "text-rose-300", bg: "bg-rose-500/15", border: "border-rose-500/40", particle: "#FB7185", emoji: "⚓" };
  }
}
