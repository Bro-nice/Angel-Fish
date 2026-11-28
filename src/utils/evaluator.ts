import type { AnswerEntry, PromptItem, RarityTier } from "../types/game.ts";
import { normalizeKrillionScore } from "../types/game.ts";

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/\bmt\b/g, "mount")
    .replace(/\bst\b/g, "saint")
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripAffixes(norm: string): string {
  return norm
    .replace(/^(the|a|an|mount|river|lake|sea)\s+/, "")
    .replace(/\s+(desert|ocean|sea|river|lake|volcano|island|islands|browser|cheese|fruit|fish|shark|dog|play)$/, "")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

export interface LocalEvalResult {
  matched: boolean;
  entry?: AnswerEntry;
  typoSuggestion?: string;
}

export function evaluateLocalAnswer(prompt: PromptItem, rawInput: string): LocalEvalResult {
  const norm = normalizeText(rawInput);
  if (!norm) return { matched: false };

  const stripped = stripAffixes(norm);

  // 1. Exact & affix-stripped match (< 0.5ms)
  for (const entry of prompt.answers) {
    const candidates = [entry.name, ...(entry.aliases ?? [])];
    for (const c of candidates) {
      const cn = normalizeText(c);
      const cs = stripAffixes(cn);
      if (
        norm === cn ||
        (stripped.length >= 2 && (stripped === cs || stripped === cn)) ||
        norm === cs
      ) {
        return { matched: true, entry };
      }
    }
  }

  // 2. Forgive 1-character typo on words >= 5 chars automatically (like krillion.io),
  //    or suggest correction on 2-char typo on longer words.
  let bestAutoMatch: AnswerEntry | undefined;
  let bestSuggestion: string | undefined;
  let bestDist = Infinity;

  for (const entry of prompt.answers) {
    const candidates = [entry.name, ...(entry.aliases ?? [])];
    for (const c of candidates) {
      const cn = normalizeText(c);
      if (cn.length < 4) continue;
      const dist = levenshtein(norm, cn);
      if (dist === 1 && cn.length >= 5) {
        if (1 < bestDist) {
          bestDist = 1;
          bestAutoMatch = entry;
        }
      } else if (dist <= (cn.length >= 8 ? 2 : 1) && dist < bestDist) {
        bestDist = dist;
        bestSuggestion = entry.name;
      }
    }
  }

  if (bestAutoMatch) {
    return { matched: true, entry: bestAutoMatch };
  }

  if (bestSuggestion) {
    return { matched: false, typoSuggestion: bestSuggestion };
  }

  return { matched: false };
}

export interface ServerEvalResponse {
  valid: boolean;
  canonical: string;
  suggestedCorrection: string | null;
  score: number;
  tier: RarityTier;
  fact: string;
  reason: string;
}

export async function evaluateWithServer(
  prompt: PromptItem,
  rawInput: string
): Promise<ServerEvalResponse | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  try {
    const res = await fetch("/api/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: prompt.prompt,
        categoryHint: prompt.category,
        answer: rawInput,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as ServerEvalResponse;
    if (data.valid) {
      const normalized = normalizeKrillionScore(data.score);
      return {
        ...data,
        score: normalized.score,
        tier: normalized.tier,
      };
    }
    return data;
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

export async function recordAnswerPopularity(
  promptId: string,
  canonical: string
): Promise<{ totalSubmissions: number; answerCount: number; pickPercentage: number } | null> {
  try {
    const res = await fetch("/api/record-answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ promptId, canonical }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { totalSubmissions: number; answerCount: number; pickPercentage: number };
  } catch {
    return null;
  }
}

export async function fetchPromptPopularity(
  promptId: string
): Promise<{ totalSubmissions: number; topAnswers: Array<{ label: string; count: number; pct: number }> } | null> {
  try {
    const res = await fetch(`/api/popularity/${encodeURIComponent(promptId)}`);
    if (!res.ok) return null;
    return (await res.json()) as {
      totalSubmissions: number;
      topAnswers: Array<{ label: string; count: number; pct: number }>;
    };
  } catch {
    return null;
  }
}
