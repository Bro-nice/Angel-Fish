import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocket, WebSocketServer } from "ws";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { PROMPT_BANK } from "./src/data/prompts.ts";
import type { PromptItem, RarityTier } from "./src/types/game.ts";
import { normalizeKrillionScore } from "./src/types/game.ts";
import { evaluateLocalAnswer, normalizeText } from "./src/utils/evaluator.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function evaluateWithAI(
  promptText: string,
  categoryHint: string,
  answer: string
): Promise<{
  valid: boolean;
  canonical: string;
  suggestedCorrection: string | null;
  score: number;
  tier: RarityTier;
  fact: string;
  reason: string;
} | null> {
  const ai = getAIClient();
  if (!ai) return null;

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite",
    contents: `Prompt: "${promptText}" (${categoryHint || "General"})
Answer: "${answer}"

Is Answer factually valid for Prompt? Minor typos/missing accents on valid answers should be accepted (valid=true, put clean spelling in canonical) unless ambiguous.
Score valid answers using Krillion rarity tiers:
- 10: Plankton (most obvious/common)
- 15: Too Clever (tricky answer people think is obscure but everyone guesses)
- 30: Schooler (mid-water, widely known)
- 60: Rare (genuinely uncommon)
- 85: Deep Cut (obscure)
- 100: One in a Krillion (ultra-obscure satisfying gem)
Write a concise 1-sentence fact (max 15 words).`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      systemInstruction: "Fast, accurate Pelagia trivia judge. Return strict JSON.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          valid: { type: Type.BOOLEAN },
          canonical: { type: Type.STRING },
          suggestedCorrection: { type: Type.STRING },
          score: { type: Type.INTEGER },
          fact: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: ["valid", "canonical", "score", "fact", "reason"],
      },
    },
  });

  const raw = (response.text ?? "{}").trim();
  const parsed = JSON.parse(raw) as {
    valid: boolean;
    canonical: string;
    suggestedCorrection?: string;
    score: number;
    fact: string;
    reason: string;
  };

  if (!parsed.valid) {
    return {
      valid: false,
      canonical: parsed.canonical || answer,
      suggestedCorrection:
        parsed.suggestedCorrection && parsed.suggestedCorrection.trim().length > 0
          ? parsed.suggestedCorrection.trim()
          : null,
      score: 0,
      tier: "Plankton",
      fact: "",
      reason: parsed.reason || "Not a valid match for this prompt.",
    };
  }

  const mapped = normalizeKrillionScore(parsed.score || 30);
  return {
    valid: true,
    canonical: parsed.canonical || answer,
    suggestedCorrection: null,
    score: mapped.score,
    tier: mapped.tier,
    fact: parsed.fact || "",
    reason: parsed.reason || "",
  };
}

// =========================================================================
// Authentic Community Popularity Store (promptId -> normalizedAnswer -> count)
// =========================================================================
const POPULARITY_FILE = path.resolve(__dirname, ".pelagia-popularity.json");
const popularityMap = new Map<string, Map<string, { label: string; count: number }>>();

function loadPopularityFromDisk() {
  try {
    if (fs.existsSync(POPULARITY_FILE)) {
      const raw = JSON.parse(fs.readFileSync(POPULARITY_FILE, "utf8")) as Record<
        string,
        Record<string, { label: string; count: number }>
      >;
      for (const [promptId, answers] of Object.entries(raw)) {
        const inner = new Map<string, { label: string; count: number }>();
        for (const [k, v] of Object.entries(answers)) {
          inner.set(k, v);
        }
        popularityMap.set(promptId, inner);
      }
    }
  } catch {
    // ignore read errors
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePopularitySave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const obj: Record<string, Record<string, { label: string; count: number }>> = {};
      for (const [promptId, inner] of popularityMap.entries()) {
        obj[promptId] = Object.fromEntries(inner.entries());
      }
      fs.writeFileSync(POPULARITY_FILE, JSON.stringify(obj), "utf8");
    } catch {
      // ignore disk write issues in read-only environments
    }
  }, 1500);
}

function recordAnswerPopularity(promptId: string, canonical: string): {
  totalSubmissions: number;
  answerCount: number;
  pickPercentage: number;
} {
  const norm = normalizeText(canonical);
  let inner = popularityMap.get(promptId);
  if (!inner) {
    inner = new Map();
    popularityMap.set(promptId, inner);
  }
  const existing = inner.get(norm);
  if (existing) {
    existing.count += 1;
  } else {
    inner.set(norm, { label: canonical, count: 1 });
  }
  let total = 0;
  for (const v of inner.values()) {
    total += v.count;
  }
  const count = inner.get(norm)?.count ?? 1;
  schedulePopularitySave();
  return {
    totalSubmissions: total,
    answerCount: count,
    pickPercentage: total > 0 ? Math.max(1, Math.round((count / total) * 100)) : 100,
  };
}

function getPromptPopularityStats(promptId: string) {
  const inner = popularityMap.get(promptId);
  if (!inner) return { totalSubmissions: 0, topAnswers: [] as Array<{ label: string; count: number; pct: number }> };
  let total = 0;
  for (const v of inner.values()) total += v.count;
  const topAnswers = Array.from(inner.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((item) => ({
      label: item.label,
      count: item.count,
      pct: total > 0 ? Math.round((item.count / total) * 100) : 0,
    }));
  return { totalSubmissions: total, topAnswers };
}

// =========================================================================
// Server-Authoritative Multiplayer Party Rooms (WebSocket /ws)
// =========================================================================
type PartyVariant = "puffer" | "race";
type RoomPhase = "LOBBY" | "ACTIVE" | "ROUND_REVEAL" | "FINISHED";

interface PartyPlayer {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  connected: boolean;
  alive: boolean;
  shielded: boolean;
  score: number;
  depth: number;
  lastAnswer: string | null;
  lastTier: RarityTier | "Missed" | null;
  lastPoints: number;
  submittedThisRound: boolean;
  ws: WebSocket | null;
}

interface PartyFeedItem {
  id: string;
  playerName: string;
  text: string;
  tier?: RarityTier | "Missed";
  color?: string;
}

interface PartyRoom {
  code: string;
  hostId: string;
  variant: PartyVariant;
  phase: RoomPhase;
  players: PartyPlayer[];
  promptQueue: PromptItem[];
  currentPromptIndex: number;
  currentTurnIndex: number; // for puffer pass
  fuseTimeLeft: number;
  fuseMax: number;
  roundTimeLeft: number;
  usedAnswers: Set<string>;
  passCount: number;
  feed: PartyFeedItem[];
  lastActivity: number;
  botCooldown: number;
}

const rooms = new Map<string, PartyRoom>();
const socketToRoom = new Map<WebSocket, { roomCode: string; playerId: string }>();

const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PLAYER_COLORS = ["#22D3EE", "#38BDF8", "#818CF8", "#E879F9", "#FACC15", "#34D399", "#FB923C"];

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 5; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `P${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function shufflePrompts(count: number): PromptItem[] {
  const copy = [...PROMPT_BANK];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function addFeed(room: PartyRoom, playerName: string, text: string, tier?: RarityTier | "Missed", color?: string) {
  room.feed.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    playerName,
    text,
    tier,
    color,
  });
  if (room.feed.length > 14) {
    room.feed.length = 14;
  }
}

function serializeRoom(room: PartyRoom) {
  const currentPrompt = room.promptQueue[room.currentPromptIndex] ?? null;
  return {
    code: room.code,
    hostId: room.hostId,
    variant: room.variant,
    phase: room.phase,
    currentRound: room.currentPromptIndex + 1,
    totalRounds: room.variant === "race" ? 5 : room.promptQueue.length,
    prompt: currentPrompt
      ? {
          id: currentPrompt.id,
          prompt: currentPrompt.prompt,
          category: currentPrompt.category,
          surfaceExample: currentPrompt.surfaceExample,
          abyssalExample: currentPrompt.abyssalExample,
        }
      : null,
    currentTurnPlayerId: room.players[room.currentTurnIndex]?.id ?? null,
    fuseTimeLeft: Number(room.fuseTimeLeft.toFixed(1)),
    fuseMax: room.fuseMax,
    roundTimeLeft: Math.ceil(room.roundTimeLeft),
    passCount: room.passCount,
    usedAnswers: Array.from(room.usedAnswers),
    feed: room.feed,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      isBot: p.isBot,
      connected: p.connected,
      alive: p.alive,
      shielded: p.shielded,
      score: p.score,
      depth: p.depth,
      lastAnswer: p.lastAnswer,
      lastTier: p.lastTier,
      lastPoints: p.lastPoints,
      submittedThisRound: p.submittedThisRound,
    })),
  };
}

function broadcastRoom(room: PartyRoom) {
  const payload = JSON.stringify({ type: "room_state", state: serializeRoom(room) });
  for (const player of room.players) {
    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(payload);
    }
  }
}

function sendToSocket(ws: WebSocket, msg: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function advancePufferTurn(room: PartyRoom) {
  const len = room.players.length;
  for (let step = 1; step <= len; step++) {
    const idx = (room.currentTurnIndex + step) % len;
    if (room.players[idx]?.alive) {
      room.currentTurnIndex = idx;
      return;
    }
  }
}

async function evaluatePartyAnswer(
  prompt: PromptItem,
  rawAnswer: string
): Promise<{ valid: boolean; canonical: string; score: number; tier: RarityTier; reason?: string }> {
  const local = evaluateLocalAnswer(prompt, rawAnswer);
  if (local.matched && local.entry) {
    return {
      valid: true,
      canonical: local.entry.name,
      score: local.entry.score,
      tier: local.entry.tier,
    };
  }
  if (local.typoSuggestion) {
    return {
      valid: false,
      canonical: rawAnswer,
      score: 0,
      tier: "Plankton",
      reason: `Close! Did you mean "${local.typoSuggestion}"?`,
    };
  }
  try {
    const aiRes = await evaluateWithAI(prompt.prompt, prompt.category, rawAnswer);
    if (aiRes && aiRes.valid) {
      return {
        valid: true,
        canonical: aiRes.canonical,
        score: aiRes.score,
        tier: aiRes.tier,
      };
    }
    return {
      valid: false,
      canonical: rawAnswer,
      score: 0,
      tier: "Plankton",
      reason: aiRes?.suggestedCorrection ? `Did you mean "${aiRes.suggestedCorrection}"?` : aiRes?.reason || "Not recognized!",
    };
  } catch {
    return { valid: false, canonical: rawAnswer, score: 0, tier: "Plankton", reason: "Not recognized!" };
  }
}

function startPartyMatch(room: PartyRoom, variant: PartyVariant) {
  room.variant = variant;
  room.promptQueue = shufflePrompts(variant === "race" ? 5 : 12);
  room.currentPromptIndex = 0;
  room.currentTurnIndex = 0;
  room.usedAnswers = new Set();
  room.passCount = 0;
  room.feed = [];
  room.fuseMax = 11;
  room.fuseTimeLeft = 11;
  room.roundTimeLeft = 22;
  room.botCooldown = 1.8;

  for (const p of room.players) {
    p.alive = true;
    p.shielded = false;
    p.score = 0;
    p.depth = 0;
    p.lastAnswer = null;
    p.lastTier = null;
    p.lastPoints = 0;
    p.submittedThisRound = false;
  }

  room.phase = "ACTIVE";
  addFeed(
    room,
    "PELAGIA",
    variant === "race" ? "5-Round Dive Race started!" : "Puffer Pass started! Pass before the fuse pops!"
  );
  broadcastRoom(room);
}

function advanceRaceRound(room: PartyRoom) {
  if (room.currentPromptIndex + 1 >= 5) {
    room.phase = "FINISHED";
    const sorted = [...room.players].sort((a, b) => b.score - a.score);
    if (sorted[0]) {
      addFeed(room, "PELAGIA", `${sorted[0].name} wins the Dive Race with ${sorted[0].depth.toLocaleString()}m!`);
    }
    broadcastRoom(room);
    return;
  }
  room.currentPromptIndex += 1;
  room.roundTimeLeft = 22;
  room.phase = "ACTIVE";
  room.botCooldown = 2.5 + Math.random() * 2;
  for (const p of room.players) {
    p.submittedThisRound = false;
    p.lastAnswer = null;
    p.lastTier = null;
    p.lastPoints = 0;
  }
  broadcastRoom(room);
}

async function handleAcceptedPartyAnswer(
  room: PartyRoom,
  player: PartyPlayer,
  evalRes: { canonical: string; score: number; tier: RarityTier }
) {
  if (room.phase !== "ACTIVE") return;

  if (room.variant === "puffer") {
    if (room.players[room.currentTurnIndex]?.id !== player.id) return;
    const norm = normalizeText(evalRes.canonical);
    if (room.usedAnswers.has(norm)) {
      if (player.ws) {
        sendToSocket(player.ws, { type: "action_error", message: `"${evalRes.canonical}" was already used!` });
      }
      return;
    }
    room.usedAnswers.add(norm);
    room.passCount += 1;
    player.score += evalRes.score;
    player.depth += evalRes.score * 10;
    player.lastAnswer = evalRes.canonical;
    player.lastTier = evalRes.tier;
    player.lastPoints = evalRes.score;

    if (evalRes.score >= 60) {
      player.shielded = true;
    }

    addFeed(
      room,
      player.name,
      `${evalRes.canonical}${evalRes.score >= 60 ? " (Bubble Shield!)" : ""}`,
      evalRes.tier,
      player.color
    );

    const newMax = Math.max(6.5, 11 - room.passCount * 0.28);
    room.fuseMax = newMax;
    room.fuseTimeLeft = Math.min(newMax, room.fuseTimeLeft + 3.2);
    room.botCooldown = 1.3 + Math.random() * 1.4;
    advancePufferTurn(room);
    broadcastRoom(room);
  } else {
    // 5-Round Dive Race: everyone answers the same prompt simultaneously
    if (player.submittedThisRound) return;
    player.submittedThisRound = true;
    player.score += evalRes.score;
    player.depth += evalRes.score * 10;
    player.lastAnswer = evalRes.canonical;
    player.lastTier = evalRes.tier;
    player.lastPoints = evalRes.score;
    addFeed(room, player.name, `${evalRes.canonical} (+${evalRes.score} pts)`, evalRes.tier, player.color);

    const allSubmitted = room.players.every((p) => p.submittedThisRound);
    if (allSubmitted) {
      room.phase = "ROUND_REVEAL";
      room.roundTimeLeft = 3.5;
    }
    broadcastRoom(room);
  }
}

function handlePufferExplosion(room: PartyRoom) {
  const holder = room.players[room.currentTurnIndex];
  if (!holder) return;

  if (holder.shielded) {
    holder.shielded = false;
    addFeed(room, holder.name, "Bubble Shield absorbed the blast!", "Rare", holder.color);
    room.fuseMax = Math.max(6.5, 10.5 - room.passCount * 0.25);
    room.fuseTimeLeft = room.fuseMax;
    advancePufferTurn(room);
    broadcastRoom(room);
    return;
  }

  holder.alive = false;
  addFeed(room, holder.name, "Popped by the Puffer!", "Missed", holder.color);

  const survivors = room.players.filter((p) => p.alive);
  if (survivors.length <= 1) {
    room.phase = "FINISHED";
    if (survivors[0]) {
      survivors[0].score += 100;
      survivors[0].depth += 1000;
      addFeed(room, survivors[0].name, "Last Diver Afloat! (+100 bonus)", "One in a Krillion", survivors[0].color);
    }
    broadcastRoom(room);
    return;
  }

  room.currentPromptIndex = (room.currentPromptIndex + 1) % room.promptQueue.length;
  room.usedAnswers.clear();
  room.fuseMax = 10.5;
  room.fuseTimeLeft = 10.5;
  room.botCooldown = 1.6;
  advancePufferTurn(room);
  broadcastRoom(room);
}

// 100ms Server-Authoritative Party Game Loop
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const anyHumanConnected = room.players.some((p) => !p.isBot && p.connected);
    if (!anyHumanConnected && now - room.lastActivity > 5 * 60 * 1000) {
      rooms.delete(code);
      continue;
    }

    if (room.phase === "ACTIVE") {
      const prompt = room.promptQueue[room.currentPromptIndex];
      if (!prompt) continue;

      if (room.variant === "puffer") {
        room.fuseTimeLeft = Math.max(0, room.fuseTimeLeft - 0.1);
        const holder = room.players[room.currentTurnIndex];
        if (holder && holder.isBot && holder.alive) {
          room.botCooldown -= 0.1;
          if (room.botCooldown <= 0) {
            const unused = prompt.answers.filter((a) => !room.usedAnswers.has(normalizeText(a.name)));
            if (unused.length > 0 && Math.random() < 0.85) {
              const pick = unused[Math.floor(Math.random() * Math.min(unused.length, 16))];
              void handleAcceptedPartyAnswer(room, holder, {
                canonical: pick.name,
                score: pick.score,
                tier: pick.tier,
              });
            } else {
              room.botCooldown = 999; // bot stalls until fuse pops
            }
          }
        }
        if (room.fuseTimeLeft <= 0) {
          handlePufferExplosion(room);
        } else if (Math.round(room.fuseTimeLeft * 10) % 5 === 0) {
          broadcastRoom(room);
        }
      } else {
        // 5-Round Dive Race
        room.roundTimeLeft = Math.max(0, room.roundTimeLeft - 0.1);
        room.botCooldown -= 0.1;
        if (room.botCooldown <= 0) {
          const pendingBots = room.players.filter((p) => p.isBot && !p.submittedThisRound);
          if (pendingBots.length > 0) {
            const bot = pendingBots[0];
            const pool = prompt.answers.slice(0, Math.min(prompt.answers.length, 18));
            const pick = pool[Math.floor(Math.random() * pool.length)];
            if (pick) {
              void handleAcceptedPartyAnswer(room, bot, {
                canonical: pick.name,
                score: pick.score,
                tier: pick.tier,
              });
            }
            room.botCooldown = 1.6 + Math.random() * 2;
          }
        }
        if (room.roundTimeLeft <= 0) {
          room.phase = "ROUND_REVEAL";
          room.roundTimeLeft = 3.5;
          broadcastRoom(room);
        } else if (Math.round(room.roundTimeLeft * 10) % 10 === 0) {
          broadcastRoom(room);
        }
      }
    } else if (room.phase === "ROUND_REVEAL") {
      room.roundTimeLeft = Math.max(0, room.roundTimeLeft - 0.1);
      if (room.roundTimeLeft <= 0) {
        advanceRaceRound(room);
      }
    }
  }
}, 100);

async function startServer() {
  loadPopularityFromDisk();

  const app = express();
  app.use(express.json({ limit: "64kb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, aiAvailable: Boolean(getAIClient()), activeRooms: rooms.size });
  });

  app.post("/api/evaluate", async (req: Request, res: Response) => {
    const { prompt, categoryHint, answer } = req.body as {
      prompt?: string;
      categoryHint?: string;
      answer?: string;
    };

    if (!prompt || !answer || typeof prompt !== "string" || typeof answer !== "string") {
      res.status(400).json({ error: "Missing prompt or answer." });
      return;
    }

    const trimmedAnswer = answer.trim();
    if (!trimmedAnswer || trimmedAnswer.length > 80) {
      res.status(400).json({ error: "Answer must be between 1 and 80 characters." });
      return;
    }

    const ai = getAIClient();
    if (!ai) {
      res.status(503).json({
        error: "AI evaluation unavailable",
        message: "Not in local answer bank.",
      });
      return;
    }

    try {
      const result = await evaluateWithAI(prompt, categoryHint || "General", trimmedAnswer);
      if (!result) {
        res.status(503).json({ error: "AI evaluation unavailable" });
        return;
      }
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to evaluate answer";
      res.status(502).json({ error: "AI evaluation error", message });
    }
  });

  app.post("/api/record-answer", (req: Request, res: Response) => {
    const { promptId, canonical } = req.body as { promptId?: string; canonical?: string };
    if (!promptId || !canonical || typeof promptId !== "string" || typeof canonical !== "string") {
      res.status(400).json({ error: "Invalid payload" });
      return;
    }
    if (promptId.length > 64 || canonical.length > 80) {
      res.status(400).json({ error: "Input too long" });
      return;
    }
    const stat = recordAnswerPopularity(promptId, canonical.trim());
    res.json(stat);
  });

  app.get("/api/popularity/:promptId", (req: Request, res: Response) => {
    const promptId = String(req.params.promptId || "").slice(0, 64);
    res.json(getPromptPopularityStats(promptId));
  });

  app.post("/api/daily/verify", (req: Request, res: Response) => {
    const { dateKey, score, results } = req.body as {
      dateKey?: string;
      score?: number;
      results?: Array<{ score: number; valid: boolean; responseTimeMs?: number }>;
    };
    if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || typeof score !== "number" || !Array.isArray(results)) {
      res.status(400).json({ ok: false, error: "Invalid verification payload" });
      return;
    }
    const validScores = new Set([0, 10, 15, 30, 60, 85, 100]);
    let computedSum = 0;
    let inhumanFastCount = 0;

    for (const r of results.slice(0, 7)) {
      if (typeof r.score !== "number" || !validScores.has(r.score)) {
        res.status(400).json({ ok: false, error: "Invalid round score tier" });
        return;
      }
      if (r.valid) {
        computedSum += r.score;
        if (typeof r.responseTimeMs === "number" && r.responseTimeMs > 0 && r.responseTimeMs < 150) {
          inhumanFastCount += 1;
        }
      }
    }

    if (computedSum !== score || score < 0 || score > 700 || inhumanFastCount >= 4) {
      res.status(400).json({ ok: false, error: "Score integrity check failed" });
      return;
    }

    res.json({ ok: true, verifiedScore: computedSum, verifiedDepth: computedSum * 10 });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws: WebSocket) => {
    ws.on("message", async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || "");

      if (type === "create_room") {
        const playerName = String(msg.playerName || "Diver").trim().slice(0, 20) || "Diver";
        const color = String(msg.color || PLAYER_COLORS[0]).slice(0, 16);
        const variant: PartyVariant = msg.variant === "race" ? "race" : "puffer";
        const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
        const code = generateRoomCode();

        const room: PartyRoom = {
          code,
          hostId: playerId,
          variant,
          phase: "LOBBY",
          players: [
            {
              id: playerId,
              name: playerName,
              color,
              isBot: false,
              connected: true,
              alive: true,
              shielded: false,
              score: 0,
              depth: 0,
              lastAnswer: null,
              lastTier: null,
              lastPoints: 0,
              submittedThisRound: false,
              ws,
            },
          ],
          promptQueue: [],
          currentPromptIndex: 0,
          currentTurnIndex: 0,
          fuseTimeLeft: 11,
          fuseMax: 11,
          roundTimeLeft: 22,
          usedAnswers: new Set(),
          passCount: 0,
          feed: [],
          lastActivity: Date.now(),
          botCooldown: 2,
        };

        rooms.set(code, room);
        socketToRoom.set(ws, { roomCode: code, playerId });
        sendToSocket(ws, { type: "joined", playerId, roomCode: code });
        broadcastRoom(room);
        return;
      }

      if (type === "join_room") {
        const code = String(msg.roomCode || "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "");
        const playerName = String(msg.playerName || "Diver").trim().slice(0, 20) || "Diver";
        const room = rooms.get(code);
        if (!room) {
          sendToSocket(ws, { type: "action_error", message: `Room "${code}" not found.` });
          return;
        }
        if (room.players.length >= 8) {
          sendToSocket(ws, { type: "action_error", message: "Room is full (max 8 divers)." });
          return;
        }
        const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
        const color = String(msg.color || PLAYER_COLORS[room.players.length % PLAYER_COLORS.length]).slice(0, 16);

        room.players.push({
          id: playerId,
          name: playerName,
          color,
          isBot: false,
          connected: true,
          alive: room.phase === "LOBBY",
          shielded: false,
          score: 0,
          depth: 0,
          lastAnswer: null,
          lastTier: null,
          lastPoints: 0,
          submittedThisRound: false,
          ws,
        });
        room.lastActivity = Date.now();
        socketToRoom.set(ws, { roomCode: code, playerId });
        addFeed(room, "PELAGIA", `${playerName} joined the submersible.`);
        sendToSocket(ws, { type: "joined", playerId, roomCode: code });
        broadcastRoom(room);
        return;
      }

      const binding = socketToRoom.get(ws);
      if (!binding) return;
      const room = rooms.get(binding.roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === binding.playerId);
      if (!player) return;
      room.lastActivity = Date.now();

      if (type === "set_variant" && room.hostId === player.id && room.phase === "LOBBY") {
        room.variant = msg.variant === "race" ? "race" : "puffer";
        broadcastRoom(room);
        return;
      }

      if (type === "add_ai_practice" && room.hostId === player.id && room.phase === "LOBBY") {
        const botCount = room.players.filter((p) => p.isBot).length;
        if (botCount >= 3 || room.players.length >= 8) return;
        const botNames = ["CoralBot (AI)", "NautilusBot (AI)", "TrenchBot (AI)"];
        const botId = `bot_${Math.random().toString(36).slice(2, 8)}`;
        room.players.push({
          id: botId,
          name: botNames[botCount] || `Bot ${botCount + 1} (AI)`,
          color: PLAYER_COLORS[room.players.length % PLAYER_COLORS.length],
          isBot: true,
          connected: true,
          alive: true,
          shielded: false,
          score: 0,
          depth: 0,
          lastAnswer: null,
          lastTier: null,
          lastPoints: 0,
          submittedThisRound: false,
          ws: null,
        });
        broadcastRoom(room);
        return;
      }

      if (type === "remove_ai_practice" && room.hostId === player.id && room.phase === "LOBBY") {
        const lastBotIdx = [...room.players].reverse().findIndex((p) => p.isBot);
        if (lastBotIdx !== -1) {
          room.players.splice(room.players.length - 1 - lastBotIdx, 1);
          broadcastRoom(room);
        }
        return;
      }

      if (type === "start_game" && room.hostId === player.id) {
        if (room.players.length < 2) {
          sendToSocket(ws, {
            type: "action_error",
            message: "Invite at least 1 friend or add an AI Practice Bot to start.",
          });
          return;
        }
        const variant: PartyVariant = msg.variant === "race" ? "race" : room.variant;
        startPartyMatch(room, variant);
        return;
      }

      if (type === "submit_answer" && room.phase === "ACTIVE" && player.alive) {
        const answerText = String(msg.answer || "").trim();
        if (!answerText || answerText.length > 80) return;
        const prompt = room.promptQueue[room.currentPromptIndex];
        if (!prompt) return;

        if (room.variant === "puffer" && room.players[room.currentTurnIndex]?.id !== player.id) {
          return;
        }
        if (room.variant === "puffer" && room.usedAnswers.has(normalizeText(answerText))) {
          sendToSocket(ws, { type: "action_error", message: `"${answerText}" was already used!` });
          return;
        }

        const evalRes = await evaluatePartyAnswer(prompt, answerText);
        if (evalRes.valid) {
          await handleAcceptedPartyAnswer(room, player, evalRes);
        } else {
          sendToSocket(ws, { type: "action_error", message: evalRes.reason || "Try another valid answer!" });
        }
        return;
      }

      if (type === "chat_emote") {
        const allowed = ["🌊", "🔥", "👑", "💥", "🐡", "⚡"];
        const emote = String(msg.emote || "");
        if (allowed.includes(emote)) {
          addFeed(room, player.name, emote, undefined, player.color);
          broadcastRoom(room);
        }
      }
    });

    ws.on("close", () => {
      const binding = socketToRoom.get(ws);
      socketToRoom.delete(ws);
      if (!binding) return;
      const room = rooms.get(binding.roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === binding.playerId);
      if (player) {
        player.connected = false;
        player.ws = null;
        if (room.phase === "LOBBY") {
          room.players = room.players.filter((p) => p.id !== player.id);
        }
        if (room.hostId === player.id) {
          const nextHuman = room.players.find((p) => !p.isBot && p.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        broadcastRoom(room);
      }
    });
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Pelagia server + WebSocket listening on port ${PORT}`);
  });
}

startServer();
