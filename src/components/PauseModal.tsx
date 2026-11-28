import { Home, Play, RotateCcw } from "lucide-react";

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function PauseModal({ onResume, onRestart, onQuit }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#020812]/78">
      <div className="w-full max-w-sm bg-[#061322] border border-sky-400/25 rounded-2xl p-6 shadow-2xl animate-pop-in text-center">
        <h2 className="font-display text-2xl font-bold text-white mb-1">Dive Paused</h2>
        <p className="text-xs text-slate-400 mb-6">Holding depth at current coordinates</p>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#04101E] font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Resume Dive</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full py-3 px-4 min-h-[46px] rounded-xl bg-white/8 hover:bg-white/14 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            onClick={onQuit}
            className="w-full py-3 px-4 min-h-[46px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Return to Surface</span>
          </button>
        </div>
      </div>
    </div>
  );
}
