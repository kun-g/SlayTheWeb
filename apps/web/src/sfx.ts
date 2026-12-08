class SoundController {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) this.ctx = new Ctor();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playTone(freq: number, durationSec: number, type: OscillatorType = 'triangle', gainPeak = 0.08): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.65), now + durationSec);
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  public playAttack(): void {
    this.playTone(170, 0.14, 'sawtooth', 0.09);
  }

  public playBlock(): void {
    this.playTone(420, 0.12, 'triangle', 0.07);
  }

  public playCard(): void {
    this.playTone(310, 0.08, 'sine', 0.06);
  }

  public playVictory(): void {
    this.playTone(523.25, 0.15, 'triangle', 0.08);
    setTimeout(() => this.playTone(659.25, 0.22, 'triangle', 0.08), 110);
  }
}

export const sfx = new SoundController();
