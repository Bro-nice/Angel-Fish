import type { SVGProps } from "react";

export function PelagiaLogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id="pelagia-crest" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
        <linearGradient id="pelagia-sub" x1="16" y1="24" x2="48" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#7DD3FC" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="#061A2E" stroke="url(#pelagia-crest)" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="22" stroke="#22D3EE" strokeOpacity="0.25" strokeWidth="1" strokeDasharray="3 3" />
      {/* Conning tower */}
      <rect x="27" y="19" width="10" height="7" rx="2.5" fill="#0E7490" stroke="#7DD3FC" strokeWidth="1.5" />
      {/* Sub hull */}
      <ellipse cx="32" cy="33" rx="17" ry="9" fill="url(#pelagia-sub)" />
      {/* Glowing porthole */}
      <circle cx="39" cy="33" r="4" fill="#FACC15" stroke="#082F49" strokeWidth="1.5" />
      <circle cx="26" cy="33" r="2.2" fill="#082F49" />
      {/* Propeller fins */}
      <path d="M12 28L16 33L12 38" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Sonar arcs */}
      <path d="M47 24C50 27 50 39 47 42" stroke="#FACC15" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

export function PixelPufferSvg({
  inflation = 0,
  angry = false,
  className = "w-20 h-20",
}: {
  inflation?: number;
  angry?: boolean;
  className?: string;
}) {
  const scale = 1 + inflation * 0.34;
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      className={className}
      style={{ transform: `scale(${scale})`, transition: "transform 160ms ease-out" }}
      aria-hidden="true"
    >
      <g stroke={angry ? "#FB7185" : "#FDE047"} strokeWidth="3" strokeLinecap="round">
        <line x1="48" y1="8" x2="48" y2="16" />
        <line x1="48" y1="80" x2="48" y2="88" />
        <line x1="8" y1="48" x2="16" y2="48" />
        <line x1="80" y1="48" x2="88" y2="48" />
        <line x1="20" y1="20" x2="26" y2="26" />
        <line x1="76" y1="20" x2="70" y2="26" />
        <line x1="20" y1="76" x2="26" y2="70" />
        <line x1="76" y1="76" x2="70" y2="70" />
      </g>
      <circle
        cx="48"
        cy="48"
        r="28"
        fill={angry ? "#F43F5E" : "#F59E0B"}
        stroke={angry ? "#FDA4AF" : "#FEF08A"}
        strokeWidth="2.5"
      />
      <ellipse cx="48" cy="56" rx="18" ry="14" fill={angry ? "#FFE4E6" : "#FEF3C7"} opacity="0.88" />
      <circle cx="38" cy="42" r="4.5" fill="#FFFFFF" />
      <circle cx="58" cy="42" r="4.5" fill="#FFFFFF" />
      <circle cx="39" cy="42" r="2.2" fill="#0F172A" />
      <circle cx="59" cy="42" r="2.2" fill="#0F172A" />
      {angry ? (
        <circle cx="48" cy="56" r="4" fill="#881337" />
      ) : (
        <path d="M43 54C45 57 51 57 53 54" stroke="#78350F" strokeWidth="2.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function AchievementBadgeSvg({ color, unlocked }: { color: string; unlocked: boolean }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className="w-8 h-8 shrink-0" aria-hidden="true">
      <circle
        cx="16"
        cy="16"
        r="13"
        fill={unlocked ? "#061A2E" : "#0F172A"}
        stroke={unlocked ? color : "#334155"}
        strokeWidth="2"
      />
      <circle cx="16" cy="16" r="7" fill={unlocked ? color : "#475569"} opacity={unlocked ? 0.9 : 0.45} />
      <circle cx="16" cy="16" r="3" fill={unlocked ? "#04101E" : "#1E293B"} />
    </svg>
  );
}
