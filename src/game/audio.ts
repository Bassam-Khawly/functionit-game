const MUTE_STORAGE_KEY = 'codeblade_muted';

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private volume: number = 0.8;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.001) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master bus: warm low-pass shelf + soft compressor so layered hits stay punchy, never harsh
      const master = ctx.createGain();
      master.gain.value = this.volume * 0.9;

      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 5400;
      warmth.Q.value = 0.55;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;

      const dry = ctx.createGain();
      dry.gain.value = 0.92;

      const wet = ctx.createGain();
      wet.gain.value = 0.24;

      // Procedural impulse-response room reverb (tiny 0.85s hall)
      const convolver = ctx.createConvolver();
      convolver.buffer = this.createImpulseResponse(ctx, 0.9, 2.8);

      dry.connect(warmth);
      wet.connect(convolver);
      convolver.connect(warmth);
      warmth.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      this.masterGain = master;
      this.dryGain = dry;
      this.wetGain = wet;

      // Pre-generate 1.2s white noise buffer for zero-allocation crisp transients
      const nLen = Math.floor(ctx.sampleRate * 1.2);
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = nBuf;
    }

    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.volume * 0.9, this.ctx.currentTime);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return Math.round(this.volume * 100);
  }

  public setVolume(percent: number): void {
    this.volume = Math.max(0, Math.min(1, percent / 100));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.9, this.ctx.currentTime, 0.02);
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(mute));
    } catch {
      // Ignore storage errors
    }
  }

  private route(node: AudioNode, sendWet = 0.25): void {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    node.connect(this.dryGain);
    if (sendWet > 0) {
      const send = this.ctx.createGain();
      send.gain.value = sendWet;
      node.connect(send);
      send.connect(this.wetGain);
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.14,
    delay = 0,
    sendWet = 0.25,
    filterHz?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + Math.min(0.012, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    let last: AudioNode = osc;
    if (filterHz) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterHz, now);
      f.Q.value = 1.1;
      last.connect(f);
      last = f;
    }

    last.connect(env);
    this.route(env, sendWet);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private noise(
    duration: number,
    freqStart: number,
    freqEnd: number,
    gainLevel = 0.12,
    q = 1.2,
    delay = 0,
    filterType: BiquadFilterType = 'bandpass',
    sendWet = 0.22
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(60, freqStart), now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), now + duration);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(env);
    this.route(env, sendWet);
    src.start(now, Math.random() * 0.35, duration + 0.04);
  }

  private lastHoverTickMs = 0;

  public playClick(): void {
    this.tone(720, 480, 0.045, 'sine', 0.07, 0, 0.08);
    this.noise(0.02, 3200, 1800, 0.03, 2.5, 0, 'bandpass', 0.05);
  }

  public playHoverTick(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastHoverTickMs < 42) return;
    this.lastHoverTickMs = now;
    // Crisp soft mechanical "tek" tick when moving across menu options
    this.tone(1180, 620, 0.022, 'triangle', 0.055, 0, 0.03, 3800);
    this.noise(0.014, 3900, 2100, 0.035, 3.2, 0, 'bandpass', 0.02);
  }

  public playStep(): void {
    const j = 0.9 + Math.random() * 0.2;
    this.tone(118 * j, 58 * j, 0.075, 'sine', 0.14, 0, 0.08);
    this.noise(0.055, 620 * j, 220 * j, 0.055, 1.4, 0, 'bandpass', 0.1);
  }

  public playVarAssign(): void {
    this.tone(523.25, 523.25, 0.07, 'sine', 0.09, 0, 0.2);
    this.tone(659.25, 783.99, 0.11, 'triangle', 0.07, 0.04, 0.28, 2800);
  }

  public playEquip(): void {
    // Smooth metallic slide + crisp latch click
    this.noise(0.14, 1800, 4800, 0.09, 2.6, 0, 'bandpass', 0.3);
    this.tone(294, 440, 0.08, 'triangle', 0.1, 0, 0.2, 1800);
    this.tone(1174, 1480, 0.12, 'sine', 0.075, 0.065, 0.4);
  }

  public playSlash(): void {
    // Layered sword swing: weighty air swoosh + bright singing steel shimmer
    const j = 0.95 + Math.random() * 0.1;
    this.noise(0.18, 2600 * j, 340 * j, 0.22, 0.95, 0, 'bandpass', 0.32);
    this.tone(420 * j, 110 * j, 0.14, 'sawtooth', 0.085, 0, 0.2, 1400);
    this.tone(1820 * j, 1240 * j, 0.15, 'triangle', 0.045, 0.02, 0.45);
    this.tone(2740 * j, 2280 * j, 0.11, 'sine', 0.028, 0.03, 0.5);
  }

  public playBowShoot(): void {
    // Bowstring elastic twang + crisp arrow whistle
    const j = 0.95 + Math.random() * 0.1;
    this.tone(280 * j, 96 * j, 0.14, 'triangle', 0.18, 0, 0.22);
    this.tone(560 * j, 240 * j, 0.09, 'sine', 0.09, 0.008, 0.3);
    this.noise(0.16, 3600 * j, 900 * j, 0.085, 2.4, 0.015, 'bandpass', 0.35);
  }

  public playGunshot(): void {
    // Realistic layered gunshot: supersonic crack + gunpowder blast + tight chest thump + brass clink
    const j = 0.94 + Math.random() * 0.12;
    // Ultra-short supersonic muzzle crack (no tonal laser sweep)
    this.noise(0.024, 4800 * j, 1900 * j, 0.42, 0.85, 0, 'highpass', 0.18);
    // Midrange explosive gunpowder bark
    this.noise(0.11, 1450 * j, 280 * j, 0.34, 0.7, 0.002, 'bandpass', 0.35);
    // Deep outdoor barrel tail / canyon thump
    this.noise(0.28, 620 * j, 110 * j, 0.24, 0.65, 0.012, 'lowpass', 0.62);
    // Very short sub chest punch (felt, never tonal/sci-fi)
    this.tone(92 * j, 34 * j, 0.068, 'sine', 0.28, 0, 0.12);
    // Subtle metallic action / brass shell casing tick
    this.noise(0.032, 3200 * j, 1800 * j, 0.055, 3.6, 0.14, 'bandpass', 0.22);
    this.tone(4200 * j, 3900 * j, 0.04, 'sine', 0.018, 0.155, 0.28);
  }

  public playLaser(): void {
    // Rich twin-oscillator plasma beam sweep with electric resonance
    const j = 0.96 + Math.random() * 0.08;
    this.tone(1960 * j, 220 * j, 0.22, 'sawtooth', 0.11, 0, 0.42, 3200);
    this.tone(1320 * j, 180 * j, 0.2, 'triangle', 0.1, 0, 0.38);
    this.tone(2640 * j, 520 * j, 0.12, 'sine', 0.065, 0.01, 0.5);
    this.noise(0.14, 4200, 1200, 0.06, 3.0, 0, 'bandpass', 0.35);
  }

  public playUnlock(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n, 0.28, 'triangle', 0.11, idx * 0.065, 0.5, 3600);
      this.tone(n * 2, n * 2, 0.18, 'sine', 0.035, idx * 0.065, 0.55);
    });
  }

  public playHit(heavy = false): void {
    // Deep punchy impact + crisp grit + optional crystalline defeat chime
    this.tone(heavy ? 135 : 190, 38, heavy ? 0.24 : 0.12, 'sine', heavy ? 0.3 : 0.2, 0, 0.22);
    this.noise(
      heavy ? 0.22 : 0.12,
      heavy ? 900 : 1400,
      160,
      heavy ? 0.2 : 0.13,
      1.1,
      0,
      'bandpass',
      0.28
    );
    this.tone(heavy ? 220 : 280, 62, heavy ? 0.16 : 0.09, 'triangle', heavy ? 0.12 : 0.08, 0, 0.18, 1200);

    if (heavy) {
      // Satisfying defeat sparkle
      this.tone(587.33, 587.33, 0.22, 'sine', 0.07, 0.07, 0.55);
      this.tone(880, 880, 0.32, 'triangle', 0.075, 0.13, 0.62);
      this.tone(1174.66, 1174.66, 0.42, 'sine', 0.055, 0.19, 0.7);
    }
  }

  public playEnemyAttack(): void {
    this.noise(0.16, 1100, 210, 0.17, 1.0, 0, 'bandpass', 0.25);
    this.tone(185, 58, 0.2, 'sawtooth', 0.13, 0, 0.22, 950);
    this.tone(105, 42, 0.22, 'sine', 0.22, 0, 0.2);
  }

  public playPickup(): void {
    // Warm rising glass chime for potions & coins
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, i) => {
      this.tone(n, n, 0.22, 'sine', 0.09, i * 0.055, 0.52);
      this.tone(n * 0.5, n * 0.5, 0.2, 'triangle', 0.045, i * 0.055, 0.35);
    });
  }

  public playChestOpen(): void {
    // Golden treasure burst + warm harmonic chord
    this.noise(0.16, 800, 3200, 0.08, 1.8, 0, 'bandpass', 0.35);
    const notes = [392, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((n, idx) => {
      this.tone(n, n, 0.38, 'triangle', 0.095, idx * 0.06, 0.58, 3800);
      this.tone(n * 2, n * 2, 0.24, 'sine', 0.03, idx * 0.06, 0.65);
    });
  }

  public playCompileSuccess(): void {
    this.tone(440, 440, 0.14, 'sine', 0.08, 0, 0.35);
    this.tone(659.25, 659.25, 0.24, 'triangle', 0.085, 0.055, 0.45, 2900);
  }

  public playWaveClear(): void {
    const chord = [261.63, 329.63, 392, 523.25, 659.25, 783.99];
    chord.forEach((n, idx) => {
      this.tone(n, n, 0.55, 'triangle', 0.085, idx * 0.075, 0.6, 3600);
      if (idx >= 3) {
        this.tone(n * 1.5, n * 1.5, 0.4, 'sine', 0.032, idx * 0.075 + 0.02, 0.65);
      }
    });
  }

  public playGameOver(): void {
    const notes = [293.66, 261.63, 220, 174.61];
    notes.forEach((n, idx) => {
      this.tone(n, n * 0.96, 0.55, 'triangle', 0.1, idx * 0.18, 0.6, 1200);
      this.tone(n / 2, n * 0.48, 0.65, 'sine', 0.09, idx * 0.18, 0.5);
    });
  }

  public playStorySceneCue(sceneIndex: number): void {
    if (sceneIndex === 0) {
      const notes = [392, 493.88, 587.33, 783.99, 739.99, 587.33, 659.25, 783.99];
      notes.forEach((n, i) => {
        this.tone(n, n, 0.48, 'triangle', 0.07, i * 0.18, 0.65, 2800);
        this.tone(n / 2, n / 2, 0.55, 'sine', 0.045, i * 0.18, 0.5);
      });
    } else if (sceneIndex === 1) {
      this.noise(0.55, 240, 68, 0.22, 0.7, 0, 'lowpass', 0.6);
      this.tone(98, 72, 0.75, 'sawtooth', 0.1, 0, 0.45, 700);
      this.tone(146.83, 98, 0.65, 'triangle', 0.1, 0.25, 0.5, 900);
    } else if (sceneIndex === 2) {
      const notes = [440, 415.3, 392, 349.23, 329.63, 261.63];
      notes.forEach((n, i) => {
        this.tone(n, n * 0.97, 0.32, 'triangle', 0.075, i * 0.13, 0.55, 1800);
        this.tone(n / 2, n / 2, 0.36, 'sine', 0.05, i * 0.13, 0.45);
      });
    } else if (sceneIndex === 3) {
      const notes = [329.63, 293.66, 261.63, 220];
      notes.forEach((n, i) => {
        this.tone(n, n * 0.99, 0.75, 'sine', 0.075, i * 0.34, 0.72);
        this.tone(n / 2, n / 2, 0.85, 'triangle', 0.04, i * 0.34, 0.6, 900);
      });
    } else {
      const chord = [261.63, 329.63, 392, 523.25, 659.25];
      chord.forEach((n, i) => {
        this.tone(n, n, 0.7, 'triangle', 0.075, i * 0.11, 0.65, 3200);
      });
      this.tone(783.99, 1046.5, 0.6, 'sine', 0.06, 0.55, 0.7);
    }
  }

  public playEndingSceneCue(sceneIndex: number): void {
    if (sceneIndex === 0) {
      const notes = [392, 493.88, 587.33, 739.99];
      notes.forEach((n, i) => {
        this.tone(n, n, 0.62, 'triangle', 0.065, i * 0.22, 0.7, 2600);
      });
    } else if (sceneIndex === 1) {
      const notes = [392, 349.23, 311.13, 261.63];
      notes.forEach((n, i) => {
        this.tone(n, n * 0.99, 0.72, 'sine', 0.075, i * 0.34, 0.75);
      });
    } else if (sceneIndex === 2) {
      const notes = [329.63, 293.66, 246.94, 220];
      notes.forEach((n, i) => {
        this.tone(n, n * 0.985, 0.85, 'sine', 0.075, i * 0.38, 0.78);
        this.tone(n / 2, n / 2, 0.92, 'triangle', 0.04, i * 0.38, 0.65, 900);
      });
    } else if (sceneIndex === 3) {
      this.tone(196, 174.61, 1.3, 'sine', 0.08, 0, 0.8);
      this.tone(146.83, 130.81, 1.4, 'triangle', 0.05, 0.28, 0.75, 850);
      this.tone(110, 98, 1.6, 'sine', 0.065, 0.65, 0.82);
    } else {
      this.tone(220, 196, 1.8, 'sine', 0.07, 0, 0.85);
      this.tone(110, 98, 2.0, 'triangle', 0.045, 0.25, 0.8, 700);
    }
  }

  public playError(): void {
    // Muted wooden double-tap — unmistakable without piercing ears
    this.tone(210, 165, 0.09, 'triangle', 0.11, 0, 0.15, 900);
    this.tone(165, 118, 0.14, 'triangle', 0.1, 0.08, 0.2, 800);
  }
}

export const retroAudio = new RetroAudioEngine();
