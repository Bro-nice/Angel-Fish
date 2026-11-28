import type { RarityTier } from "../types/game";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      const saved = localStorage.getItem("abyssal_muted");
      if (saved === "true") this.muted = true;
    } catch {
      // ignore storage failure
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem("abyssal_muted", String(this.muted));
    } catch {
      // ignore
    }
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "sine",
    volume = 0.08,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSonarPing() {
    this.playTone(980, 0.36, "sine", 0.07, 0, 920);
    this.playTone(1470, 0.25, "sine", 0.03, 0.08, 1420);
  }

  public playTick(urgent = false) {
    this.playTone(urgent ? 880 : 620, 0.06, "triangle", urgent ? 0.055 : 0.03);
  }

  public playHint() {
    this.playTone(587.33, 0.14, "sine", 0.06, 0);
    this.playTone(880, 0.24, "sine", 0.06, 0.08);
  }

  public playMiss() {
    this.playTone(190, 0.22, "triangle", 0.08, 0, 110);
    this.playTone(130, 0.28, "sine", 0.06, 0.06, 85);
  }

  public playPufferPop() {
    this.playTone(160, 0.35, "sawtooth", 0.08, 0, 48);
    this.playTone(110, 0.42, "triangle", 0.09, 0.03, 42);
  }

  public playTierReward(tier: RarityTier) {
    switch (tier) {
      case "Plankton":
        this.playTone(400, 0.16, "sine", 0.06, 0);
        break;
      case "Too Clever":
        this.playTone(440, 0.14, "triangle", 0.065, 0);
        this.playTone(415, 0.18, "triangle", 0.055, 0.07);
        break;
      case "Schooler":
        this.playTone(493.88, 0.16, "sine", 0.07, 0);
        this.playTone(659.25, 0.24, "sine", 0.07, 0.07);
        break;
      case "Rare":
        this.playTone(523.25, 0.15, "sine", 0.07, 0);
        this.playTone(659.25, 0.16, "sine", 0.07, 0.07);
        this.playTone(783.99, 0.28, "triangle", 0.07, 0.14);
        break;
      case "Deep Cut":
        this.playTone(261.63, 0.32, "sine", 0.06, 0);
        this.playTone(523.25, 0.18, "sine", 0.07, 0.02);
        this.playTone(659.25, 0.18, "sine", 0.07, 0.09);
        this.playTone(987.77, 0.35, "sine", 0.075, 0.16);
        break;
      case "One in a Krillion":
        this.playTone(196, 0.6, "sine", 0.08, 0);
        this.playTone(587.33, 0.22, "triangle", 0.07, 0.03);
        this.playTone(739.99, 0.22, "sine", 0.07, 0.09);
        this.playTone(880, 0.26, "sine", 0.08, 0.15);
        this.playTone(1174.66, 0.4, "sine", 0.08, 0.21);
        this.playTone(1479.98, 0.55, "sine", 0.07, 0.28);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
