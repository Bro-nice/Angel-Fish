import {
  Check,
  Copy,
  Globe,
  LogIn,
  LogOut,
  Send,
  Swords,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  acceptFriendRequest,
  fetchDailyLeaderboard,
  lookupFriendByCode,
  removeFriendLink,
  sendChallengeInvite,
  sendFriendRequest,
  updateProfileIdentity,
} from "../services/firestoreService";
import { getUtcDateKey } from "../data/prompts";
import type {
  ChallengeInvite,
  DailyLeaderboardEntry,
  FriendLink,
  SavedStats,
  UserProfile,
} from "../types/game";
import { ACHIEVEMENTS, getTierColor } from "../types/game";
import { AchievementBadgeSvg } from "./Icons";

type SocialTab = "leaderboard" | "profile" | "friends" | "challenges";

const SUB_COLORS = ["#22D3EE", "#38BDF8", "#818CF8", "#E879F9", "#FACC15", "#34D399", "#FB923C"];

interface SocialModalProps {
  initialTab?: SocialTab;
  authUser: User | null;
  profile: UserProfile | null;
  localStats: SavedStats;
  friendLinks: FriendLink[];
  challenges: ChallengeInvite[];
  onSignIn: () => Promise<string | null>;
  onSignOut: () => Promise<void>;
  onProfileUpdated: (profile: UserProfile) => void;
  onAcceptChallenge: (challenge: ChallengeInvite) => void;
  onClose: () => void;
}

export function SocialModal({
  initialTab = "leaderboard",
  authUser,
  profile,
  localStats,
  friendLinks,
  challenges,
  onSignIn,
  onSignOut,
  onProfileUpdated,
  onAcceptChallenge,
  onClose,
}: SocialModalProps) {
  const [tab, setTab] = useState<SocialTab>(initialTab);
  const [lbFilter, setLbFilter] = useState<"global" | "friends">("global");
  const [leaderboard, setLeaderboard] = useState<DailyLeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const [editName, setEditName] = useState(profile?.displayName ?? "");
  const [editColor, setEditColor] = useState(profile?.avatarColor ?? SUB_COLORS[0]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [friendCodeInput, setFriendCodeInput] = useState("");
  const [friendMsg, setFriendMsg] = useState<string | null>(null);
  const [sendingFriend, setSendingFriend] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleSignInClick = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const errMsg = await onSignIn();
      if (errMsg) setAuthError(errMsg);
    } finally {
      setIsSigningIn(false);
    }
  };

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName);
      setEditColor(profile.avatarColor);
    }
  }, [profile]);

  useEffect(() => {
    if (tab !== "leaderboard") return;
    let active = true;
    setLbLoading(true);
    fetchDailyLeaderboard(getUtcDateKey())
      .then((rows) => {
        if (active) setLeaderboard(rows);
      })
      .catch(() => {
        if (active) setLeaderboard([]);
      })
      .finally(() => {
        if (active) setLbLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  const acceptedFriends = friendLinks.filter((l) => l.status === "accepted");
  const pendingIncoming = friendLinks.filter((l) => l.status === "pending" && l.receiverId === profile?.uid);
  const friendIds = new Set(
    acceptedFriends.flatMap((l) => l.users).filter((id) => id !== profile?.uid)
  );
  if (profile) friendIds.add(profile.uid);

  const visibleLeaderboard =
    lbFilter === "friends" && profile
      ? leaderboard.filter((row) => friendIds.has(row.uid))
      : leaderboard;

  const unlockedSet = new Set([...(profile?.achievements ?? []), ...localStats.achievements]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !editName.trim()) return;
    setSavingProfile(true);
    try {
      const updated = await updateProfileIdentity(profile, editName.trim(), editColor);
      onProfileUpdated(updated);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !friendCodeInput.trim()) return;
    setSendingFriend(true);
    setFriendMsg(null);
    try {
      const target = await lookupFriendByCode(friendCodeInput);
      if (!target) {
        setFriendMsg("No diver found with that Friend Code.");
      } else if (target.uid === profile.uid) {
        setFriendMsg("That is your own Friend Code.");
      } else {
        await sendFriendRequest(profile, target);
        setFriendMsg(`Request sent to ${target.displayName}!`);
        setFriendCodeInput("");
      }
    } catch {
      setFriendMsg("Could not send friend request right now.");
    } finally {
      setSendingFriend(false);
    }
  };

  const handleSendChallenge = async (targetUid: string, targetName: string) => {
    if (!profile) return;
    const todayKey = getUtcDateKey();
    const todayRun = localStats.completedDailyScores[todayKey];
    const score = todayRun?.score ?? profile.bestDailyScore ?? 0;
    const depth = todayRun?.depth ?? score * 10;
    await sendChallengeInvite(profile, targetUid, "daily", todayKey, score, depth);
    setFriendMsg(`Challenge sent to ${targetName}!`);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#020812]/80">
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col bg-[#061322] border border-sky-400/25 rounded-2xl shadow-2xl overflow-hidden animate-pop-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { id: "leaderboard", label: "Leaderboard", icon: Trophy },
                { id: "profile", label: "Profile & Badges", icon: Globe },
                { id: "friends", label: "Friends", icon: Users },
                { id: "challenges", label: "Challenges", icon: Swords },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === id
                    ? "bg-cyan-400 text-[#04101E]"
                    : "bg-white/5 text-slate-300 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === "leaderboard" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="font-display text-base text-white">Daily Challenge Ranks</h3>
                  <p className="text-xs text-slate-400">UTC {getUtcDateKey()}</p>
                </div>
                <div className="flex gap-1.5 bg-[#040B14] p-1 rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setLbFilter("global")}
                    className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                      lbFilter === "global" ? "bg-cyan-400 text-[#04101E]" : "text-slate-400"
                    }`}
                  >
                    Global
                  </button>
                  <button
                    type="button"
                    onClick={() => setLbFilter("friends")}
                    className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                      lbFilter === "friends" ? "bg-cyan-400 text-[#04101E]" : "text-slate-400"
                    }`}
                  >
                    Friends
                  </button>
                </div>
              </div>

              {lbLoading ? (
                <div className="text-sm text-slate-400 py-8 text-center">Loading today&apos;s deep-sea dives...</div>
              ) : visibleLeaderboard.length === 0 ? (
                <div className="text-sm text-slate-400 py-8 text-center bg-[#040B14] rounded-xl border border-white/10">
                  No verified dives logged yet today. Complete today&apos;s Daily Challenge while signed in to claim #1!
                </div>
              ) : (
                <div className="divide-y divide-white/10 bg-[#040B14] border border-white/10 rounded-xl px-4">
                  {visibleLeaderboard.map((entry, idx) => (
                    <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-num text-sm font-bold text-amber-300 w-6">#{idx + 1}</span>
                        <span className="w-3.5 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: entry.avatarColor }} />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{entry.displayName}</div>
                          <div className="text-xs flex items-center gap-1 mt-0.5">
                            {entry.tiers?.map((t, i) => (
                              <span key={i} title={t}>
                                {getTierColor(t as never).emoji}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono-num">
                        <div className="text-sm font-bold text-cyan-300">{entry.depth.toLocaleString()}m</div>
                        <div className="text-xs text-slate-400">{entry.score}/700 pts</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "profile" && (
            <div className="space-y-5">
              {!authUser || !profile ? (
                <div className="p-5 rounded-xl bg-[#040B14] border border-cyan-400/25 flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display text-base text-white">Sync Diver Profile</h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Sign in with Google to save streaks, unlock global leaderboards, add friends, and send challenges.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isSigningIn}
                      onClick={() => void handleSignInClick()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-[#04101E] font-display text-xs font-bold shrink-0 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{isSigningIn ? "Signing In..." : "Sign In with Google"}</span>
                    </button>
                  </div>
                  {authError && <p className="text-xs text-rose-300 font-medium">{authError}</p>}
                </div>
              ) : (
                <form onSubmit={handleSaveProfile} className="p-4 rounded-xl bg-[#040B14] border border-white/10 space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <div className="text-xs text-slate-400">Your Friend Code</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono-num text-lg font-bold text-amber-300">{profile.friendCode}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(profile.friendCode);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 1500);
                          }}
                          className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                        >
                          {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1" htmlFor="diver-name">
                        Diver Callsign
                      </label>
                      <input
                        id="diver-name"
                        type="text"
                        maxLength={24}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-2 min-h-[40px] rounded-lg bg-[#061322] border border-sky-400/25 text-sm text-white"
                      />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 mb-1">Submersible Hull Color</div>
                      <div className="flex items-center gap-2 pt-1">
                        {SUB_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            aria-label={`Select color ${c}`}
                            className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                              editColor === c ? "border-white scale-110" : "border-transparent opacity-75"
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 min-h-[40px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[#04101E] font-display text-xs font-bold cursor-pointer"
                  >
                    {savingProfile ? "Saving..." : "Save Diver Profile"}
                  </button>
                </form>
              )}

              {/* Achievements Grid */}
              <div>
                <h4 className="font-display text-sm text-white mb-3">
                  Achievements ({unlockedSet.size}/{ACHIEVEMENTS.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ACHIEVEMENTS.map((ach) => {
                    const unlocked = unlockedSet.has(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`p-3 rounded-xl border flex items-center gap-3 ${
                          unlocked ? "bg-[#040B14] border-cyan-400/30" : "bg-[#040B14]/50 border-white/5 opacity-60"
                        }`}
                      >
                        <AchievementBadgeSvg color={ach.badgeColor} unlocked={unlocked} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{ach.name}</div>
                          <div className="text-[11px] text-slate-400 leading-snug">{ach.description}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === "friends" && (
            <div className="space-y-4">
              {!profile ? (
                <div className="p-5 rounded-xl bg-[#040B14] border border-white/10 text-center space-y-3">
                  <p className="text-sm text-slate-300">Sign in with Google to add friends via Friend Code.</p>
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={() => void handleSignInClick()}
                    className="px-4 py-2.5 min-h-[42px] rounded-xl bg-cyan-400 disabled:opacity-60 text-[#04101E] font-display text-xs font-bold cursor-pointer"
                  >
                    {isSigningIn ? "Signing In..." : "Sign In with Google"}
                  </button>
                  {authError && <p className="text-xs text-rose-300 font-medium">{authError}</p>}
                </div>
              ) : (
                <>
                  <form onSubmit={handleAddFriend} className="flex gap-2">
                    <input
                      type="text"
                      maxLength={8}
                      placeholder="Enter Friend Code (e.g. A7K29M)"
                      value={friendCodeInput}
                      onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                      className="flex-1 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#040B14] border border-sky-400/30 font-mono-num uppercase text-sm text-white"
                    />
                    <button
                      type="submit"
                      disabled={sendingFriend || !friendCodeInput.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#04101E] font-display text-xs font-bold cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Add</span>
                    </button>
                  </form>

                  {friendMsg && <div className="text-xs text-cyan-300 font-medium">{friendMsg}</div>}

                  {pendingIncoming.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-amber-300">Pending Requests</div>
                      {pendingIncoming.map((req) => (
                        <div
                          key={req.id}
                          className="p-3 rounded-xl bg-[#040B14] border border-amber-400/30 flex items-center justify-between gap-3"
                        >
                          <span className="text-sm font-semibold text-white">{req.senderName}</span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void acceptFriendRequest(req.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-400 text-[#04101E] text-xs font-bold cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeFriendLink(req.id)}
                              className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-slate-300 cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-400">
                      Crew Friends ({acceptedFriends.length})
                    </div>
                    {acceptedFriends.length === 0 ? (
                      <div className="text-sm text-slate-400 py-6 text-center bg-[#040B14] rounded-xl border border-white/10">
                        Share your code <strong className="text-amber-300 font-mono-num">{profile.friendCode}</strong> with friends!
                      </div>
                    ) : (
                      acceptedFriends.map((link) => {
                        const friendId = link.senderId === profile.uid ? link.receiverId : link.senderId;
                        const friendName = link.senderId === profile.uid ? link.receiverName : link.senderName;
                        return (
                          <div
                            key={link.id}
                            className="p-3 rounded-xl bg-[#040B14] border border-white/10 flex items-center justify-between gap-3"
                          >
                            <span className="text-sm font-semibold text-white">{friendName}</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSendChallenge(friendId, friendName)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-xs font-semibold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Challenge</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeFriendLink(link.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-white/5 text-xs text-slate-400 hover:text-rose-300 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === "challenges" && (
            <div className="space-y-3">
              {!profile ? (
                <div className="text-sm text-slate-400 py-6 text-center">
                  Sign in with Google to receive and send friend challenges.
                </div>
              ) : challenges.length === 0 ? (
                <div className="text-sm text-slate-400 py-8 text-center bg-[#040B14] rounded-xl border border-white/10">
                  No active challenges yet. Open the Friends tab to challenge a crewmate!
                </div>
              ) : (
                challenges.map((ch) => {
                  const isIncoming = ch.targetId === profile.uid;
                  return (
                    <div
                      key={ch.id}
                      className="p-4 rounded-xl bg-[#040B14] border border-sky-400/20 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-cyan-300">
                          {isIncoming ? `From ${ch.creatorName}` : "Sent Challenge"} · {ch.mode.toUpperCase()} ({ch.seedKey})
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">
                          Target to beat: {ch.creatorDepth.toLocaleString()}m ({ch.creatorScore} pts)
                        </div>
                      </div>
                      {isIncoming && ch.status === "open" ? (
                        <button
                          type="button"
                          onClick={() => onAcceptChallenge(ch)}
                          className="px-4 py-2 min-h-[40px] rounded-xl bg-amber-400 hover:bg-amber-300 text-[#04101E] font-display text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Accept &amp; Dive
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 capitalize">{ch.status}</span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
