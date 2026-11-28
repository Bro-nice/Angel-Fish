import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { GraphicsQuality } from "../types/game";

export interface OceanCanvasHandle {
  triggerBurst: (colorHex: string, intensity: number) => void;
  triggerSonar: (colorHex?: string) => void;
}

interface OceanCanvasProps {
  targetDepth: number;
  quality: GraphicsQuality;
  subDockedLeft?: boolean;
  subColor?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: "bubble" | "plankton" | "burst";
}

interface SonarRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface Creature {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
  kind: "fish" | "jelly" | "angler";
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpColor(c1: string, c2: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(c1);
  const [r2, g2, b2] = hexToRgb(c2);
  return `rgb(${Math.round(lerp(r1, r2, t))}, ${Math.round(lerp(g1, g2, t))}, ${Math.round(lerp(b1, b2, t))})`;
}

const ZONE_PALETTES = [
  { depth: 0, top: "#0B4366", bottom: "#072642" },
  { depth: 500, top: "#072B4A", bottom: "#051A30" },
  { depth: 1500, top: "#051933", bottom: "#030E20" },
  { depth: 3500, top: "#040D1E", bottom: "#020612" },
  { depth: 6000, top: "#030714", bottom: "#010309" },
];

function getSkyWaterColors(depth: number): [string, string] {
  for (let i = 0; i < ZONE_PALETTES.length - 1; i++) {
    const a = ZONE_PALETTES[i];
    const b = ZONE_PALETTES[i + 1];
    if (depth <= b.depth) {
      const t = Math.max(0, Math.min(1, (depth - a.depth) / (b.depth - a.depth)));
      return [lerpColor(a.top, b.top, t), lerpColor(a.bottom, b.bottom, t)];
    }
  }
  const last = ZONE_PALETTES[ZONE_PALETTES.length - 1];
  return [last.top, last.bottom];
}

export const OceanCanvas = forwardRef<OceanCanvasHandle, OceanCanvasProps>(function OceanCanvas(
  { targetDepth, quality, subDockedLeft = false, subColor = "#7DD3FC" },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetDepthRef = useRef(targetDepth);
  const qualityRef = useRef(quality);
  const dockedLeftRef = useRef(subDockedLeft);
  const subColorRef = useRef(subColor);

  targetDepthRef.current = targetDepth;
  qualityRef.current = quality;
  dockedLeftRef.current = subDockedLeft;
  subColorRef.current = subColor;

  const stateRef = useRef<{
    currentDepth: number;
    shake: number;
    boost: number;
    time: number;
    particles: Particle[];
    rings: SonarRing[];
    creatures: Creature[];
    subX: number;
    subY: number;
    reducedMotion: boolean;
  }>({
    currentDepth: targetDepth,
    shake: 0,
    boost: 0,
    time: 0,
    particles: [],
    rings: [],
    creatures: [],
    subX: 180,
    subY: 160,
    reducedMotion: false,
  });

  useImperativeHandle(ref, () => ({
    triggerBurst(colorHex: string, intensity: number) {
      const st = stateRef.current;
      if (st.reducedMotion) return;
      const count = qualityRef.current === "high" ? Math.round(14 + intensity * 28) : Math.round(8 + intensity * 14);
      st.shake = Math.min(14, st.shake + intensity * 10);
      st.boost = Math.min(1.5, st.boost + 0.6 + intensity * 0.8);

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = (65 + Math.random() * 190) * (0.6 + intensity * 0.8);
        st.particles.push({
          x: st.subX,
          y: st.subY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 3.8,
          alpha: 0.95,
          life: 0,
          maxLife: 0.6 + Math.random() * 0.7,
          color: colorHex,
          kind: "burst",
        });
      }
      st.rings.push({
        x: st.subX,
        y: st.subY,
        radius: 26,
        maxRadius: 170 + intensity * 160,
        alpha: 0.75,
        color: colorHex,
      });
    },
    triggerSonar(colorHex = "#22D3EE") {
      const st = stateRef.current;
      if (st.reducedMotion) return;
      st.rings.push({
        x: st.subX,
        y: st.subY,
        radius: 24,
        maxRadius: 280,
        alpha: 0.6,
        color: colorHex,
      });
    },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    stateRef.current.reducedMotion = mediaQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const maxDpr = qualityRef.current === "high" ? 2 : 1.25;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    // Seed ambient particles & creatures
    const st = stateRef.current;
    if (st.particles.length === 0) {
      const ambientCount = qualityRef.current === "high" ? 72 : 34;
      for (let i = 0; i < ambientCount; i++) {
        const isBubble = i % 3 === 0;
        st.particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 14,
          vy: isBubble ? -(18 + Math.random() * 30) : -(4 + Math.random() * 14),
          size: isBubble ? 1.4 + Math.random() * 2.8 : 1 + Math.random() * 2.2,
          alpha: 0.2 + Math.random() * 0.45,
          life: Math.random() * 5,
          maxLife: 999,
          color: isBubble ? "#BAE6FD" : i % 5 === 0 ? "#FACC15" : "#22D3EE",
          kind: isBubble ? "bubble" : "plankton",
        });
      }
    }

    if (st.creatures.length === 0) {
      for (let i = 0; i < 8; i++) {
        st.creatures.push({
          x: Math.random() * width,
          y: 80 + Math.random() * Math.max(200, height - 160),
          speed: (14 + Math.random() * 26) * (i % 2 === 0 ? 1 : -1),
          size: 0.7 + Math.random() * 0.7,
          phase: Math.random() * Math.PI * 2,
          kind: i < 4 ? "fish" : i < 7 ? "jelly" : "angler",
        });
      }
    }

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(rawDt, 0.05);

      const s = stateRef.current;
      s.time += dt;

      // Smooth depth interpolation
      const depthDiff = targetDepthRef.current - s.currentDepth;
      const diveVelocity = Math.abs(depthDiff);
      s.currentDepth += depthDiff * Math.min(1, dt * 3.8);
      s.shake = Math.max(0, s.shake - dt * 24);
      s.boost = Math.max(0, s.boost - dt * 1.6);

      const shakeX = s.reducedMotion ? 0 : (Math.random() - 0.5) * s.shake;
      const shakeY = s.reducedMotion ? 0 : (Math.random() - 0.5) * s.shake;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 1. Smooth Ocean Gradient Backdrop
      const [topCol, botCol] = getSkyWaterColors(s.currentDepth);
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, topCol);
      grad.addColorStop(1, botCol);
      ctx.fillStyle = grad;
      ctx.fillRect(-20, -20, width + 40, height + 40);

      // 2. Sunlight Caustic Shafts (fade out by 1400m)
      const lightVisibility = Math.max(0, 1 - s.currentDepth / 1400);
      if (lightVisibility > 0.02 && qualityRef.current === "high") {
        ctx.save();
        for (let i = 0; i < 4; i++) {
          const sway = Math.sin(s.time * 0.35 + i * 1.4) * 35;
          const beamX = width * (0.18 + i * 0.22) + sway;
          const beamGrad = ctx.createLinearGradient(beamX, 0, beamX + 80, height * 0.85);
          beamGrad.addColorStop(0, `rgba(125, 211, 252, ${0.1 * lightVisibility})`);
          beamGrad.addColorStop(1, "rgba(125, 211, 252, 0)");
          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(beamX - 40, 0);
          ctx.lineTo(beamX + 60, 0);
          ctx.lineTo(beamX + 190, height * 0.88);
          ctx.lineTo(beamX - 20, height * 0.88);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Scrolling Depth Grid Markers (every 250m)
      const pxPerMeter = 0.45;
      const stepMeters = 250;
      const startMeter = Math.floor((s.currentDepth - 400) / stepMeters) * stepMeters;
      ctx.save();
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = "right";
      for (let m = Math.max(0, startMeter); m < s.currentDepth + 1200; m += stepMeters) {
        const screenY = height * 0.45 + (m - s.currentDepth) * pxPerMeter;
        if (screenY < -20 || screenY > height + 20) continue;
        ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, screenY);
        ctx.lineTo(width, screenY);
        ctx.stroke();

        ctx.fillStyle = "rgba(148, 163, 184, 0.25)";
        ctx.fillText(`${m.toLocaleString()}m`, width - 16, screenY - 5);
      }
      ctx.restore();

      // 4. Deep Trench Walls at 3500m+
      if (s.currentDepth > 3200) {
        const wallAlpha = Math.min(0.42, (s.currentDepth - 3200) / 3000);
        ctx.fillStyle = `rgba(2, 6, 18, ${wallAlpha})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let y = 0; y <= height; y += 60) {
          const wave = Math.sin((y + s.currentDepth * 0.2) * 0.015) * 18;
          ctx.lineTo(28 + wave, y);
        }
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(width, 0);
        for (let y = 0; y <= height; y += 60) {
          const wave = Math.cos((y + s.currentDepth * 0.18) * 0.015) * 18;
          ctx.lineTo(width - 28 + wave, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
      }

      // 5. Ambient Marine Silhouettes
      const isDeep = s.currentDepth > 1200;
      for (const c of s.creatures) {
        if (!s.reducedMotion) {
          c.x += c.speed * dt;
          c.y -= Math.min(180, diveVelocity * 0.35) * dt;
        }
        if (c.x > width + 80) c.x = -80;
        if (c.x < -80) c.x = width + 80;
        if (c.y < -80) c.y = height + 60;
        if (c.y > height + 80) c.y = -60;

        ctx.save();
        ctx.translate(c.x, c.y + Math.sin(s.time * 1.8 + c.phase) * 6);
        const dir = c.speed >= 0 ? 1 : -1;
        ctx.scale(dir * c.size, c.size);

        if (c.kind === "fish" && s.currentDepth < 2500) {
          ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
          ctx.beginPath();
          ctx.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-16, 0);
          ctx.lineTo(-26, -7);
          ctx.lineTo(-26, 7);
          ctx.closePath();
          ctx.fill();
        } else if (c.kind === "jelly") {
          ctx.fillStyle = isDeep ? "rgba(192, 132, 252, 0.16)" : "rgba(34, 211, 238, 0.13)";
          ctx.beginPath();
          ctx.arc(0, 0, 14, Math.PI, 0);
          ctx.fill();
          ctx.strokeStyle = isDeep ? "rgba(232, 121, 249, 0.16)" : "rgba(34, 211, 238, 0.14)";
          ctx.lineWidth = 1.5;
          for (let t = -8; t <= 8; t += 5) {
            ctx.beginPath();
            ctx.moveTo(t, 0);
            ctx.quadraticCurveTo(t + Math.sin(s.time * 3 + t) * 4, 14, t, 26);
            ctx.stroke();
          }
        } else if (c.kind === "angler" && s.currentDepth > 1800) {
          ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
          ctx.beginPath();
          ctx.ellipse(0, 0, 20, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(250, 204, 21, 0.55)";
          ctx.beginPath();
          ctx.arc(24, -12, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 6. Submersible Placement & Rendering
      const targetSubX = dockedLeftRef.current
        ? Math.max(96, Math.min(width * 0.16, 220))
        : width < 640
          ? width * 0.5
          : width * 0.2;
      const targetSubY = dockedLeftRef.current
        ? Math.max(120, height * 0.24)
        : width < 640
          ? 106
          : height * 0.28;

      s.subX += (targetSubX - s.subX) * Math.min(1, dt * 4);
      s.subY += (targetSubY - s.subY) * Math.min(1, dt * 4);

      const bobY = s.reducedMotion ? 0 : Math.sin(s.time * 2.1) * 6;
      const diveTilt = Math.min(0.24, diveVelocity * 0.0008 + s.boost * 0.12);

      ctx.save();
      ctx.translate(s.subX, s.subY + bobY);
      ctx.rotate(diveTilt);

      // Volumetric headlight beam
      const beamAlpha = 0.08 + Math.min(0.16, s.currentDepth / 5000);
      const beamGrad = ctx.createLinearGradient(34, 2, 290, 40);
      beamGrad.addColorStop(0, `rgba(253, 224, 71, ${beamAlpha})`);
      beamGrad.addColorStop(0.5, `rgba(34, 211, 238, ${beamAlpha * 0.45})`);
      beamGrad.addColorStop(1, "rgba(34, 211, 238, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(32, -4);
      ctx.lineTo(295, -54);
      ctx.lineTo(295, 76);
      ctx.lineTo(32, 10);
      ctx.closePath();
      ctx.fill();

      // Rear propeller blades
      const propSpin = Math.sin(s.time * (18 + s.boost * 24)) * 10;
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-42, -propSpin);
      ctx.lineTo(-42, propSpin);
      ctx.stroke();

      // Hull
      const hullGrad = ctx.createLinearGradient(0, -18, 0, 18);
      hullGrad.addColorStop(0, "#1E4E79");
      hullGrad.addColorStop(1, "#0B243B");
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = subColorRef.current || "#7DD3FC";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 38, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Conning tower
      ctx.fillStyle = "#164E63";
      ctx.beginPath();
      ctx.roundRect(-12, -28, 22, 12, 4);
      ctx.fill();
      ctx.stroke();

      // Main illuminated porthole
      ctx.fillStyle = "#FDE047";
      ctx.beginPath();
      ctx.arc(16, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#E0F2FE";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Secondary portholes
      ctx.fillStyle = "#22D3EE";
      ctx.beginPath();
      ctx.arc(-6, 0, 3.8, 0, Math.PI * 2);
      ctx.arc(-19, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 7. Sonar Shockwave Rings
      for (let i = s.rings.length - 1; i >= 0; i--) {
        const ring = s.rings[i];
        ring.radius += dt * 260;
        ring.alpha -= dt * 0.85;
        if (ring.alpha <= 0 || ring.radius >= ring.maxRadius) {
          s.rings.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = Math.max(0, ring.alpha);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Pooled Bubbles, Plankton & Burst Particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        if (p.kind === "burst") {
          p.life += dt;
          if (p.life >= p.maxLife) {
            s.particles.splice(i, 1);
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy *= 0.94;
          const progress = p.life / p.maxLife;
          ctx.save();
          ctx.globalAlpha = (1 - progress) * p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - progress * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          if (!s.reducedMotion) {
            p.x += p.vx * dt;
            p.y += (p.vy - Math.min(260, diveVelocity * 0.65)) * dt;
          }
          if (p.y < -15) {
            p.y = height + 10;
            p.x = Math.random() * width;
          } else if (p.y > height + 15) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;

          ctx.save();
          ctx.globalAlpha = p.alpha * (p.kind === "plankton" && s.currentDepth > 800 ? 1.3 : 0.85);
          if (p.kind === "bubble") {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
    };
  }, [quality]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    />
  );
});
