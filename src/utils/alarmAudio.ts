import type { AlarmTone } from '../types/anchor';

/**
 * Web Audio API marine alarm synthesizer.
 * Generates loud, unmistakable bridge alarm tones offline with zero external audio assets.
 * Uses a DynamicsCompressorNode to maximize perceived loudness without harsh digital clipping.
 */
class MarineAlarmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private loopTimer: number | null = null;
  private vibrateTimer: number | null = null;
  private isPlaying = false;
  private currentTone: AlarmTone = 'klaxon';
  private currentVolume = 0.95;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(10, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.currentVolume, this.ctx.currentTime);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  /**
   * Call inside a user click/tap handler (e.g. "Drop Anchor" or "Test Alarm")
   * so mobile Safari/Chrome allow audio playback later when drift occurs.
   */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
    } catch {
      // Ignore unlock failures on restricted contexts
    }
  }

  public setVolume(volume: number): void {
    this.currentVolume = Math.max(0.05, Math.min(1, volume));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.currentVolume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setTone(tone: AlarmTone): void {
    this.currentTone = tone;
  }

  private scheduleCycle(): void {
    if (!this.isPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    if (this.currentTone === 'klaxon') {
      // Piercing dual-oscillator marine general alarm klaxon (2 blasts per cycle)
      const blastStarts = [0, 0.42];
      for (const offset of blastStarts) {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const env = ctx.createGain();

        osc1.type = 'sawtooth';
        osc2.type = 'square';
        osc1.frequency.setValueAtTime(620, now + offset);
        osc1.frequency.linearRampToValueAtTime(540, now + offset + 0.32);
        osc2.frequency.setValueAtTime(930, now + offset);
        osc2.frequency.linearRampToValueAtTime(810, now + offset + 0.32);

        env.gain.setValueAtTime(0.001, now + offset);
        env.gain.linearRampToValueAtTime(0.65, now + offset + 0.02);
        env.gain.setValueAtTime(0.65, now + offset + 0.28);
        env.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.35);

        osc1.connect(env);
        osc2.connect(env);
        env.connect(this.masterGain);

        osc1.start(now + offset);
        osc2.start(now + offset);
        osc1.stop(now + offset + 0.36);
        osc2.stop(now + offset + 0.36);
      }
      this.loopTimer = window.setTimeout(() => this.scheduleCycle(), 1050);
    } else if (this.currentTone === 'siren') {
      // High-low European marine dual-tone emergency siren
      const osc = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = 'sawtooth';
      oscHarm.type = 'triangle';

      osc.frequency.setValueAtTime(880, now);
      osc.frequency.linearRampToValueAtTime(1480, now + 0.45);
      osc.frequency.linearRampToValueAtTime(880, now + 0.9);

      oscHarm.frequency.setValueAtTime(1760, now);
      oscHarm.frequency.linearRampToValueAtTime(2960, now + 0.45);
      oscHarm.frequency.linearRampToValueAtTime(1760, now + 0.9);

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.6, now + 0.03);
      env.gain.setValueAtTime(0.6, now + 0.85);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.94);

      osc.connect(env);
      oscHarm.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      oscHarm.start(now);
      osc.stop(now + 0.96);
      oscHarm.stop(now + 0.96);

      this.loopTimer = window.setTimeout(() => this.scheduleCycle(), 980);
    } else {
      // Rapid 4-beep high-frequency bridge chartplotter piezo pulse
      const beeps = [0, 0.16, 0.32, 0.48];
      for (const offset of beeps) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(2450, now + offset);

        env.gain.setValueAtTime(0.001, now + offset);
        env.gain.linearRampToValueAtTime(0.55, now + offset + 0.01);
        env.gain.setValueAtTime(0.55, now + offset + 0.09);
        env.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);

        osc.connect(env);
        env.connect(this.masterGain);

        osc.start(now + offset);
        osc.stop(now + offset + 0.13);
      }
      this.loopTimer = window.setTimeout(() => this.scheduleCycle(), 1100);
    }
  }

  public start(tone: AlarmTone, volume: number, vibrate: boolean): void {
    this.currentTone = tone;
    this.setVolume(volume);
    if (this.isPlaying) return;

    this.isPlaying = true;
    this.scheduleCycle();

    if (vibrate && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const triggerVib = () => {
        if (!this.isPlaying) return;
        try {
          navigator.vibrate([400, 150, 400, 350]);
        } catch {
          // Ignore unsupported vibration errors
        }
      };
      triggerVib();
      this.vibrateTimer = window.setInterval(triggerVib, 1400);
    }
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.loopTimer !== null) {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.vibrateTimer !== null) {
      window.clearInterval(this.vibrateTimer);
      this.vibrateTimer = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  }

  public playShortWarningChirp(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.setVolume(volume);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.35, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

export const alarmEngine = new MarineAlarmEngine();
