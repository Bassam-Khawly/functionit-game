import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { retroAudio } from '../game/audio';
import { HeroProfile } from '../game/types';

interface EndingCutsceneProps {
  heroProfile: HeroProfile;
  waveNumber: number;
  kills: number;
  score: number;
  totalSteps: number;
  muted: boolean;
  onToggleMute: () => void;
  onWatchReplay: () => void;
  onPlayAgain: () => void;
  onQuitToMenu: () => void;
}

interface CutsceneAct {
  title: string;
  speaker?: string;
  line: string;
  duration: number;
  rain: number;
  storm: number;
}

const ACTS: CutsceneAct[] = [
  {
    title: 'After the Last Gate',
    line: 'The iron gate falls silent. Bassam lowers his lantern to free Maya.',
    duration: 7200,
    rain: 0.14,
    storm: 0.08,
  },
  {
    title: 'The Other Flame',
    speaker: 'MAYA',
    line: '"You came too late, Bassam. He stood with me when the dark wouldn’t end."',
    duration: 7600,
    rain: 0.52,
    storm: 0.35,
  },
  {
    title: 'Walking Away',
    line: 'A brighter lantern takes her hand. Neither of them looks back.',
    duration: 7400,
    rain: 0.85,
    storm: 0.65,
  },
  {
    title: 'Alone in the Storm',
    speaker: 'BASSAM',
    line: '"Every wave. Every scar. It was all to get you out."',
    duration: 7200,
    rain: 1.0,
    storm: 0.9,
  },
  {
    title: 'The Lantern Goes Dark',
    line: 'His strength finally gives out. The rain keeps falling as his lantern fades into the wet stone.',
    duration: 7800,
    rain: 1.0,
    storm: 1.0,
  },
  {
    title: 'The End',
    line: 'She walked away into the storm. Bassam died there beneath the broken gate.',
    duration: 999999,
    rain: 0.72,
    storm: 0.45,
  },
];

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface Splash {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

interface Wisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
}

function clamp(v: number, a = 0, b = 1): number {
  return Math.max(a, Math.min(b, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t), 3);
}

function easeInOutQuad(t: number): number {
  const x = clamp(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

class EndingAmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private started = false;
  private disposed = false;

  public start(muted: boolean) {
    if (this.started || this.disposed || typeof window === 'undefined') return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.42;
      master.connect(ctx.destination);

      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = white * 0.55 + last * 1.4;
      }
      const rain = ctx.createBufferSource();
      rain.buffer = buf;
      rain.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 520;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      const rGain = ctx.createGain();
      rGain.gain.value = 0.04;

      rain.connect(hp);
      hp.connect(lp);
      lp.connect(rGain);
      rGain.connect(master);
      rain.start();

      this.ctx = ctx;
      this.master = master;
      this.rainGain = rGain;
      this.started = true;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(muted: boolean) {
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.08);
  }

  public setRainLevel(level: number) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(0.025 + level * 0.22, this.ctx.currentTime, 0.4);
  }

  public playActChord(actIdx: number) {
    if (!this.ctx || !this.master || this.disposed) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const chords: number[][] = [
      [293.66, 349.23, 440.0],
      [261.63, 329.63, 392.0],
      [233.08, 293.66, 349.23],
      [220.0, 261.63, 329.63],
      [196.0, 233.08, 293.66],
      [146.83, 220.0],
    ];
    const notes = chords[actIdx] ?? chords[0];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.master) return;
      const t = now + i * 0.28;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 2, t);
      osc2.detune.setValueAtTime(-5, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, t);
      lp.frequency.exponentialRampToValueAtTime(220, t + 3.4);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16 / (i * 0.25 + 1), t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.06;
      osc.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + 3.7);
      osc2.stop(t + 3.7);
    });
    if (actIdx === 4) this.playThunder(0.28);
  }

  public playThunder(vol = 0.22) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 1.8);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 2.5);
  }

  public dispose() {
    this.disposed = true;
    try {
      this.ctx?.close();
    } catch {
      // Ignore
    }
    this.ctx = null;
    this.master = null;
    this.rainGain = null;
  }
}

export const EndingCutscene: React.FC<EndingCutsceneProps> = ({
  heroProfile,
  waveNumber,
  kills,
  score,
  totalSteps,
  muted,
  onToggleMute,
  onWatchReplay,
  onPlayAgain,
  onQuitToMenu,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [actIndex, setActIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const actElapsedRef = useRef(0);
  const actIndexRef = useRef(0);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const ambientRef = useRef<EndingAmbientAudio | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const capeColor = useMemo(() => heroProfile.palette?.P || heroProfile.palette?.['4'] || '#C2410C', [heroProfile]);
  const armorColor = useMemo(() => heroProfile.palette?.B || heroProfile.palette?.['2'] || '#334155', [heroProfile]);
  const hairColor = useMemo(() => heroProfile.palette?.['5'] || '#1E1B18', [heroProfile]);

  const goToAct = (idx: number) => {
    const clamped = Math.max(0, Math.min(ACTS.length - 1, idx));
    actIndexRef.current = clamped;
    actElapsedRef.current = 0;
    setActIndex(clamped);
    ambientRef.current?.start(mutedRef.current);
    ambientRef.current?.setRainLevel(ACTS[clamped].rain);
    ambientRef.current?.playActChord(clamped);
  };

  useEffect(() => {
    const audio = new EndingAmbientAudio();
    ambientRef.current = audio;
    audio.start(mutedRef.current);
    audio.setRainLevel(ACTS[0].rain);
    audio.playActChord(0);
    return () => {
      audio.dispose();
      ambientRef.current = null;
    };
  }, []);

  useEffect(() => {
    ambientRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (actIndexRef.current < ACTS.length - 1) goToAct(actIndexRef.current + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToAct(actIndexRef.current - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'Escape') {
        onQuitToMenu();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onQuitToMenu]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 480;
    const H = 270;
    const GROUND_Y = 204;

    const splashes: Splash[] = [];
    const wisps: Wisp[] = [];
    let lastTime = performance.now();
    let lightning = 0;
    let nextLightningAt = 3.2;
    let elapsedTotal = 0;
    let rafId = 0;

    const rainDrops = Array.from({ length: 130 }, (_, i) => ({
      x: hash(i * 3.1) * (W + 80),
      y: hash(i * 7.3) * H,
      speed: 220 + hash(i * 11.7) * 140,
      len: 8 + hash(i * 5.9) * 10,
      layer: i % 3,
    }));

    const drawGlow = (x: number, y: number, r: number, color: string, alpha: number) => {
      if (alpha <= 0.005 || r <= 1) return;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawLantern = (x: number, y: number, color: string, glowR: number, flicker: number, tilted = 0) => {
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.rotate(tilted);
      drawGlow(0, 2, glowR, color, 0.34 * flicker);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-3, -4, 6, 9);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-4, -5, 8, 2);
      ctx.fillRect(-4, 4, 8, 2);
      ctx.fillStyle = flicker > 0.08 ? color : '#1E293B';
      ctx.fillRect(-2, -2, 4, 5);
      if (flicker > 0.25) {
        ctx.fillStyle = '#FFFBEB';
        ctx.fillRect(-1, -1, 2, 2);
      }
      ctx.restore();
    };

    const drawHero = (
      x: number,
      y: number,
      facing: number,
      t: number,
      pose: 'stand' | 'walk' | 'reach' | 'kneel' | 'slump' | 'collapse',
      poseAmt: number,
      wind: number
    ) => {
      const breathe = Math.sin(t * 2.2) * (pose === 'collapse' ? 0.25 : 1.1);
      const walkCycle = pose === 'walk' ? Math.sin(t * 8.2) : 0;
      const droop = pose === 'slump' ? 4 * poseAmt : pose === 'kneel' ? 11 * poseAmt : 0;

      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const shadowW = pose === 'collapse' ? 38 : 22;
      ctx.fillRect(-shadowW / 2, -2, shadowW, 5);

      if (pose === 'collapse') {
        const p = easeOutCubic(poseAmt);
        const angle = -facing * p * 1.48;
        ctx.translate(0, -4 - (1 - p) * 10);
        ctx.rotate(angle);
        ctx.fillStyle = '#7C2D12';
        ctx.fillRect(-9, -18, 18, 18);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(-5, -14, 4, 14);
        ctx.fillRect(1, -14, 4, 14);
        ctx.fillStyle = armorColor;
        ctx.fillRect(-6, -28, 12, 15);
        ctx.fillStyle = capeColor;
        ctx.fillRect(-7, -28, 14, 6);
        ctx.fillStyle = '#E8B896';
        ctx.fillRect(-5, -38, 10, 10);
        ctx.fillStyle = hairColor;
        ctx.fillRect(-6, -40, 12, 5);
        ctx.restore();
        return;
      }

      const capeWave = Math.sin(t * (3.5 + wind * 5)) * (2 + wind * 4);
      ctx.fillStyle = capeColor;
      ctx.beginPath();
      ctx.moveTo(-facing * 5, -30 + droop + breathe);
      ctx.lineTo(-facing * (14 + wind * 10 + capeWave), -8 + droop * 0.4);
      ctx.lineTo(-facing * (6 + wind * 4), -4 + droop * 0.2);
      ctx.lineTo(facing * 2, -22 + droop);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1E293B';
      if (pose === 'kneel') {
        ctx.fillRect(-5, -8, 12, 8);
        ctx.fillRect(-8, -12, 5, 12);
      } else {
        const l1 = walkCycle * 4;
        const l2 = -walkCycle * 4;
        ctx.fillRect(-5 + l1, -13, 4, 13);
        ctx.fillRect(1 + l2, -13, 4, 13);
      }

      ctx.fillStyle = armorColor;
      ctx.fillRect(-6, -29 + droop + breathe * 0.6, 12, 17 - droop * 0.2);
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(-2, -16 + droop * 0.7, 4, 2);
      ctx.fillStyle = capeColor;
      ctx.fillRect(-7, -30 + droop + breathe * 0.6, 14, 6);

      ctx.fillStyle = armorColor;
      if (pose === 'reach') {
        const rx = facing * (6 + easeOutCubic(poseAmt) * 9);
        ctx.fillRect(Math.min(0, rx), -26 + droop, Math.abs(rx), 4);
        ctx.fillStyle = '#E8B896';
        ctx.fillRect(rx - 1, -26 + droop, 4, 4);
      } else {
        ctx.fillRect(facing * 5, -26 + droop + walkCycle * 2, 4, 11);
      }

      const headDrop = pose === 'kneel' ? 5 * poseAmt : pose === 'slump' ? 3 * poseAmt : 0;
      const headY = -41 + droop + headDrop + breathe;
      ctx.fillStyle = '#E8B896';
      ctx.fillRect(-5, headY, 10, 10);
      ctx.fillStyle = hairColor;
      ctx.fillRect(-6, headY - 2, 12, 5);
      ctx.fillStyle = '#0F172A';
      if (pose !== 'kneel' && headDrop < 4) ctx.fillRect(facing > 0 ? 1 : -3, headY + 4, 2, 2);
      else ctx.fillRect(facing > 0 ? 1 : -3, headY + 6, 3, 1);
      ctx.restore();
    };

    const drawMaya = (x: number, y: number, facing: number, t: number, walking: boolean, wind: number) => {
      const bob = walking ? Math.abs(Math.sin(t * 7.8)) * 1.5 : Math.sin(t * 2.1) * 0.8;
      const step = walking ? Math.sin(t * 7.8) * 3 : 0;
      const hairWave = Math.sin(t * 4.5) * (2 + wind * 5);

      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-10, -2, 20, 4);
      ctx.fillStyle = '#291914';
      ctx.beginPath();
      ctx.moveTo(-facing * 3, -38 - bob);
      ctx.lineTo(-facing * (12 + wind * 6 + hairWave), -18 - bob);
      ctx.lineTo(-facing * 6, -18 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-4 + step, -4, 4, 4);
      ctx.fillRect(1 - step, -4, 4, 4);
      const sway = Math.sin(t * 5) * wind * 3;
      ctx.fillStyle = '#0F766E';
      ctx.beginPath();
      ctx.moveTo(-5, -27 - bob);
      ctx.lineTo(5, -27 - bob);
      ctx.lineTo(9 + sway, -3);
      ctx.lineTo(-9 + sway, -3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-5, -21 - bob, 10, 3);
      ctx.fillStyle = '#115E59';
      ctx.fillRect(-6, -28 - bob, 12, 6);
      ctx.fillStyle = '#F3C9A8';
      ctx.fillRect(-4, -39 - bob, 8, 9);
      ctx.fillStyle = '#291914';
      ctx.fillRect(-5, -41 - bob, 10, 4);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(facing > 0 ? 1 : -3, -35 - bob, 2, 2);
      ctx.restore();
    };

    const drawStranger = (x: number, y: number, facing: number, t: number, walking: boolean, wind: number) => {
      const walk = walking ? Math.sin(t * 7.8) : 0;
      const sway = Math.sin(t * 4.2 + 1) * (2 + wind * 5);

      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-12, -2, 24, 5);
      ctx.fillStyle = '#4C1D95';
      ctx.beginPath();
      ctx.moveTo(-facing * 5, -34);
      ctx.lineTo(-facing * (13 + wind * 7 + sway), -5);
      ctx.lineTo(-facing * 5, -3);
      ctx.lineTo(facing * 3, -24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-5 + walk * 4, -14, 4, 14);
      ctx.fillRect(1 - walk * 4, -14, 4, 14);
      ctx.fillStyle = '#312E81';
      ctx.fillRect(-7, -33, 14, 20);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(-7, -33, 14, 2);
      ctx.fillRect(-1, -33, 2, 18);
      const lx = facing * 13;
      const ly = -28 + Math.sin(t * 2.5) * 1.2;
      ctx.fillStyle = '#312E81';
      ctx.fillRect(facing > 0 ? 5 : -13, -29, 9, 4);
      drawLantern(lx, ly + 5, '#FDE68A', 78, 0.92 + Math.sin(t * 9) * 0.08, Math.sin(t * 3) * 0.08);
      ctx.fillStyle = '#F1C6A5';
      ctx.fillRect(-5, -44, 10, 10);
      ctx.fillStyle = '#451A03';
      ctx.fillRect(-6, -46, 12, 5);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(facing > 0 ? 1 : -3, -40, 2, 2);
      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!pausedRef.current) {
        elapsedTotal += dt;
        actElapsedRef.current += dt * 1000;
      }

      const idx = actIndexRef.current;
      const act = ACTS[idx];
      const actT = clamp(actElapsedRef.current / act.duration);

      if (!pausedRef.current && idx < ACTS.length - 1 && actElapsedRef.current >= act.duration) {
        goToAct(idx + 1);
      }

      if (act.storm > 0.3 && elapsedTotal >= nextLightningAt) {
        lightning = 0.72 + Math.random() * 0.25;
        nextLightningAt = elapsedTotal + 3.4 + Math.random() * 4.5;
        ambientRef.current?.playThunder(0.16 * act.storm);
      }
      lightning = Math.max(0, lightning - dt * 2.8);

      const camZoom =
        idx === 0
          ? lerp(1.0, 1.05, actT)
          : idx === 1
          ? lerp(1.05, 1.08, actT)
          : idx === 2
          ? lerp(1.08, 1.0, actT)
          : idx === 3
          ? lerp(1.02, 1.12, easeInOutQuad(actT))
          : idx === 4
          ? lerp(1.12, 1.18, easeInOutQuad(actT))
          : 1.06;
      const camPanX =
        idx === 0
          ? lerp(-10, 0, actT)
          : idx === 2
          ? lerp(0, 18, actT)
          : idx === 3
          ? lerp(12, -16, easeInOutQuad(actT))
          : idx >= 4
          ? -18
          : 0;

      ctx.imageSmoothingEnabled = false;
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-W / 2 - camPanX, -H / 2);

      const stormMix = act.storm;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      skyGrad.addColorStop(0, stormMix > 0.5 ? '#04060D' : '#090F1E');
      skyGrad.addColorStop(0.55, stormMix > 0.5 ? '#0B1325' : '#14203B');
      skyGrad.addColorStop(1, stormMix > 0.5 ? '#101B33' : '#1E2A44');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-60, -40, W + 120, GROUND_Y + 40);

      const moonAlpha = clamp(0.95 - stormMix * 0.8);
      if (moonAlpha > 0.05) {
        drawGlow(96, 54, 58, '#DBEAFE', moonAlpha * 0.25);
        ctx.save();
        ctx.globalAlpha = moonAlpha;
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(96, 54, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (lightning > 0.25) {
        ctx.save();
        ctx.globalAlpha = lightning * 0.7;
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(350, 0);
        ctx.lineTo(334, 46);
        ctx.lineTo(348, 66);
        ctx.lineTo(324, 128);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = '#0B1220';
      ctx.beginPath();
      ctx.moveTo(-60, GROUND_Y);
      ctx.lineTo(40, 148);
      ctx.lineTo(130, 162);
      ctx.lineTo(240, 134);
      ctx.lineTo(340, 152);
      ctx.lineTo(440, 130);
      ctx.lineTo(540, 160);
      ctx.lineTo(540, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      const drawPillar = (px: number, h: number) => {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(px, GROUND_Y - h, 18, h);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(px + 12, GROUND_Y - h, 6, h);
        ctx.fillStyle = '#334155';
        ctx.fillRect(px - 2, GROUND_Y - h - 4, 22, 5);
      };
      drawPillar(112, 74);
      drawPillar(196, 62);

      ctx.fillStyle = '#141B29';
      ctx.fillRect(-60, GROUND_Y, W + 120, H - GROUND_Y + 40);
      ctx.fillStyle = '#253147';
      ctx.fillRect(-60, GROUND_Y, W + 120, 3);

      let bassamX = 160;
      let bassamPose: 'stand' | 'walk' | 'reach' | 'kneel' | 'slump' | 'collapse' = 'stand';
      let bassamPoseAmt = 0;
      let mayaX = 224;
      let mayaFacing = -1;
      let mayaWalking = false;
      let strangerX = 390;
      let strangerFacing = -1;
      let strangerWalking = false;
      let strangerVisible = false;
      let lanternX = 178;
      const lanternY = GROUND_Y - 2;
      let lanternGlow = 62;
      let lanternFlicker = 0.78 + Math.sin(elapsedTotal * 7.5) * 0.14;
      let lanternTilt = 0;

      if (idx === 0) {
        bassamX = lerp(118, 178, easeOutCubic(actT));
        bassamPose = actT < 0.78 ? 'walk' : 'stand';
        mayaX = 228;
        lanternX = bassamX + 14;
      } else if (idx === 1) {
        bassamX = 178;
        mayaX = lerp(228, 258, easeInOutQuad(clamp((actT - 0.35) / 0.65)));
        mayaFacing = actT > 0.25 ? 1 : -1;
        mayaWalking = actT > 0.35 && actT < 0.98;
        strangerVisible = true;
        strangerX = lerp(420, 318, easeOutCubic(clamp(actT / 0.75)));
        strangerWalking = actT < 0.75;
        lanternX = bassamX + 14;
        lanternFlicker = 0.6 + Math.sin(elapsedTotal * 12) * 0.18;
      } else if (idx === 2) {
        bassamX = lerp(178, 198, easeOutCubic(clamp(actT * 0.7)));
        bassamPose = 'reach';
        bassamPoseAmt = clamp(actT * 1.4);
        mayaX = lerp(258, 468, easeInOutQuad(actT));
        mayaFacing = 1;
        mayaWalking = true;
        strangerVisible = true;
        strangerX = lerp(318, 502, easeInOutQuad(actT));
        strangerFacing = 1;
        strangerWalking = true;
        lanternX = bassamX + 10;
        lanternFlicker = 0.48 + Math.sin(elapsedTotal * 18) * 0.22;
        lanternGlow = 46;
      } else if (idx === 3) {
        bassamX = 192;
        bassamPose = actT < 0.35 ? 'slump' : 'kneel';
        bassamPoseAmt = actT < 0.35 ? actT / 0.35 : clamp((actT - 0.35) / 0.55);
        mayaX = 520;
        lanternX = 204;
        lanternFlicker = 0.32 + (Math.random() - 0.5) * 0.2;
        lanternGlow = 34;
        lanternTilt = 0.25;
      } else if (idx === 4) {
        bassamX = 192;
        bassamPose = 'collapse';
        bassamPoseAmt = clamp(actT / 0.55);
        mayaX = 540;
        lanternX = 212;
        lanternTilt = 1.35;
        const die = clamp(1 - actT * 1.15);
        lanternFlicker = die * (0.25 + (Math.sin(elapsedTotal * 26) > 0.35 ? 0.35 : 0));
        lanternGlow = 32 * die;
        if (!pausedRef.current && actT > 0.45 && Math.random() < 0.32) {
          wisps.push({
            x: lanternX + (Math.random() - 0.5) * 4,
            y: lanternY - 3,
            vx: 14 + Math.random() * 14,
            vy: -18 - Math.random() * 16,
            size: 2 + Math.random() * 2,
            life: 1,
          });
        }
      } else {
        bassamX = 192;
        bassamPose = 'collapse';
        bassamPoseAmt = 1;
        mayaX = 540;
        lanternX = 212;
        lanternTilt = 1.35;
        lanternFlicker = 0;
        lanternGlow = 0;
      }

      if (lanternFlicker > 0.05) {
        drawGlow(lanternX, GROUND_Y + 12, lanternGlow * 0.72, '#F59E0B', 0.22 * lanternFlicker);
      }
      if (strangerVisible && strangerX < 490) {
        drawGlow(strangerX + strangerFacing * 12, GROUND_Y + 16, 70, '#FDE68A', 0.28);
      }

      if (mayaX < 495) drawMaya(mayaX, GROUND_Y, mayaFacing, elapsedTotal, mayaWalking, act.storm);
      if (strangerVisible && strangerX < 515) drawStranger(strangerX, GROUND_Y, strangerFacing, elapsedTotal, strangerWalking, act.storm);
      drawHero(bassamX, GROUND_Y, 1, elapsedTotal, bassamPose, bassamPoseAmt, act.storm);
      drawLantern(lanternX, lanternY, '#F59E0B', lanternGlow, lanternFlicker, lanternTilt);

      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        if (!pausedRef.current) {
          w.x += w.vx * dt;
          w.y += w.vy * dt;
          w.size += dt * 4;
          w.life -= dt * 0.65;
        }
        if (w.life <= 0) {
          wisps.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(148,163,184,${w.life * 0.25})`;
        ctx.fillRect(Math.round(w.x), Math.round(w.y), Math.round(w.size), Math.round(w.size));
      }

      const activeDrops = Math.floor(rainDrops.length * act.rain);
      for (let i = 0; i < activeDrops; i++) {
        const d = rainDrops[i];
        if (!pausedRef.current) {
          d.x -= (d.speed * 0.28 + act.storm * 55) * dt;
          d.y += d.speed * dt;
        }
        if (d.y > GROUND_Y + 28) {
          if (Math.random() < 0.3 && splashes.length < 44) {
            splashes.push({ x: d.x, y: GROUND_Y + 4 + Math.random() * 22, age: 0, maxAge: 0.3 });
          }
          d.y = -20;
          d.x = Math.random() * (W + 120);
        }
        ctx.strokeStyle = `rgba(186,230,253,${0.2 + d.layer * 0.14})`;
        ctx.lineWidth = d.layer === 2 ? 1.15 : 0.85;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.len * 0.28, d.y - d.len);
        ctx.stroke();
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const sp = splashes[i];
        if (!pausedRef.current) sp.age += dt;
        if (sp.age >= sp.maxAge) {
          splashes.splice(i, 1);
          continue;
        }
        const p = sp.age / sp.maxAge;
        ctx.strokeStyle = `rgba(186,230,253,${(1 - p) * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, 2 + p * 7, 0.8 + p * 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      if (lightning > 0.05) {
        ctx.fillStyle = `rgba(224,242,254,${lightning * 0.4})`;
        ctx.fillRect(0, 0, W, H);
      }

      const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.24, W / 2, H / 2, W * 0.66);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,4,10,0.72)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      if (idx < ACTS.length - 1) {
        const fadeIn = actElapsedRef.current < 550 ? 1 - actElapsedRef.current / 550 : 0;
        const fadeOut = actElapsedRef.current > act.duration - 600 ? (actElapsedRef.current - (act.duration - 600)) / 600 : 0;
        const fade = Math.max(fadeIn, fadeOut);
        if (fade > 0.01) {
          ctx.fillStyle = `rgba(3,5,10,${clamp(fade)})`;
          ctx.fillRect(0, 0, W, H);
        }
      } else if (actElapsedRef.current < 800) {
        ctx.fillStyle = `rgba(3,5,10,${1 - actElapsedRef.current / 800})`;
        ctx.fillRect(0, 0, W, H);
      }

      ctx.fillStyle = '#03050A';
      ctx.fillRect(0, 0, W, 12);
      ctx.fillRect(0, H - 12, W, 12);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [armorColor, capeColor, hairColor]);

  const currentAct = ACTS[actIndex];
  const isFinal = actIndex === ACTS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#03050A] p-4 select-none">
      {/* Top chrome */}
      <div className="mb-2.5 flex w-full max-w-4xl items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2 font-mono uppercase tracking-[0.22em]">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          <span>{currentAct.title}</span>
          <span className="text-slate-600">
            {actIndex + 1}/{ACTS.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="rounded border border-slate-800 bg-slate-950/80 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          {!isFinal && (
            <button
              type="button"
              onClick={() => {
                retroAudio.playClick();
                goToAct(ACTS.length - 1);
              }}
              className="rounded border border-slate-800 bg-slate-950/80 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer"
            >
              Skip
            </button>
          )}
        </div>
      </div>

      {/* Crisp 16-bit Pixel Canvas */}
      <div className="relative w-full max-w-4xl overflow-hidden rounded-t-lg border border-b-0 border-slate-800/90 bg-black shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        <canvas
          ref={canvasRef}
          width={480}
          height={270}
          className="block aspect-video w-full"
          style={{ imageRendering: 'pixelated' }}
        />

        {isFinal && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/58 px-6 text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.38em] text-rose-400">
              Fin
            </p>
            <h2
              className="mt-2 text-3xl sm:text-5xl font-bold tracking-wider text-white"
              style={{ fontFamily: "'Cinzel', Georgia, serif" }}
            >
              The End
            </h2>
            <p className="mt-2 max-w-md text-xs sm:text-sm text-slate-300">
              {currentAct.line}
            </p>

            <div className="mt-5 grid grid-cols-3 divide-x divide-slate-800 rounded-md border border-slate-800 bg-[#0A0F1A]/90 px-4 py-2.5 font-mono tabular-nums text-xs">
              <div className="px-4">
                <div className="text-[10px] text-slate-500 font-sans uppercase">Wave</div>
                <div className="text-sm font-bold text-white">{waveNumber}</div>
              </div>
              <div className="px-4">
                <div className="text-[10px] text-slate-500 font-sans uppercase">Kills</div>
                <div className="text-sm font-bold text-emerald-300">{kills}</div>
              </div>
              <div className="px-4">
                <div className="text-[10px] text-slate-500 font-sans uppercase">Score</div>
                <div className="text-sm font-bold text-amber-300">{score}</div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  retroAudio.playClick();
                  goToAct(0);
                }}
                className="flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Rewatch</span>
              </button>
              {totalSteps > 0 && (
                <button
                  type="button"
                  onClick={onWatchReplay}
                  className="flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-amber-400/70 hover:text-white cursor-pointer"
                >
                  <Film className="h-3.5 w-3.5 text-amber-400" />
                  <span>Replay Run</span>
                </button>
              )}
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex items-center gap-1.5 rounded bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onQuitToMenu}
                className="flex items-center gap-1.5 rounded border border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-rose-700 hover:text-white cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Menu</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* High-Contrast Dedicated Subtitle Reading Plate BELOW the Canvas */}
      <div className="w-full max-w-4xl rounded-b-lg border border-slate-800/90 bg-[#080C14] px-6 py-4 text-center min-h-[96px] flex flex-col items-center justify-center">
        {currentAct.speaker && (
          <div className="mb-1 font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-amber-300">
            {currentAct.speaker}
          </div>
        )}
        <p className="max-w-3xl text-base sm:text-lg font-medium leading-relaxed text-slate-100">
          {currentAct.line}
        </p>
      </div>

      {/* Controls */}
      <div className="mt-3 flex w-full max-w-4xl items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {ACTS.map((a, i) => (
            <button
              key={a.title}
              type="button"
              onClick={() => goToAct(i)}
              aria-label={`Jump to ${a.title}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i === actIndex
                  ? 'w-7 bg-rose-400'
                  : i < actIndex
                  ? 'w-3 bg-slate-500'
                  : 'w-2 bg-slate-800 hover:bg-slate-600'
              }`}
            />
          ))}
        </div>

        {!isFinal && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={actIndex === 0}
              onClick={() => goToAct(actIndex - 1)}
              className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 cursor-pointer"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{paused ? 'Resume' : 'Pause'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                retroAudio.playClick();
                goToAct(actIndex + 1);
              }}
              className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
