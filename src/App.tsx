import { onAuthStateChanged, type User } from "firebase/auth";
import { useCallback, useEffect, useRef, useState } from "react";
import { soundEngine } from "./audio/soundEngine";
import { GameHUD } from "./components/GameHUD";
import { LogbookModal } from "./components/LogbookModal";
import { MultiplayerPartyView } from "./components/MultiplayerPartyView";
import { OceanCanvas, type OceanCanvasHandle } from "./components/OceanCanvas";
import { PauseModal } from "./components/PauseModal";
import { SocialModal } from "./components/SocialModal";
import { SummaryModal } from "./components/SummaryModal";
import { TitleScreen } from "./components/TitleScreen";
import {
  getArchiveDateKeys,
  getDailyPrompts,
  getEndlessPrompt,
  getThemedPrompts,
  getUtcDateKey,
} from "./data/prompts";
import { auth, signInWithGoogle, signOutUser, testConnection } from "./firebase";
import {
  completeChallengeInvite,
  ensureUserProfile,
  submitDailyScore,
  subscribeChallenges,
  subscribeFriendLinks,
  syncDiveResultToProfile,
} from "./services/firestoreService";
import type {
  ChallengeInvite,
  FriendLink,
  GameMode,
  GamePhase,
  GraphicsQuality,
  PaceMode,
  PromptItem,
  RarityTier,
  RoundResult,
  SavedStats,
  ThemePackId,
  UserProfile,
} from "./types/game";
import { getTierColor } from "./types/game";
import { evaluateLocalAnswer, evaluateWithServer, recordAnswerPopularity } from "./utils/evaluator";
import { loadStats, recordCompletedDive } from "./utils/storage";

const PREVIEW_SECONDS = 3;

function getDurationForPace(pace: PaceMode): number {
  if (pace === "blitz") return 15;
  if (pace === "zen") return 0;
  return 25;
}

export default function App() {
  const oceanRef = useRef<OceanCanvasHandle | null>(null);

  const [stats, setStats] = useState<SavedStats>(() => loadStats());
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [friendLinks, setFriendLinks] = useState<FriendLink[]>([]);
  const [challenges, setChallenges] = useState<ChallengeInvite[]>([]);

  const [selectedMode, setSelectedMode] = useState<GameMode>("daily");
  const [pace, setPace] = useState<PaceMode>("standard");
  const [selectedArchiveDate, setSelectedArchiveDate] = useState<string>(() => getArchiveDateKeys(14)[0]);
  const [selectedTheme, setSelectedTheme] = useState<ThemePackId>("science");
  const [quality, setQuality] = useState<GraphicsQuality>(() => {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches) {
      return "smooth";
    }
    return "high";
  });
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [showLogbook, setShowLogbook] = useState(false);
  const [socialModalTab, setSocialModalTab] = useState<"leaderboard" | "profile" | "friends" | "challenges" | null>(
    null
  );

  const [phase, setPhase] = useState<GamePhase>("TITLE");
  const [pausedFromPhase, setPausedFromPhase] = useState<GamePhase>("ACTIVE");

  // Dive session state
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [currentRound, setCurrentRound] = useState(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [depth, setDepth] = useState(0);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);

  const [previewTime, setPreviewTime] = useState(PREVIEW_SECONDS);
  const [timeLeft, setTimeLeft] = useState(25);
  const [inputValue, setInputValue] = useState("");
  const [typoSuggestion, setTypoSuggestion] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isCheckingAI, setIsCheckingAI] = useState(false);
  const [shakeInput, setShakeInput] = useState(false);
  const [lastResult, setLastResult] = useState<RoundResult | null>(null);
  const [lastPickPct, setLastPickPct] = useState<number | null>(null);
  const [newlyUnlockedAchievements, setNewlyUnlockedAchievements] = useState<string[]>([]);
  const [activeChallenge, setActiveChallenge] = useState<ChallengeInvite | null>(null);
  const [initialRoomCode, setInitialRoomCode] = useState<string | null>(null);

  const endlessUsedRef = useRef<Set<string>>(new Set());
  const lastTickSecRef = useRef<number>(-1);
  const roundStartMsRef = useRef<number>(Date.now());
  const activeRunDateKeyRef = useRef<string>(getUtcDateKey());

  const currentPrompt = prompts[currentRound] ?? prompts[0];
  const activePace: PaceMode = selectedMode === "daily" || selectedMode === "archive" ? "standard" : pace;
  const maxTime = getDurationForPace(activePace);

  // Startup Firebase connection check + URL ?room=CODE handling
  useEffect(() => {
    void testConnection();
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");
    if (roomParam) {
      setInitialRoomCode(roomParam.toUpperCase());
      setSelectedMode("party");
      setPhase("PARTY_LOBBY");
    }
  }, []);

  // Auth & Realtime Firestore Subscriptions
  useEffect(() => {
    let unsubFriends: (() => void) | null = null;
    let unsubChallenges: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      unsubFriends?.();
      unsubChallenges?.();
      unsubFriends = null;
      unsubChallenges = null;

      if (!user) {
        setProfile(null);
        setFriendLinks([]);
        setChallenges([]);
        return;
      }

      try {
        const prof = await ensureUserProfile(user, loadStats());
        setProfile(prof);
        unsubFriends = subscribeFriendLinks(user.uid, setFriendLinks);
        unsubChallenges = subscribeChallenges(user.uid, setChallenges);
      } catch (err) {
        console.error("Failed to load profile:", err);
      }
    });

    return () => {
      unsubAuth();
      unsubFriends?.();
      unsubChallenges?.();
    };
  }, []);

  const triggerInputShake = useCallback(() => {
    setShakeInput(true);
    setTimeout(() => setShakeInput(false), 180);
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  }, []);

  const handleToggleQuality = useCallback(() => {
    setQuality((q) => (q === "high" ? "smooth" : "high"));
  }, []);

  const resetRoundUI = useCallback((roundPace: PaceMode) => {
    setInputValue("");
    setTypoSuggestion(null);
    setFeedbackMessage(null);
    setIsCheckingAI(false);
    setShakeInput(false);
    setLastPickPct(null);
    setPreviewTime(PREVIEW_SECONDS);
    setTimeLeft(getDurationForPace(roundPace));
    lastTickSecRef.current = -1;
  }, []);

  const startExpedition = useCallback(
    (mode: GameMode, initialPrompts: PromptItem[], roundPace: PaceMode, challenge: ChallengeInvite | null = null) => {
      setSelectedMode(mode);
      setPrompts(initialPrompts);
      setCurrentRound(0);
      setResults([]);
      setDepth(0);
      setScore(0);
      setHearts(3);
      setLastResult(null);
      setNewlyUnlockedAchievements([]);
      setActiveChallenge(challenge);
      resetRoundUI(roundPace);
      setPhase("PREVIEW");
      soundEngine.playSonarPing();
      oceanRef.current?.triggerSonar("#22D3EE");
    },
    [resetRoundUI]
  );

  const handleStartDaily = useCallback(
    (challenge: ChallengeInvite | null = null) => {
      const dateKey = challenge?.seedKey && /^\d{4}-\d{2}-\d{2}$/.test(challenge.seedKey)
        ? challenge.seedKey
        : getUtcDateKey();
      activeRunDateKeyRef.current = dateKey;
      const daily = getDailyPrompts(dateKey);
      startExpedition("daily", daily, "standard", challenge);
    },
    [startExpedition]
  );

  const handleStartEndless = useCallback(() => {
    endlessUsedRef.current = new Set();
    const first = getEndlessPrompt(endlessUsedRef.current);
    endlessUsedRef.current.add(first.id);
    startExpedition("endless", [first], pace);
  }, [pace, startExpedition]);

  const handleStartArchive = useCallback(() => {
    activeRunDateKeyRef.current = selectedArchiveDate;
    const archivePrompts = getDailyPrompts(selectedArchiveDate);
    startExpedition("archive", archivePrompts, "standard");
  }, [selectedArchiveDate, startExpedition]);

  const handleStartThemed = useCallback(
    (themeId?: ThemePackId) => {
      const targetTheme = themeId ?? selectedTheme;
      const themedPrompts = getThemedPrompts(targetTheme);
      startExpedition("themed", themedPrompts, pace);
    },
    [selectedTheme, pace, startExpedition]
  );

  const handleStartParty = useCallback(() => {
    setSelectedMode("party");
    setDepth(450);
    setPhase("PARTY_LOBBY");
    soundEngine.playSonarPing();
  }, []);

  const finalizeRound = useCallback(
    (result: RoundResult) => {
      const nextResults = [...results, result];
      const nextScore = score + result.score;
      const nextDepth = depth + result.metersGained;

      setResults(nextResults);
      setScore(nextScore);
      setDepth(nextDepth);
      setLastResult(result);

      if (result.valid) {
        const tc = getTierColor(result.tier);
        soundEngine.playTierReward(result.tier as RarityTier);
        const intensity = result.score >= 100 ? 1.0 : result.score >= 60 ? 0.7 : 0.38;
        oceanRef.current?.triggerBurst(tc.particle, intensity);

        if (selectedMode === "endless" && result.tier === "One in a Krillion") {
          setHearts((h) => Math.min(3, h + 1));
        }

        // Record community answer popularity in background
        void recordAnswerPopularity(result.promptId, result.canonicalAnswer).then((pop) => {
          if (pop && pop.totalSubmissions >= 2) {
            setLastPickPct(pop.pickPercentage);
          }
        });
      } else {
        soundEngine.playMiss();
        if (selectedMode === "endless") {
          setHearts((h) => Math.max(0, h - 1));
        }
      }

      setPhase("ROUND_RESULT");
    },
    [results, score, depth, selectedMode]
  );

  const handleTimeoutOrSkip = useCallback(
    (timedOut: boolean) => {
      if (!currentPrompt) return;
      finalizeRound({
        roundIndex: currentRound,
        promptId: currentPrompt.id,
        promptText: currentPrompt.prompt,
        category: currentPrompt.category,
        playerAnswer: "",
        canonicalAnswer: "",
        valid: false,
        timedOut,
        skipped: !timedOut,
        score: 0,
        metersGained: 0,
        tier: "Missed",
        fact: timedOut
          ? `Time expired! Try "${currentPrompt.abyssalExample}" next time for a 1,000m Krillion dive.`
          : `Round skipped. "${currentPrompt.abyssalExample}" was a One in a Krillion answer.`,
        surfaceExample: currentPrompt.surfaceExample,
        abyssalExample: currentPrompt.abyssalExample,
        responseTimeMs: maxTime * 1000,
      });
    },
    [currentPrompt, currentRound, finalizeRound, maxTime]
  );

  // Preview countdown (3s -> Active)
  useEffect(() => {
    if (phase !== "PREVIEW") return;
    const interval = setInterval(() => {
      setPreviewTime((prev) => {
        if (prev <= 1) {
          roundStartMsRef.current = Date.now();
          setPhase("ACTIVE");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  // Active countdown timer (clamped dt)
  useEffect(() => {
    if (phase !== "ACTIVE" || activePace === "zen" || isCheckingAI) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      setTimeLeft((prev) => {
        const next = Math.max(0, prev - dt);
        const ceilSec = Math.ceil(next);
        if (ceilSec <= 5 && ceilSec > 0 && ceilSec !== lastTickSecRef.current) {
          lastTickSecRef.current = ceilSec;
          soundEngine.playTick(ceilSec <= 2);
        }
        return next <= 0 ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, activePace, isCheckingAI]);

  useEffect(() => {
    if (phase === "ACTIVE" && activePace !== "zen" && timeLeft <= 0 && !isCheckingAI) {
      handleTimeoutOrSkip(true);
    }
  }, [phase, activePace, timeLeft, isCheckingAI, handleTimeoutOrSkip]);

  const handleSubmitAnswer = async () => {
    if (phase !== "ACTIVE" || !currentPrompt || isCheckingAI) return;
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    setTypoSuggestion(null);
    setFeedbackMessage(null);

    const responseTimeMs = Math.max(100, Date.now() - roundStartMsRef.current);

    // Layer 1: Instant local knowledge bank check (< 1ms)
    const local = evaluateLocalAnswer(currentPrompt, trimmed);
    if (local.matched && local.entry) {
      const metersGained = local.entry.score * 10;
      finalizeRound({
        roundIndex: currentRound,
        promptId: currentPrompt.id,
        promptText: currentPrompt.prompt,
        category: currentPrompt.category,
        playerAnswer: trimmed,
        canonicalAnswer: local.entry.name,
        valid: true,
        timedOut: false,
        skipped: false,
        score: local.entry.score,
        metersGained,
        tier: local.entry.tier,
        fact:
          local.entry.fact ||
          `${local.entry.name} scored ${local.entry.tier} (${local.entry.score} pts · ${metersGained}m).`,
        surfaceExample: currentPrompt.surfaceExample,
        abyssalExample: currentPrompt.abyssalExample,
        responseTimeMs,
      });
      return;
    }

    if (local.typoSuggestion) {
      setTypoSuggestion(local.typoSuggestion);
      return;
    }

    // Layer 2: Fast server AI fallback
    setIsCheckingAI(true);
    const aiRes = await evaluateWithServer(currentPrompt, trimmed);
    setIsCheckingAI(false);

    if (!aiRes) {
      setFeedbackMessage("Not recognized — try another answer!");
      soundEngine.playMiss();
      triggerInputShake();
      return;
    }

    if (aiRes.valid) {
      const metersGained = aiRes.score * 10;
      finalizeRound({
        roundIndex: currentRound,
        promptId: currentPrompt.id,
        promptText: currentPrompt.prompt,
        category: currentPrompt.category,
        playerAnswer: trimmed,
        canonicalAnswer: aiRes.canonical,
        valid: true,
        timedOut: false,
        skipped: false,
        score: aiRes.score,
        metersGained,
        tier: aiRes.tier,
        fact: aiRes.fact,
        surfaceExample: currentPrompt.surfaceExample,
        abyssalExample: currentPrompt.abyssalExample,
        responseTimeMs,
      });
    } else if (aiRes.suggestedCorrection) {
      setTypoSuggestion(aiRes.suggestedCorrection);
    } else {
      setFeedbackMessage(aiRes.reason || "Not a match — try another!");
      soundEngine.playMiss();
      triggerInputShake();
    }
  };

  const completeExpedition = useCallback(
    async (finalResults: RoundResult[], finalScore: number, finalDepth: number) => {
      const dateKey = selectedMode === "archive" ? activeRunDateKeyRef.current : getUtcDateKey();
      const { stats: updated, newlyUnlocked } = recordCompletedDive(
        selectedMode,
        finalScore,
        finalDepth,
        finalResults,
        false,
        dateKey
      );
      setStats(updated);
      setNewlyUnlockedAchievements(newlyUnlocked);
      setPhase("SUMMARY");

      if (profile) {
        try {
          const synced = await syncDiveResultToProfile(
            profile,
            updated,
            selectedMode,
            finalScore,
            finalDepth,
            finalResults,
            false
          );
          setProfile(synced);

          if (selectedMode === "daily") {
            await submitDailyScore(synced, dateKey, finalScore, finalResults);
          }

          if (activeChallenge && activeChallenge.status === "open") {
            await completeChallengeInvite(activeChallenge.id);
          }
        } catch (err) {
          console.error("Profile sync failed:", err);
        }
      }
    },
    [selectedMode, profile, activeChallenge]
  );

  const handleNextRound = useCallback(() => {
    if (selectedMode === "endless") {
      if (hearts <= 0) {
        void completeExpedition(results, score, depth);
        return;
      }
      const nextPrompt = getEndlessPrompt(endlessUsedRef.current);
      endlessUsedRef.current.add(nextPrompt.id);
      setPrompts((prev) => [...prev, nextPrompt]);
      setCurrentRound((r) => r + 1);
      resetRoundUI(activePace);
      setPhase("PREVIEW");
      soundEngine.playSonarPing();
      oceanRef.current?.triggerSonar("#22D3EE");
      return;
    }

    if (currentRound + 1 >= prompts.length) {
      void completeExpedition(results, score, depth);
      return;
    }

    setCurrentRound((r) => r + 1);
    resetRoundUI(activePace);
    setPhase("PREVIEW");
    soundEngine.playSonarPing();
    oceanRef.current?.triggerSonar("#22D3EE");
  }, [selectedMode, hearts, currentRound, prompts.length, results, score, depth, resetRoundUI, activePace, completeExpedition]);

  const handlePause = useCallback(() => {
    if (phase === "PREVIEW" || phase === "ACTIVE" || phase === "ROUND_RESULT") {
      setPausedFromPhase(phase);
      setPhase("PAUSED");
    }
  }, [phase]);

  const handleRestartCurrent = useCallback(() => {
    if (selectedMode === "daily") handleStartDaily();
    else if (selectedMode === "endless") handleStartEndless();
    else if (selectedMode === "archive") handleStartArchive();
    else if (selectedMode === "themed") handleStartThemed();
    else handleStartParty();
  }, [selectedMode, handleStartDaily, handleStartEndless, handleStartArchive, handleStartThemed, handleStartParty]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (socialModalTab) {
          setSocialModalTab(null);
          return;
        }
        if (showLogbook) {
          setShowLogbook(false);
          return;
        }
        if (phase === "PAUSED") {
          setPhase(pausedFromPhase);
          return;
        }
        if (phase === "PREVIEW" || phase === "ACTIVE" || phase === "ROUND_RESULT") {
          handlePause();
        }
        return;
      }

      if (e.key === "Enter" && phase === "PREVIEW") {
        e.preventDefault();
        roundStartMsRef.current = Date.now();
        setPhase("ACTIVE");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, pausedFromPhase, showLogbook, socialModalTab, handlePause]);

  const pendingAlertCount =
    friendLinks.filter((l) => l.status === "pending" && l.receiverId === profile?.uid).length +
    challenges.filter((c) => c.status === "open" && c.targetId === profile?.uid).length;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#040B14] select-none">
      {/* Isolated 60fps Deep-Sea Pixel-Art Canvas */}
      <OceanCanvas
        ref={oceanRef}
        targetDepth={phase === "TITLE" ? 160 : depth}
        quality={quality}
        subDockedLeft={phase === "TITLE"}
        subColor={profile?.avatarColor || "#38BDF8"}
      />

      {phase === "TITLE" && (
        <TitleScreen
          stats={stats}
          profile={profile}
          pendingAlertCount={pendingAlertCount}
          selectedMode={selectedMode}
          onSelectMode={setSelectedMode}
          pace={pace}
          onChangePace={setPace}
          selectedArchiveDate={selectedArchiveDate}
          onSelectArchiveDate={setSelectedArchiveDate}
          selectedTheme={selectedTheme}
          onSelectTheme={setSelectedTheme}
          quality={quality}
          onToggleQuality={handleToggleQuality}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStartDaily={() => handleStartDaily()}
          onStartEndless={handleStartEndless}
          onStartParty={handleStartParty}
          onStartArchive={handleStartArchive}
          onStartThemed={() => handleStartThemed()}
          onOpenLogbook={() => setShowLogbook(true)}
          onOpenSocial={(tab) => setSocialModalTab(tab)}
        />
      )}

      {(phase === "PREVIEW" || phase === "ACTIVE" || phase === "ROUND_RESULT" || phase === "PAUSED") && currentPrompt && (
        <GameHUD
          mode={selectedMode}
          phase={phase === "PAUSED" ? pausedFromPhase : phase}
          pace={activePace}
          currentRound={currentRound}
          totalRounds={selectedMode === "endless" ? null : prompts.length}
          depth={depth}
          score={score}
          hearts={hearts}
          maxHearts={3}
          previewSecondsLeft={previewTime}
          timeLeft={timeLeft}
          maxTime={maxTime}
          prompt={currentPrompt}
          inputValue={inputValue}
          onChangeInput={(v) => {
            setInputValue(v);
            if (typoSuggestion) setTypoSuggestion(null);
            if (feedbackMessage) setFeedbackMessage(null);
          }}
          typoSuggestion={typoSuggestion}
          onAcceptTypo={() => {
            if (typoSuggestion) {
              setInputValue(typoSuggestion);
              setTypoSuggestion(null);
            }
          }}
          feedbackMessage={feedbackMessage}
          isCheckingAI={isCheckingAI}
          shakeInput={shakeInput}
          lastResult={lastResult}
          lastPickPct={lastPickPct}
          activeChallenge={activeChallenge}
          onSubmitAnswer={handleSubmitAnswer}
          onSkipPreview={() => {
            roundStartMsRef.current = Date.now();
            setPhase("ACTIVE");
          }}
          onSkipRound={() => handleTimeoutOrSkip(false)}
          onNextRound={handleNextRound}
          onPause={handlePause}
          muted={muted}
          onToggleMute={handleToggleMute}
          quality={quality}
          onToggleQuality={handleToggleQuality}
        />
      )}

      {(phase === "PARTY_LOBBY" || phase === "PARTY_PLAY") && (
        <MultiplayerPartyView
          defaultPlayerName={profile?.displayName || "Diver"}
          defaultColor={profile?.avatarColor || "#22D3EE"}
          initialRoomCode={initialRoomCode}
          onBurst={(col, int) => oceanRef.current?.triggerBurst(col, int)}
          onDepthChange={(d) => setDepth(d)}
          onFinishParty={async (won, pScore, pDepth) => {
            const { stats: updated } = recordCompletedDive("party", pScore, pDepth, [], won);
            setStats(updated);
            if (profile) {
              try {
                const synced = await syncDiveResultToProfile(profile, updated, "party", pScore, pDepth, [], won);
                setProfile(synced);
              } catch {
                // ignore background sync errors
              }
            }
          }}
          onExit={() => {
            setInitialRoomCode(null);
            if (window.location.search.includes("room=")) {
              window.history.replaceState({}, "", window.location.pathname);
            }
            setDepth(0);
            setPhase("TITLE");
          }}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {phase === "PAUSED" && (
        <PauseModal
          onResume={() => setPhase(pausedFromPhase)}
          onRestart={handleRestartCurrent}
          onQuit={() => {
            setDepth(0);
            setPhase("TITLE");
          }}
        />
      )}

      {phase === "SUMMARY" && (
        <SummaryModal
          mode={selectedMode}
          results={results}
          totalScore={score}
          totalDepth={depth}
          newlyUnlockedAchievements={newlyUnlockedAchievements}
          activeChallenge={activeChallenge}
          onOpenLeaderboard={() => setSocialModalTab("leaderboard")}
          onPlayAgain={handleRestartCurrent}
          onBackToTitle={() => {
            setDepth(0);
            setActiveChallenge(null);
            setPhase("TITLE");
          }}
        />
      )}

      {showLogbook && <LogbookModal stats={stats} onClose={() => setShowLogbook(false)} />}

      {socialModalTab && (
        <SocialModal
          initialTab={socialModalTab}
          authUser={authUser}
          profile={profile}
          localStats={stats}
          friendLinks={friendLinks}
          challenges={challenges}
          onSignIn={async () => {
            const { errorMessage } = await signInWithGoogle();
            return errorMessage ?? null;
          }}
          onSignOut={async () => {
            await signOutUser();
          }}
          onProfileUpdated={(updated) => setProfile(updated)}
          onAcceptChallenge={(ch) => {
            setSocialModalTab(null);
            if (ch.mode === "daily") {
              handleStartDaily(ch);
            } else if (ch.mode === "themed") {
              handleStartThemed(ch.seedKey as ThemePackId);
            } else {
              handleStartParty();
            }
          }}
          onClose={() => setSocialModalTab(null)}
        />
      )}
    </main>
  );
}
