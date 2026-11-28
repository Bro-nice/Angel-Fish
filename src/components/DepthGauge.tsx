import { getZoneForDepth, OCEAN_ZONES } from "../types/game";

interface DepthGaugeProps {
  depth: number;
  lastGain?: number;
  maxScaleDepth?: number;
}

export function DepthGauge({ depth, lastGain = 0, maxScaleDepth = 7000 }: DepthGaugeProps) {
  const effectiveMax = Math.max(maxScaleDepth, Math.ceil((depth + 500) / 1000) * 1000);
  const progressPct = Math.max(0, Math.min(100, (depth / effectiveMax) * 100));
  const currentZone = getZoneForDepth(depth);

  return (
    <>
      {/* Desktop / Tablet Vertical Depth Gauge Overlay (right rail, low-occlusion) */}
      <aside
        aria-label="Ocean Depth Gauge"
        className="hidden md:flex fixed right-4 top-22 bottom-16 z-20 flex-col items-end pointer-events-none select-none"
      >
        <div className="bg-[#051221]/88 border border-sky-400/20 rounded-2xl px-3.5 py-4 h-full flex flex-col justify-between w-[184px]">
          {/* Gauge Header */}
          <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-white/10">
            <span className="text-[11px] font-semibold text-slate-400">Depth Gauge</span>
            <span className="font-mono-num text-sm font-bold text-cyan-300">{depth.toLocaleString()}m</span>
          </div>

          {/* Vertical Column Track */}
          <div className="relative flex-1 my-3 mr-1">
            {/* Background Track */}
            <div className="absolute right-1.5 top-0 bottom-0 w-2 rounded-full bg-[#030A14] border border-white/10 overflow-hidden">
              <div
                className="w-full rounded-full transition-all duration-700 ease-out"
                style={{
                  height: `${progressPct}%`,
                  background: "linear-gradient(180deg, #38BDF8 0%, #22D3EE 35%, #818CF8 65%, #FACC15 100%)",
                }}
              />
            </div>

            {/* Zone Milestone Markers */}
            {OCEAN_ZONES.map((zone) => {
              const pct = Math.min(97, (zone.minDepth / effectiveMax) * 100);
              const reached = depth >= zone.minDepth;
              const isCurrent = currentZone.name === zone.name;
              return (
                <div
                  key={zone.name}
                  className="absolute right-0 left-0 flex items-center justify-end gap-2 transition-opacity duration-300"
                  style={{ top: `${pct}%`, transform: "translateY(-50%)" }}
                >
                  <div className="text-right pr-1 leading-tight">
                    <div
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        isCurrent ? "text-white" : reached ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      {zone.name}
                    </div>
                    <div className="font-mono-num text-[10px] text-slate-500">
                      {zone.minDepth.toLocaleString()}m
                    </div>
                  </div>
                  <span
                    className="w-3.5 h-0.5 rounded-full shrink-0 mr-1"
                    style={{
                      backgroundColor: reached ? zone.accentHex : "rgba(148,163,184,0.28)",
                    }}
                  />
                </div>
              );
            })}

            {/* Max Trench Endpoint */}
            <div
              className="absolute right-0 left-0 flex items-center justify-end gap-2"
              style={{ top: "100%", transform: "translateY(-50%)" }}
            >
              <div className="text-right pr-1 leading-tight">
                <div className="font-mono-num text-[10px] text-amber-300/80 font-semibold">
                  {effectiveMax.toLocaleString()}m
                </div>
              </div>
              <span className="w-3.5 h-0.5 rounded-full bg-amber-400/50 shrink-0 mr-1" />
            </div>

            {/* Animated Drone / Submersible Needle */}
            <div
              className="absolute right-0 flex items-center gap-1.5 transition-all duration-700 ease-out"
              style={{ top: `${progressPct}%`, transform: "translateY(-50%)" }}
            >
              {lastGain > 0 && (
                <span className="font-mono-num text-[10px] font-bold text-amber-300 bg-[#040B14] border border-amber-400/40 px-1.5 py-0.5 rounded">
                  +{lastGain}m
                </span>
              )}
              <div
                className="w-5 h-5 rounded-full border-2 border-white flex items-center justify-center shadow-md"
                style={{ backgroundColor: currentZone.accentHex }}
              >
                <div className="w-1.5 h-1.5 rounded-full bg-[#04101E]" />
              </div>
            </div>
          </div>

          {/* Active Zone Footer */}
          <div className="pt-2 border-t border-white/10 text-right w-full">
            <div className="text-[11px] font-bold" style={{ color: currentZone.accentHex }}>
              {currentZone.name}
            </div>
            <div className="text-[10px] text-slate-400">{currentZone.subtitle}</div>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Horizontal Depth Gauge Strip */}
      <div
        aria-label="Ocean Depth Progress"
        className="md:hidden fixed left-3 right-3 top-[66px] z-20 pointer-events-none select-none"
      >
        <div className="bg-[#051221]/88 border border-sky-400/20 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between text-[11px] mb-1.5">
            <span className="font-semibold" style={{ color: currentZone.accentHex }}>
              {currentZone.name}
            </span>
            <span className="font-mono-num text-slate-300">
              {depth.toLocaleString()}m / {effectiveMax.toLocaleString()}m
            </span>
          </div>
          <div className="relative h-2 w-full rounded-full bg-[#030A14] border border-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700 ease-out"
              style={{
                width: `${progressPct}%`,
                background: "linear-gradient(90deg, #38BDF8 0%, #22D3EE 40%, #818CF8 75%, #FACC15 100%)",
              }}
            />
          </div>
          <div className="flex justify-between text-[9px] text-slate-500 font-mono-num mt-1">
            <span>0m</span>
            <span>200m Twilight</span>
            <span>1km Midnight</span>
            <span>4km Abyssal</span>
            <span>6km+ Hadal</span>
          </div>
        </div>
      </div>
    </>
  );
}
