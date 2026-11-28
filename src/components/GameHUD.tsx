import { ArrowRight, CheckCircle2, Heart, Pause, Radar, Swords, Volume2, VolumeX, Zap } from "lucide-react";
import { useEffect, useRef } from "react";
import type {
  ChallengeInvite,
  GameMode,
  GamePhase,
  GraphicsQuality,
  PaceMode,
  PromptItem,
  RoundResult,
} from "../types/game";
import { getTierColor, getZoneForDepth } from "../types/game";
import { DepthGauge } from "./DepthGauge";

interface GameHUDProps {
  mode: GameMode;
  phase: GamePhase;
  pace: PaceMode;
  currentRound: number;
  totalRounds: number | null;
  depth: number;
  score: number;
  hearts: number;
  maxHearts: number;
  previewSecondsLeft: number;
  timeLeft: number;
  maxTime: number;
  prompt: PromptItem;
  inputValue: string;
  onChangeInput: (val: string) => void;
  typoSuggestion: string | null;
  onAcceptTypo: () => void;
  feedbackMessage: string | null;
  isCheckingAI: boolean;
  shakeInput: boolean;
  lastResult: RoundResult | null;
  lastPickPct: number | null;
  activeChallenge: ChallengeInvite | null;
  onSubmitAnswer: () => void;
  onSkipPreview: () => void;
  onSkipRound: () => void;
  onNextRound: () => void;
  onPause: () => void;
  muted: boolean;
  onToggleMute: () => void;
  quality: GraphicsQuality;
  onToggleQuality: () => void;
}

export function GameHUD({
  mode,
  phase,
  pace,
  currentRound,
  totalRounds,
  depth,
  score,
  hearts,
  maxHearts,
  previewSecondsLeft,
  timeLeft,
  maxTime,
  prompt,
  inputValue,
  onChangeInput,
  typoSuggestion,
  onAcceptTypo,
  feedbackMessage,
  isCheckingAI,
  shakeInput,
  lastResult,
  lastPickPct,
  activeChallenge,
  onSubmitAnswer,
  onSkipPreview,
  onSkipRound,
  onNextRound,
  onPause,
  muted,
  onToggleMute,
  quality,
  onToggleQuality,
}: GameHUDProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const zone = getZoneForDepth(depth);

  useEffect(() => {
    if (phase === "ACTIVE") {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [phase, currentRound]);

  const progressRatio = maxTime > 0 ? Math.max(0, Math.min(1, timeLeft / maxTime)) : 1;
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);
  const urgent = pace !== "zen" && timeLeft <= 5;

  const maxGaugeScale =
    mode === "daily" || mode === "archive"
      ? 7000
      : mode === "themed"
        ? 5000
        : Math.max(7000, Math.ceil((depth + 1000) / 1000) * 1000);

  return (
    <div className="relative z-10 flex flex-col justify-between h-[100dvh] w-full px-3 py-3 sm:px-6 sm:py-5 pointer-events-none">
      {/* Visual Depth Gauge HUD Overlay */}
      <DepthGauge
        depth={depth}
        lastGain={phase === "ROUND_RESULT" && lastResult ? lastResult.metersGained : 0}
        maxScaleDepth={maxGaugeScale}
      />

      {/* Top Perimeter Status Clusters */}
      <div className="flex items-start justify-between gap-3">
        {/* Depth & Zone */}
        <div className="pointer-events-auto bg-[#061322]/92 border border-sky-400/20 rounded-xl px-3.5 py-2 flex items-center gap-3.5">
          <div>
            <div className="text-[11px] font-medium" style={{ color: zone.accentHex }}>
              {zone.name}
            </div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-white leading-tight">
              {depth.toLocaleString()}m
            </div>
          </div>
          <div className="pl-3 border-l border-white/10">
            <div className="text-[11px] text-slate-400">Score</div>
            <div className="font-mono-num text-base font-bold text-amber-300 leading-tight">{score}</div>
          </div>
        </div>

        {/* Round Progress / Hearts / Active Challenge Target */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="pointer-events-auto bg-[#061322]/92 border border-sky-400/20 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            {mode === "endless" ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-300 font-medium hidden sm:inline">
                  Prompt #{currentRound + 1}
                </span>
                <div className="flex items-center gap-1" aria-label={`${hearts} of ${maxHearts} hull hearts`}>
                  {Array.from({ length: maxHearts }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={`w-4 h-4 transition-transform ${
                        idx < hearts ? "text-rose-400 fill-rose-400" : "text-slate-600"
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <span className="font-mono-num text-xs font-semibold text-slate-200 whitespace-nowrap">
                  {currentRound + 1} / {totalRounds ?? 7}
                </span>
                <div className="hidden sm:flex items-center gap-1">
                  {Array.from({ length: totalRounds ?? 7 }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-all ${
                        i < currentRound
                          ? "w-3 bg-cyan-400"
                          : i === currentRound
                            ? "w-5 bg-amber-300"
                            : "w-2 bg-slate-700"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {activeChallenge && (
            <div className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#061322]/95 border border-amber-400/40 text-[11px] text-amber-200">
              <Swords className="w-3 h-3 text-amber-300" />
              <span>Beat {activeChallenge.creatorName}: {activeChallenge.creatorDepth.toLocaleString()}m</span>
            </div>
          )}
        </div>

        {/* Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleQuality}
            title="Toggle graphics quality"
            className="hidden md:inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#061322]/92 border border-sky-400/20 text-amber-300 hover:border-cyan-300/50 cursor-pointer"
          >
            <Zap className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#061322]/92 border border-sky-400/20 text-slate-200 hover:border-cyan-300/50 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#061322]/92 border border-sky-400/20 text-slate-200 hover:border-cyan-300/50 cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Console */}
      <div className="flex-1 flex items-end sm:items-center justify-center md:pr-44 pb-2 sm:pb-0">
        {phase === "PREVIEW" && (
          <div className="pointer-events-auto w-full max-w-lg bg-[#061322]/92 border border-cyan-400/30 rounded-2xl p-6 sm:p-7 text-center shadow-2xl animate-pop-in">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-cyan-300 mb-3">
              <Radar className="w-4 h-4" />
              <span>{prompt.category}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-mono-num">Input opens in {previewSecondsLeft}s</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance mb-5">
              {prompt.prompt}
            </h2>
            <button
              type="button"
              onClick={onSkipPreview}
              className="px-5 py-2.5 min-h-[42px] rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/40 text-cyan-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Answer Now
            </button>
          </div>
        )}

        {phase === "ACTIVE" && (
          <div className="pointer-events-auto w-full max-w-xl bg-[#061322]/92 border border-sky-400/25 rounded-2xl p-5 sm:p-7 shadow-2xl animate-pop-in">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <div className="text-xs font-medium text-cyan-300 mb-1">{prompt.category}</div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white text-balance leading-snug">
                  {prompt.prompt}
                </h2>
              </div>

              <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                {pace === "zen" ? (
                  <div className="w-12 h-12 rounded-full border-2 border-cyan-400/40 flex items-center justify-center font-mono-num text-lg text-cyan-200">
                    ∞
                  </div>
                ) : (
                  <>
                    <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                      <circle cx="28" cy="28" r={ringRadius} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="4" />
                      <circle
                        cx="28"
                        cy="28"
                        r={ringRadius}
                        fill="none"
                        stroke={urgent ? "#FB7185" : "#22D3EE"}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        style={{ transition: "stroke-dashoffset 180ms linear" }}
                      />
                    </svg>
                    <span
                      className={`absolute font-mono-num text-sm font-bold ${
                        urgent ? "text-rose-300" : "text-white"
                      }`}
                    >
                      {Math.ceil(timeLeft)}s
                    </span>
                  </>
                )}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitAnswer();
              }}
              className={`flex items-stretch gap-2 transition-transform duration-150 ${
                shakeInput ? "-translate-x-1.5" : "translate-x-0"
              }`}
            >
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => onChangeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Tab" && typoSuggestion) {
                    e.preventDefault();
                    onAcceptTypo();
                  }
                }}
                placeholder="Type an obscure valid answer..."
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className={`flex-1 min-w-0 px-4 py-3 min-h-[48px] rounded-xl bg-[#040B14] border text-base text-white placeholder:text-slate-500 focus:outline-none ${
                  shakeInput ? "border-rose-400" : "border-sky-400/30 focus:border-cyan-400"
                }`}
              />
              <button
                type="submit"
                disabled={isCheckingAI || !inputValue.trim()}
                className="px-5 py-3 min-h-[48px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#04101E] font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isCheckingAI ? "..." : "Submit"}
              </button>
            </form>

            <div className="min-h-[28px] mt-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex-1">
                {typoSuggestion ? (
                  <button
                    type="button"
                    onClick={onAcceptTypo}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-200 hover:bg-amber-400/25 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-300" />
                    <span>Did you mean <strong>{typoSuggestion}</strong>? (Tab)</span>
                  </button>
                ) : feedbackMessage ? (
                  <span className="text-rose-300 font-medium">{feedbackMessage}</span>
                ) : (
                  <span className="text-slate-400">Rarer answers drop up to 1,000m (100 pts)</span>
                )}
              </div>

              <button
                type="button"
                onClick={onSkipRound}
                className="px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Skip
              </button>
            </div>
          </div>
        )}

        {phase === "ROUND_RESULT" && lastResult && (
          <RoundResultCard
            result={lastResult}
            pickPct={lastPickPct}
            isLast={totalRounds !== null && currentRound + 1 >= totalRounds}
            onNext={onNextRound}
          />
        )}
      </div>

      {/* Bottom quiet control hint */}
      <div className="text-center text-[11px] text-slate-400/80 hidden sm:block">
        Enter Submit · Tab Fix spelling · Esc Pause
      </div>
    </div>
  );
}

function RoundResultCard({
  result,
  pickPct,
  isLast,
  onNext,
}: {
  result: RoundResult;
  pickPct: number | null;
  isLast: boolean;
  onNext: () => void;
}) {
  const tierStyle = getTierColor(result.tier);
  const meterPercent = result.valid ? Math.min(100, Math.max(8, result.score)) : 0;

  return (
    <div className="pointer-events-auto w-full max-w-xl bg-[#061322]/94 border border-sky-400/25 rounded-2xl p-5 sm:p-7 shadow-2xl animate-pop-in">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <div className={`inline-flex items-center gap-2 text-xs font-bold ${tierStyle.text} mb-1`}>
            <span aria-hidden="true">{tierStyle.emoji}</span>
            <span>{result.tier}</span>
            {pickPct !== null && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-300 font-mono-num">{pickPct}% community pick</span>
              </>
            )}
          </div>
          <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
            {result.valid
              ? result.canonicalAnswer
              : result.timedOut
                ? "Time's Up"
                : result.skipped
                  ? "Skipped"
                  : "Unrecognized"}
          </h3>
        </div>

        <div className="text-right shrink-0">
          <div className="font-mono-num text-2xl font-bold text-cyan-300">
            +{result.metersGained.toLocaleString()}m
          </div>
          <div className="font-mono-num text-xs text-slate-400">+{result.score} pts</div>
        </div>
      </div>

      <div className="mb-4">
        <div className="flex justify-between text-[11px] text-slate-400 mb-1.5">
          <span>Plankton (10)</span>
          <span>Schooler (30)</span>
          <span>Rare (60)</span>
          <span>Krillion (100)</span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-[#040B14] border border-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-slate-300 via-cyan-300 to-amber-300 transition-all duration-500"
            style={{ width: `${meterPercent}%` }}
          />
        </div>
      </div>

      {result.fact && <p className="text-sm text-slate-200 leading-relaxed mb-4">{result.fact}</p>}

      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10 mb-5 text-xs">
        <div>
          <div className="text-slate-400 mb-0.5">Plankton (Common)</div>
          <div className="font-semibold text-slate-200">{result.surfaceExample}</div>
        </div>
        <div>
          <div className="text-amber-300/90 mb-0.5">One in a Krillion</div>
          <div className="font-semibold text-amber-200">{result.abyssalExample}</div>
        </div>
      </div>

      <button
        type="button"
        onClick={onNext}
        autoFocus
        className="w-full py-3 px-5 min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#04101E] font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <span>{isLast ? "View Dive Summary" : "Next Prompt"}</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
