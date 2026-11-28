import { Award, X } from "lucide-react";
import type { SavedStats } from "../types/game";
import { getTierColor } from "../types/game";

interface LogbookModalProps {
  stats: SavedStats;
  onClose: () => void;
}

export function LogbookModal({ stats, onClose }: LogbookModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#020812]/80">
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col bg-[#061322] border border-sky-400/25 rounded-2xl shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Dive Logbook</h2>
            <p className="text-xs text-slate-400">Personal records &amp; Deep Cut / Krillion finds</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close logbook"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#040B14] border border-white/10">
              <div className="text-xs text-slate-400 mb-1">Deepest Dive</div>
              <div className="font-mono-num text-xl font-bold text-cyan-300">{stats.bestDepth.toLocaleString()}m</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#040B14] border border-white/10">
              <div className="text-xs text-slate-400 mb-1">Daily Streak</div>
              <div className="font-mono-num text-xl font-bold text-amber-300">{stats.dailyStreak} days</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#040B14] border border-white/10">
              <div className="text-xs text-slate-400 mb-1">Unlimited Best</div>
              <div className="font-mono-num text-xl font-bold text-white">{stats.endlessBestDepth.toLocaleString()}m</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#040B14] border border-white/10">
              <div className="text-xs text-slate-400 mb-1">Party Wins</div>
              <div className="font-mono-num text-xl font-bold text-emerald-300">{stats.partyWins}</div>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 mb-3">
              <Award className="w-4 h-4 text-amber-300" />
              <h3 className="font-display text-sm font-bold text-white">Deep Cut &amp; Krillion Vault</h3>
            </div>
            {stats.rareDiscoveries.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">
                Score Deep Cut (85) or One in a Krillion (100) answers to save them here.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {stats.rareDiscoveries.map((item, idx) => {
                  const tc = getTierColor(item.tier);
                  return (
                    <div key={`${item.answer}-${idx}`} className="p-3 rounded-xl bg-[#040B14] border border-white/10">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-sm text-white truncate">{item.answer}</span>
                        <span className={`font-mono-num text-xs font-bold shrink-0 ${tc.text}`}>
                          {item.score} pts
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate">{item.prompt}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {stats.recentDives.length > 0 && (
            <div>
              <h3 className="font-display text-sm font-bold text-white mb-2.5">Recent Dives</h3>
              <div className="divide-y divide-white/10">
                {stats.recentDives.slice(0, 8).map((d) => (
                  <div key={d.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-slate-200 capitalize">
                        {d.mode === "endless" ? "Unlimited" : d.mode}
                      </span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                      <span className="text-slate-400">{d.date}</span>
                    </div>
                    <div className="font-mono-num text-cyan-300 font-semibold">
                      {d.totalDepth.toLocaleString()}m ({d.totalScore} pts)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
