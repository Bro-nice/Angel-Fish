import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError } from "../firebase";
import type {
  ChallengeInvite,
  DailyLeaderboardEntry,
  FriendLink,
  GameMode,
  RoundResult,
  SavedStats,
  UserProfile,
} from "../types/game";
import { evaluateUnlockedAchievements } from "../utils/storage";

const AVATAR_COLORS = ["#22D3EE", "#38BDF8", "#818CF8", "#E879F9", "#FACC15", "#34D399", "#FB923C"];

function generateFriendCode(uid: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < uid.length; i++) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let code = "";
  for (let i = 0; i < 6; i++) {
    hash = (Math.imul(1664525, hash) + 1013904223) >>> 0;
    code += chars[hash % chars.length];
  }
  return code;
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const clean = (raw || "Diver").trim().replace(/\s+/g, " ").slice(0, 24);
  return clean.length >= 1 ? clean : "Diver";
}

export async function ensureUserProfile(user: User, localStats: SavedStats): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    const privateRef = doc(db, "users", user.uid, "private", "info");
    await setDoc(
      privateRef,
      {
        uid: user.uid,
        ...(user.email ? { email: user.email } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      // Ensure friendCode directory entry exists
      const codeRef = doc(db, "friendCodes", data.friendCode);
      await setDoc(
        codeRef,
        {
          uid: data.uid,
          displayName: data.displayName,
          avatarColor: data.avatarColor,
        },
        { merge: true }
      );
      return data;
    }

    const displayName = sanitizeDisplayName(user.displayName);
    const friendCode = generateFriendCode(user.uid);
    const avatarColor = AVATAR_COLORS[user.uid.charCodeAt(0) % AVATAR_COLORS.length];

    const mergedAchievements = Array.from(new Set(localStats.achievements)).slice(0, 24);
    const profile: UserProfile = {
      uid: user.uid,
      displayName,
      friendCode,
      avatarColor,
      bestDepth: Math.min(200000, Math.max(0, Math.round(localStats.bestDepth))),
      bestDailyScore: Math.min(700, Math.max(0, Math.round(localStats.bestScore))),
      dailyStreak: Math.min(10000, Math.max(0, Math.round(localStats.dailyStreak))),
      lastDailyDate: localStats.lastDailyDate || "",
      totalDives: Math.min(1000000, Math.max(0, Math.round(localStats.totalDives))),
      krillionCount: Math.min(1000000, Math.max(0, Math.round(localStats.krillionCount))),
      achievements: mergedAchievements,
    };

    await setDoc(userRef, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, "friendCodes", friendCode), {
      uid: user.uid,
      displayName,
      avatarColor,
    });

    return profile;
  } catch (error) {
    handleFirestoreError(error, "write", userPath);
  }
}

export async function updateProfileIdentity(
  profile: UserProfile,
  displayName: string,
  avatarColor: string
): Promise<UserProfile> {
  const cleanName = sanitizeDisplayName(displayName);
  const path = `users/${profile.uid}`;
  try {
    await updateDoc(doc(db, "users", profile.uid), {
      displayName: cleanName,
      avatarColor,
      updatedAt: serverTimestamp(),
    });
    await setDoc(
      doc(db, "friendCodes", profile.friendCode),
      {
        uid: profile.uid,
        displayName: cleanName,
        avatarColor,
      },
      { merge: true }
    );
    return { ...profile, displayName: cleanName, avatarColor };
  } catch (error) {
    handleFirestoreError(error, "update", path);
  }
}

export async function syncDiveResultToProfile(
  profile: UserProfile,
  stats: SavedStats,
  mode: GameMode,
  score: number,
  depth: number,
  results: RoundResult[],
  partyWon: boolean
): Promise<UserProfile> {
  const path = `users/${profile.uid}`;
  try {
    const { all: mergedAchievements } = evaluateUnlockedAchievements({
      existing: [...profile.achievements, ...stats.achievements],
      totalDepth: Math.max(profile.bestDepth, depth),
      dailyStreak: Math.max(profile.dailyStreak, stats.dailyStreak),
      results,
      partyWon,
      krillionCount: Math.max(profile.krillionCount, stats.krillionCount),
    });

    const nextBestDepth = Math.min(200000, Math.max(profile.bestDepth, depth, stats.bestDepth));
    const nextBestDailyScore =
      mode === "daily"
        ? Math.min(700, Math.max(profile.bestDailyScore, score))
        : profile.bestDailyScore;
    const nextStreak = Math.max(profile.dailyStreak, stats.dailyStreak);
    const nextLastDaily = stats.lastDailyDate || profile.lastDailyDate || "";
    const nextTotalDives = Math.max(profile.totalDives + 1, stats.totalDives);
    const krillionHits = results.filter((r) => r.valid && r.score >= 100).length;
    const nextKrillionCount = Math.max(profile.krillionCount + krillionHits, stats.krillionCount);

    await updateDoc(doc(db, "users", profile.uid), {
      bestDepth: nextBestDepth,
      bestDailyScore: nextBestDailyScore,
      dailyStreak: nextStreak,
      lastDailyDate: nextLastDaily,
      totalDives: nextTotalDives,
      krillionCount: nextKrillionCount,
      achievements: mergedAchievements.slice(0, 24),
      updatedAt: serverTimestamp(),
    });

    return {
      ...profile,
      bestDepth: nextBestDepth,
      bestDailyScore: nextBestDailyScore,
      dailyStreak: nextStreak,
      lastDailyDate: nextLastDaily,
      totalDives: nextTotalDives,
      krillionCount: nextKrillionCount,
      achievements: mergedAchievements.slice(0, 24),
    };
  } catch (error) {
    handleFirestoreError(error, "update", path);
  }
}

export async function submitDailyScore(
  profile: UserProfile,
  dateKey: string,
  score: number,
  results: RoundResult[]
): Promise<{ submitted: boolean; alreadyExists?: boolean }> {
  const entryId = `${dateKey}_${profile.uid}`;
  const path = `dailyScores/${entryId}`;
  try {
    const existing = await getDoc(doc(db, "dailyScores", entryId));
    if (existing.exists()) {
      return { submitted: false, alreadyExists: true };
    }

    // Server-side sanity verification before submitting leaderboard entry
    const paddedTiers = Array.from({ length: 7 }, (_, idx) => results[idx]?.tier ?? "Missed");
    const clampedScore = Math.max(0, Math.min(700, Math.round(score)));
    const krillionHits = results.filter((r) => r.valid && r.score >= 100).length;

    try {
      const verifyRes = await fetch("/api/daily/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateKey,
          score: clampedScore,
          results: results.map((r) => ({
            promptId: r.promptId,
            canonicalAnswer: r.canonicalAnswer,
            score: r.score,
            valid: r.valid,
            responseTimeMs: r.responseTimeMs,
          })),
        }),
      });
      if (!verifyRes.ok) {
        return { submitted: false };
      }
    } catch {
      // Allow Firestore rules validation if offline during verification ping
    }

    await setDoc(doc(db, "dailyScores", entryId), {
      uid: profile.uid,
      displayName: profile.displayName,
      avatarColor: profile.avatarColor,
      dateKey,
      score: clampedScore,
      depth: clampedScore * 10,
      krillionHits: Math.min(7, krillionHits),
      tiers: paddedTiers,
      createdAt: serverTimestamp(),
    });
    return { submitted: true };
  } catch (error) {
    handleFirestoreError(error, "create", path);
  }
}

export async function fetchDailyLeaderboard(dateKey: string): Promise<DailyLeaderboardEntry[]> {
  const path = "dailyScores";
  try {
    const q = query(
      collection(db, "dailyScores"),
      where("dateKey", "==", dateKey),
      orderBy("score", "desc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DailyLeaderboardEntry, "id">),
    }));
  } catch (error) {
    handleFirestoreError(error, "list", path);
  }
}

export async function lookupFriendByCode(rawCode: string): Promise<{
  uid: string;
  displayName: string;
  avatarColor: string;
} | null> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 6 || code.length > 8) return null;
  const path = `friendCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, "friendCodes", code));
    if (!snap.exists()) return null;
    return snap.data() as { uid: string; displayName: string; avatarColor: string };
  } catch (error) {
    handleFirestoreError(error, "get", path);
  }
}

export async function sendFriendRequest(
  myProfile: UserProfile,
  target: { uid: string; displayName: string }
): Promise<void> {
  if (myProfile.uid === target.uid) return;
  const pair = [myProfile.uid, target.uid].sort();
  const linkId = `${pair[0]}_${pair[1]}`;
  const path = `friendLinks/${linkId}`;
  try {
    const existing = await getDoc(doc(db, "friendLinks", linkId));
    if (existing.exists()) return;
    await setDoc(doc(db, "friendLinks", linkId), {
      users: pair,
      senderId: myProfile.uid,
      receiverId: target.uid,
      senderName: myProfile.displayName,
      receiverName: sanitizeDisplayName(target.displayName),
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, "create", path);
  }
}

export async function acceptFriendRequest(linkId: string): Promise<void> {
  const path = `friendLinks/${linkId}`;
  try {
    await updateDoc(doc(db, "friendLinks", linkId), {
      status: "accepted",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, "update", path);
  }
}

export async function removeFriendLink(linkId: string): Promise<void> {
  const path = `friendLinks/${linkId}`;
  try {
    await deleteDoc(doc(db, "friendLinks", linkId));
  } catch (error) {
    handleFirestoreError(error, "delete", path);
  }
}

export function subscribeFriendLinks(uid: string, callback: (links: FriendLink[]) => void): Unsubscribe {
  const q = query(collection(db, "friendLinks"), where("users", "array-contains", uid));
  return onSnapshot(
    q,
    (snap) => {
      const links = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<FriendLink, "id">),
      }));
      callback(links);
    },
    (error) => {
      handleFirestoreError(error, "list", "friendLinks");
    }
  );
}

export async function sendChallengeInvite(
  myProfile: UserProfile,
  targetId: string,
  mode: "daily" | "themed" | "party",
  seedKey: string,
  creatorScore: number,
  creatorDepth: number
): Promise<string> {
  const challengeId = `ch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `challenges/${challengeId}`;
  try {
    await setDoc(doc(db, "challenges", challengeId), {
      creatorId: myProfile.uid,
      creatorName: myProfile.displayName,
      targetId,
      mode,
      seedKey,
      creatorScore: Math.max(0, Math.min(700, Math.round(creatorScore))),
      creatorDepth: Math.max(0, Math.min(7000, Math.round(creatorDepth))),
      status: "open",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return challengeId;
  } catch (error) {
    handleFirestoreError(error, "create", path);
  }
}

export async function completeChallengeInvite(challengeId: string): Promise<void> {
  const path = `challenges/${challengeId}`;
  try {
    await updateDoc(doc(db, "challenges", challengeId), {
      status: "completed",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, "update", path);
  }
}

export function subscribeChallenges(uid: string, callback: (challenges: ChallengeInvite[]) => void): Unsubscribe {
  const qIncoming = query(collection(db, "challenges"), where("targetId", "==", uid));
  const qOutgoing = query(collection(db, "challenges"), where("creatorId", "==", uid));
  let incoming: ChallengeInvite[] = [];
  let outgoing: ChallengeInvite[] = [];

  const emit = () => {
    const merged = new Map<string, ChallengeInvite>();
    for (const c of [...incoming, ...outgoing]) {
      merged.set(c.id, c);
    }
    callback(Array.from(merged.values()));
  };

  const unsub1 = onSnapshot(
    qIncoming,
    (snap) => {
      incoming = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChallengeInvite, "id">) }));
      emit();
    },
    (error) => handleFirestoreError(error, "list", "challenges")
  );

  const unsub2 = onSnapshot(
    qOutgoing,
    (snap) => {
      outgoing = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChallengeInvite, "id">) }));
      emit();
    },
    (error) => handleFirestoreError(error, "list", "challenges")
  );

  return () => {
    unsub1();
    unsub2();
  };
}
