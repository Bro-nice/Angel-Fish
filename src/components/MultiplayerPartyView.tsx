import { Bot, Check, Copy, Crown, Flame, LogOut, Play, Shield, Users, Waves } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { soundEngine } from "../audio/soundEngine";
import type { RarityTier } from "../types/game";
import { getTierColor } from "../types/game";
import { PixelPufferSvg } from "./Icons";

interface PartyPlayerState {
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
}

interface PartyRoomState {
  code: string;
  hostId: string;
  variant: "puffer" | "race";
  phase: "LOBBY" | "ACTIVE" | "ROUND_REVEAL" | "FINISHED";
  currentRound: number;
  totalRounds: number;
  prompt: {
    id: string;
    prompt: string;
    category: string;
    surfaceExample: string;
    abyssalExample: string;
  } | null;
  currentTurnPlayerId: string | null;
  fuseTimeLeft: number;
  fuseMax: number;
  roundTimeLeft: number;
  passCount: number;
  usedAnswers: string[];
  feed: Array<{ id: string; playerName: string; text: string; tier?: RarityTier | "Missed"; color?: string }>;
  players: PartyPlayerState[];
}

interface MultiplayerPartyViewProps {
  defaultPlayerName: string;
  defaultColor: string;
  initialRoomCode?: string | null;
  onBurst: (colorHex: string, intensity: number) => void;
  onDepthChange: (depth: number) => void;
  onFinishParty: (won: boolean, score: number, depth: number, bestAnswer: { text: string; tier: RarityTier } | null) => void;
  onExit: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const EMOTES = ["🌊", "🔥", "👑", "💥", "🐡", "⚡"];

export function MultiplayerPartyView({
  defaultPlayerName,
  defaultColor,
  initialRoomCode,
  onBurst,
  onDepthChange,
  onFinishParty,
  onExit,
}: MultiplayerPartyViewProps) {
  const wsRef = useRef<WebSocket | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recordedFinishRef = useRef(false);

  const [connStatus, setConnStatus] = useState<"connecting" | "open" | "closed">("connecting");
  const [playerName, setPlayerName] = useState(defaultPlayerName || "Diver");
  const [joinCode, setJoinCode] = useState(initialRoomCode || "");
  const [selectedVariant, setSelectedVariant] = useState<"puffer" | "race">("puffer");
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<PartyRoomState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [answerInput, setAnswerInput] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnStatus("open");
      if (initialRoomCode) {
        ws.send(
          JSON.stringify({
            type: "join_room",
            roomCode: initialRoomCode,
            playerName: defaultPlayerName || "Diver",
            color: defaultColor,
          })
        );
      }
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as {
          type: string;
          playerId?: string;
          message?: string;
          state?: PartyRoomState;
        };
        if (msg.type === "joined" && msg.playerId) {
          setMyPlayerId(msg.playerId);
          setErrorMsg(null);
        } else if (msg.type === "action_error" && msg.message) {
          setErrorMsg(msg.message);
          soundEngine.playMiss();
        } else if (msg.type === "room_state" && msg.state) {
          setRoom(msg.state);
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      setConnStatus("closed");
    };

    return () => {
      ws.close();
    };
  }, [initialRoomCode, defaultPlayerName, defaultColor]);

  // React to room state changes (audio/bursts/depth/summary recording)
  const myPlayer = room?.players.find((p) => p.id === myPlayerId) ?? null;
  const isHost = Boolean(room && myPlayerId && room.hostId === myPlayerId);
  const isMyTurn =
    room?.variant === "puffer"
      ? room.phase === "ACTIVE" && room.currentTurnPlayerId === myPlayerId && Boolean(myPlayer?.alive)
      : room?.phase === "ACTIVE" && Boolean(myPlayer && !myPlayer.submittedThisRound);

  useEffect(() => {
    if (myPlayer) {
      onDepthChange(Math.max(400, myPlayer.depth));
    }
  }, [myPlayer, onDepthChange]);

  useEffect(() => {
    if (isMyTurn) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isMyTurn, room?.currentRound, room?.currentTurnPlayerId]);

  useEffect(() => {
    if (!room) return;
    if (room.phase === "ACTIVE") {
      recordedFinishRef.current = false;
    }
    if (room.phase === "FINISHED" && !recordedFinishRef.current && myPlayer) {
      recordedFinishRef.current = true;
      const sorted = [...room.players].sort((a, b) =>
        room.variant === "puffer"
          ? Number(b.alive) - Number(a.alive) || b.score - a.score
          : b.score - a.score
      );
      const won = sorted[0]?.id === myPlayer.id;
      if (won) {
        soundEngine.playTierReward("One in a Krillion");
        onBurst("#FACC15", 1.0);
      }
      const best =
        myPlayer.lastAnswer && myPlayer.lastTier && myPlayer.lastTier !== "Missed"
          ? { text: myPlayer.lastAnswer, tier: myPlayer.lastTier }
          : null;
      onFinishParty(won, myPlayer.score, myPlayer.depth, best);
    }
  }, [room, myPlayer, onBurst, onFinishParty]);

  const sendWS = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleCreateRoom = () => {
    setErrorMsg(null);
    sendWS({
      type: "create_room",
      playerName: playerName.trim() || "Diver",
      color: defaultColor,
      variant: selectedVariant,
    });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setErrorMsg(null);
    sendWS({
      type: "join_room",
      roomCode: joinCode.trim().toUpperCase(),
      playerName: playerName.trim() || "Diver",
      color: defaultColor,
    });
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmitAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = answerInput.trim();
    if (!trimmed || !isMyTurn) return;
    setErrorMsg(null);
    sendWS({ type: "submit_answer", answer: trimmed });
    setAnswerInput("");
  };

  // 1. No Room Yet -> Create / Join Screen
  if (!room) {
    return (
      <div className="relative z-20 h-[100dvh] w-full flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#061322]/96 border border-cyan-400/35 rounded-xl p-6 shadow-2xl space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg text-white">MULTIPLAYER PARTY</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Real-time WebSocket rooms · {connStatus === "open" ? "Connected" : "Connecting..."}
              </p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Surface</span>
            </button>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5" htmlFor="party-name">
              Diver Callsign
            </label>
            <input
              id="party-name"
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg bg-[#040B14] border border-sky-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Create Room Section */}
          <div className="p-4 rounded-xl bg-[#040B14] border border-white/10 space-y-3">
            <div className="text-xs font-semibold text-cyan-300">Host a New Room</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedVariant("puffer")}
                className={`p-2.5 min-h-[42px] rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedVariant === "puffer"
                    ? "bg-amber-400/15 border-amber-400/50 text-amber-200"
                    : "bg-white/5 border-transparent text-slate-400 hover:text-white"
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Puffer Pass</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedVariant("race")}
                className={`p-2.5 min-h-[42px] rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedVariant === "race"
                    ? "bg-cyan-400/15 border-cyan-400/50 text-cyan-200"
                    : "bg-white/5 border-transparent text-slate-400 hover:text-white"
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                <span>5-Round Race</span>
              </button>
            </div>
            <button
              type="button"
              disabled={connStatus !== "open"}
              onClick={handleCreateRoom}
              className="w-full py-3 min-h-[44px] rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#04101E] font-display text-xs font-bold cursor-pointer"
            >
              Create Room
            </button>
          </div>

          {/* Join by Code */}
          <form onSubmit={handleJoinRoom} className="space-y-2">
            <label className="block text-xs text-slate-300" htmlFor="join-code">
              Or Join Friend&apos;s Room Code
            </label>
            <div className="flex gap-2">
              <input
                id="join-code"
                type="text"
                maxLength={6}
                placeholder="E.g. K7P4M"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="flex-1 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-[#040B14] border border-sky-400/30 font-mono-num uppercase text-sm text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={connStatus !== "open" || !joinCode.trim()}
                className="px-4 py-2.5 min-h-[42px] rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
              >
                Join
              </button>
            </div>
          </form>

          {errorMsg && <div className="text-xs text-rose-300 font-medium">{errorMsg}</div>}
        </div>
      </div>
    );
  }

  // 2. Room Lobby
  if (room.phase === "LOBBY") {
    const botCount = room.players.filter((p) => p.isBot).length;
    return (
      <div className="relative z-20 h-[100dvh] w-full flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-[#061322]/96 border border-cyan-400/35 rounded-xl p-6 shadow-2xl space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-cyan-300 font-semibold">Party Room Ready</div>
              <div className="flex items-center gap-3 mt-1">
                <h2 className="font-display text-2xl text-white tracking-wider">{room.code}</h2>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-cyan-400/15 border border-cyan-400/35 text-xs text-cyan-200 hover:bg-cyan-400/25 cursor-pointer"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedInvite ? "Link Copied!" : "Copy Invite"}</span>
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
          </div>

          {isHost && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => sendWS({ type: "set_variant", variant: "puffer" })}
                className={`p-2.5 min-h-[42px] rounded-lg border text-xs font-semibold cursor-pointer ${
                  room.variant === "puffer"
                    ? "bg-amber-400/15 border-amber-400/50 text-amber-200"
                    : "bg-[#040B14] border-white/10 text-slate-400"
                }`}
              >
                Puffer Pass (Elimination)
              </button>
              <button
                type="button"
                onClick={() => sendWS({ type: "set_variant", variant: "race" })}
                className={`p-2.5 min-h-[42px] rounded-lg border text-xs font-semibold cursor-pointer ${
                  room.variant === "race"
                    ? "bg-cyan-400/15 border-cyan-400/50 text-cyan-200"
                    : "bg-[#040B14] border-white/10 text-slate-400"
                }`}
              >
                5-Round Dive Race
              </button>
            </div>
          )}

          {/* Connected Players */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-cyan-300" />
                Divers ({room.players.length}/8)
              </span>
              {isHost && (
                <div className="flex items-center gap-2">
                  {botCount > 0 && (
                    <button
                      type="button"
                      onClick={() => sendWS({ type: "remove_ai_practice" })}
                      className="text-xs text-rose-300 hover:underline cursor-pointer"
                    >
                      - Remove AI Bot
                    </button>
                  )}
                  {botCount < 3 && (
                    <button
                      type="button"
                      onClick={() => sendWS({ type: "add_ai_practice" })}
                      className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:underline cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>+ AI Practice Bot</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-lg bg-[#040B14] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="text-sm font-semibold text-white truncate">{p.name}</span>
                  </div>
                  {p.id === room.hostId && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                </div>
              ))}
            </div>
          </div>

          {errorMsg && <div className="text-xs text-rose-300 font-medium">{errorMsg}</div>}

          {isHost ? (
            <button
              type="button"
              onClick={() => sendWS({ type: "start_game", variant: room.variant })}
              className="w-full py-3.5 min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#04101E] font-display text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Launch {room.variant === "puffer" ? "Puffer Pass" : "Dive Race"}</span>
            </button>
          ) : (
            <div className="text-center text-xs text-slate-400 py-2">
              Waiting for host to launch the dive...
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. Finished Match Podium
  if (room.phase === "FINISHED") {
    const ranked = [...room.players].sort((a, b) =>
      room.variant === "puffer"
        ? Number(b.alive) - Number(a.alive) || b.score - a.score
        : b.score - a.score
    );
    const winner = ranked[0];
    return (
      <div className="relative z-20 h-[100dvh] w-full flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-[#061322]/96 border border-amber-400/40 rounded-xl p-6 shadow-2xl space-y-5">
          <div className="text-center space-y-1">
            <Crown className="w-10 h-10 text-amber-300 mx-auto" />
            <div className="text-xs text-amber-300 font-semibold">
              {room.variant === "puffer" ? "Puffer Pass Complete" : "5-Round Dive Race Complete"}
            </div>
            <h2 className="font-display text-2xl text-white">
              {winner?.id === myPlayerId ? "YOU WIN THE DIVE!" : `${winner?.name ?? "Diver"} Wins!`}
            </h2>
          </div>

          <div className="divide-y divide-white/10 bg-[#040B14] border border-white/10 rounded-xl px-4">
            {ranked.map((p, idx) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono-num text-sm font-bold text-slate-400 w-5">#{idx + 1}</span>
                  <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: p.color }} />
                  <span className="text-sm font-semibold text-white truncate">{p.name}</span>
                </div>
                <div className="text-right font-mono-num text-sm">
                  <span className="text-cyan-300 font-bold">{p.depth.toLocaleString()}m</span>
                  <span className="text-slate-500 mx-1.5">·</span>
                  <span className="text-amber-300">{p.score} pts</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onExit}
              className="flex-1 py-3 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
            >
              Surface
            </button>
            {isHost && (
              <button
                type="button"
                onClick={() => sendWS({ type: "start_game", variant: room.variant })}
                className="flex-1 py-3 min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#04101E] font-display text-xs font-bold cursor-pointer"
              >
                Rematch
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. Active / Reveal Match View
  const fuseRatio = room.fuseMax > 0 ? Math.max(0, Math.min(1, room.fuseTimeLeft / room.fuseMax)) : 0;
  const inflation = room.variant === "puffer" ? 1 - fuseRatio : 0.2;

  return (
    <div className="relative z-20 h-[100dvh] w-full flex flex-col justify-between p-3 sm:p-6 pointer-events-none">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 pointer-events-auto">
        <div className="bg-[#061322]/92 border border-sky-400/25 rounded-xl px-4 py-2 flex items-center gap-3">
          <span className="font-display text-xs text-amber-300">ROOM {room.code}</span>
          <span className="text-slate-600">·</span>
          <span className="font-mono-num text-xs text-slate-200">
            {room.variant === "puffer" ? `Passes ${room.passCount}` : `Round ${room.currentRound}/${room.totalRounds}`}
          </span>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-[#061322]/92 border border-sky-400/25 text-xs text-slate-200 hover:border-rose-400/50 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave Room</span>
        </button>
      </div>

      {/* Main Arena */}
      <div className="flex-1 flex flex-col items-center justify-center gap-4 max-w-3xl w-full mx-auto">
        {/* Player Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full pointer-events-auto">
          {room.players.map((p) => {
            const activeTurn = room.variant === "puffer" && room.currentTurnPlayerId === p.id && p.alive;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border transition-all ${
                  !p.alive
                    ? "bg-[#040B14]/60 border-white/5 opacity-45"
                    : activeTurn
                      ? "bg-[#0A223D] border-amber-400 shadow-lg"
                      : "bg-[#061322]/92 border-sky-400/20"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="text-xs font-bold text-white truncate">{p.name}</span>
                  </div>
                  {p.shielded && <Shield className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                </div>
                <div className="font-mono-num text-xs text-cyan-300">{p.depth.toLocaleString()}m</div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {p.lastAnswer ? `${p.lastAnswer} (${p.lastTier})` : p.alive ? "Ready" : "Eliminated"}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Prompt Card */}
        {room.prompt && (
          <div className="w-full bg-[#061322]/94 border-2 border-sky-400/25 rounded-2xl p-5 sm:p-6 shadow-2xl pointer-events-auto space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-cyan-300 mb-1">{room.prompt.category}</div>
                <h3 className="font-display text-lg sm:text-2xl text-white leading-snug">{room.prompt.prompt}</h3>
              </div>

              {room.variant === "puffer" ? (
                <div className="flex flex-col items-center shrink-0">
                  <PixelPufferSvg inflation={inflation} angry={room.fuseTimeLeft < 3.5} className="w-16 h-16" />
                  <span
                    className={`font-mono-num text-sm font-bold ${
                      room.fuseTimeLeft < 3.5 ? "text-rose-300" : "text-amber-300"
                    }`}
                  >
                    {room.fuseTimeLeft.toFixed(1)}s
                  </span>
                </div>
              ) : (
                <div className="px-3.5 py-2 rounded-xl bg-[#040B14] border border-cyan-400/30 font-mono-num text-lg font-bold text-cyan-300 shrink-0">
                  {room.phase === "ROUND_REVEAL" ? "Next..." : `${room.roundTimeLeft}s`}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitAnswer} className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                disabled={!isMyTurn}
                value={answerInput}
                onChange={(e) => {
                  setAnswerInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={
                  isMyTurn
                    ? "Type an unused valid answer..."
                    : room.variant === "puffer"
                      ? `Waiting for ${room.players.find((p) => p.id === room.currentTurnPlayerId)?.name ?? "diver"}...`
                      : "Answer locked in! Waiting for others..."
                }
                className="flex-1 min-w-0 px-4 py-3 min-h-[46px] rounded-xl bg-[#040B14] border border-sky-400/30 text-sm text-white placeholder:text-slate-500 disabled:opacity-55 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={!isMyTurn || !answerInput.trim()}
                className="px-5 py-3 min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#04101E] font-display text-xs font-bold cursor-pointer"
              >
                Send
              </button>
            </form>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs text-rose-300 font-medium min-h-[18px]">{errorMsg || ""}</div>
              <div className="flex items-center gap-1.5">
                {EMOTES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => sendWS({ type: "chat_emote", emote: em })}
                    className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-sm cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            {room.feed.length > 0 && (
              <div className="pt-2 border-t border-white/10 max-h-24 overflow-y-auto space-y-1">
                {room.feed.slice(0, 5).map((item) => {
                  const tc = item.tier ? getTierColor(item.tier) : null;
                  return (
                    <div key={item.id} className="text-xs flex items-center justify-between gap-2">
                      <span className="text-slate-300 truncate">
                        <strong style={{ color: item.color || "#38BDF8" }}>{item.playerName}:</strong> {item.text}
                      </span>
                      {tc && item.tier && <span className={`shrink-0 ${tc.text}`}>{item.tier}</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="h-2" />
    </div>
  );
}
