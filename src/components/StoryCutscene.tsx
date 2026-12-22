import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { retroAudio } from '../game/audio';
import { HeroProfile } from '../game/types';

interface StoryCutsceneProps {
  heroProfile: HeroProfile;
  muted: boolean;
  onToggleMute: () => void;
  onFinish: () => void;
}

interface IntroAct {
  title: string;
  speaker?: string;
  line: string;
  duration: number;
  rain: number;
  storm: number;
}

const INTRO_ACTS: IntroAct[] = [
  {
    title: 'Before the Storm',
    line: 'Every night, Maya hung two lanterns by the gate — one for her light, and one so Bassam would always find his way home.',
    duration: 7200,
    rain: 0,
    storm: 0,
  },
  {
    title: 'The Black Crown',
    line: 'When the violet rift tore open the sky, the valley fell silent. Armored shadows stepped out of the thunder.',
    duration: 7400,
    rain: 0.45,
    storm: 0.55,
  },
  {
    title: 'Taken',
    speaker: 'MAYA',
    line: '"Bassam! Run — don’t let them take you too!" Chains of cold light dragged her toward the spire as he reached out too late.',
    duration: 7800,
    rain: 0.8,
    storm: 0.8,
  },
  {
    title: 'Empty Gate',
    line: 'Rain washed the garden clean. Her lantern lay dark beside his fallen blade, and every step forward felt heavier than iron.',
    duration: 7200,
    rain: 1.0,
    storm: 0.9,
  },
  {
    title: 'Stand Up',
    line: 'Dawn broke red over the fortress. Bassam lifted his blade and walked toward the gate to bring her back.',
    duration: 7000,
    rain: 0.18,
    storm: 0.12,
  },
];

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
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

interface Splash {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

class IntroAmbientAudio {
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
      master.gain.value = muted ? 0 : 0.4;
      master.connect(ctx.destination);

      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        data[i] = w * 0.5 + last * 1.3;
      }
      const rain = ctx.createBufferSource();
      rain.buffer = buf;
      rain.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 500;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2500;
      const rGain = ctx.createGain();
      rGain.gain.value = 0.0;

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
      // Ignore audio errors
    }
  }

  public setMuted(muted: boolean) {
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.4, this.ctx.currentTime, 0.08);
  }

  public setRainLevel(level: number) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(level * 0.22, this.ctx.currentTime, 0.45);
  }

  public playActChord(actIdx: number) {
    if (!this.ctx || !this.master || this.disposed) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const chords: number[][] = [
      [293.66, 369.99, 440.0, 587.33], // warm Dmaj
      [146.83, 220.0, 233.08], // tense Dm/Bb rumble
      [220.0, 261.63, 329.63], // Am sorrow
      [196.0, 233.08, 293.66], // Gm rain
      [293.66, 329.63, 440.0, 587.33], // resolute Dsus2
    ];
    const notes = chords[actIdx] ?? chords[0];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.master) return;
      const t = now + i * 0.22;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1250, t);
      lp.frequency.exponentialRampToValueAtTime(260, t + 3.0);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.15 / (i * 0.2 + 1), t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 3.3);
    });
    if (actIdx === 1) this.playThunder(0.28);
  }

  public playThunder(vol = 0.22) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 1.7);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 2.3);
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

export const StoryCutscene: React.FC<StoryCutsceneProps> = ({
  heroProfile,
  muted,
  onToggleMute,
  onFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [actIndex, setActIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const actIndexRef = useRef(0);
  const pausedRef = useRef(false);
  const actElapsedRef = useRef(0);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  pausedRef.current = paused;

  const ambientRef = useRef<IntroAmbientAudio | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const capeColor = useMemo(() => heroProfile.palette?.P || heroProfile.palette?.['4'] || '#C2410C', [heroProfile]);
  const armorColor = useMemo(() => heroProfile.palette?.B || heroProfile.palette?.['2'] || '#334155', [heroProfile]);
  const hairColor = useMemo(() => heroProfile.palette?.['5'] || '#1E1B18', [heroProfile]);

  const goToAct = (idx: number) => {
    const clamped = Math.max(0, Math.min(INTRO_ACTS.length - 1, idx));
    actIndexRef.current = clamped;
    actElapsedRef.current = 0;
    setActIndex(clamped);
    ambientRef.current?.start(mutedRef.current);
    ambientRef.current?.setRainLevel(INTRO_ACTS[clamped].rain);
    ambientRef.current?.playActChord(clamped);
  };

  useEffect(() => {
    const audio = new IntroAmbientAudio();
    ambientRef.current = audio;
    audio.start(mutedRef.current);
    audio.setRainLevel(INTRO_ACTS[0].rain);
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
        if (actIndexRef.current < INTRO_ACTS.length - 1) goToAct(actIndexRef.current + 1);
        else if (!finishedRef.current) {
          finishedRef.current = true;
          onFinishRef.current();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToAct(actIndexRef.current - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'Escape') {
        if (!finishedRef.current) {
          finishedRef.current = true;
          onFinishRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 480;
    const H = 270;
    const GROUND_Y = 204;

    const splashes: Splash[] = [];
    const rainDrops = Array.from({ length: 120 }, (_, i) => ({
      x: hash(i * 3.1) * (W + 80),
      y: hash(i * 7.3) * H,
      speed: 220 + hash(i * 11.7) * 140,
      len: 8 + hash(i * 5.9) * 10,
      layer: i % 3,
    }));

    let lastTime = performance.now();
    let elapsedTotal = 0;
    let lightning = 0;
    let nextLightning = 2.8;
    let rafId = 0;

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
      drawGlow(0, 2, glowR, color, 0.36 * flicker);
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
      pose: 'stand' | 'walk' | 'guard' | 'reach' | 'kneel' | 'raise',
      poseAmt: number,
      wind: number
    ) => {
      const breathe = Math.sin(t * 2.4) * 1.0;
      const walkCycle = pose === 'walk' ? Math.sin(t * 8.2) : 0;
      const droop = pose === 'kneel' ? 11 * poseAmt : 0;

      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(-11, -2, 22, 5);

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

      // Arm & weapon
      if (pose === 'raise') {
        ctx.fillStyle = armorColor;
        ctx.fillRect(facing * 5, -36 + breathe, 4, 12);
        drawGlow(facing * 9, -48 + breathe, 44, '#FDE047', 0.48);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(facing * 6, -64 + breathe, 3, 28);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(facing * 7, -62 + breathe, 1, 24);
        ctx.fillStyle = '#B45309';
        ctx.fillRect(facing * 3, -36 + breathe, 9, 3);
      } else if (pose === 'guard') {
        ctx.fillStyle = armorColor;
        ctx.fillRect(facing * 5, -26, 7, 4);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(facing * 12, -38, 3, 22);
      } else if (pose === 'reach') {
        const rx = facing * (6 + easeOutCubic(poseAmt) * 10);
        ctx.fillStyle = armorColor;
        ctx.fillRect(Math.min(0, rx), -26 + droop, Math.abs(rx), 4);
        ctx.fillStyle = '#E8B896';
        ctx.fillRect(rx - 1, -26 + droop, 4, 4);
      } else {
        ctx.fillStyle = armorColor;
        ctx.fillRect(facing * 5, -26 + droop + walkCycle * 2, 4, 11);
      }

      const headY = -41 + droop + (pose === 'kneel' ? 4 * poseAmt : 0) + breathe;
      ctx.fillStyle = '#E8B896';
      ctx.fillRect(-5, headY, 10, 10);
      ctx.fillStyle = hairColor;
      ctx.fillRect(-6, headY - 2, 12, 5);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(facing > 0 ? 1 : -3, headY + (pose === 'kneel' ? 6 : 4), 2, pose === 'kneel' ? 1 : 2);
      ctx.restore();
    };

    const drawMaya = (x: number, y: number, facing: number, t: number, walking: boolean, wind: number) => {
      const bob = walking ? Math.abs(Math.sin(t * 7.8)) * 1.5 : Math.sin(t * 2.1) * 0.8;
      const step = walking ? Math.sin(t * 7.8) * 3 : 0;
      const hairWave = Math.sin(t * 4.5) * (2 + wind * 5);

      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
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

    const drawSovereign = (x: number, y: number, t: number, wind: number) => {
      const hover = Math.sin(t * 2.8) * 3;
      const sway = Math.sin(t * 5.2) * (3 + wind * 5);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y + hover));
      drawGlow(0, -24, 52, '#A855F7', 0.34);
      ctx.fillStyle = '#2E1065';
      ctx.beginPath();
      ctx.moveTo(-12, -38);
      ctx.lineTo(12, -38);
      ctx.lineTo(18 + sway, 0);
      ctx.lineTo(-18 + sway, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-10, -40, 20, 26);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-14, -40, 6, 10);
      ctx.fillRect(8, -40, 6, 10);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-7, -54, 14, 14);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-4, -48, 3, 2);
      ctx.fillRect(1, -48, 3, 2);
      // Jagged crown
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(-7, -58, 14, 4);
      ctx.fillRect(-7, -62, 3, 4);
      ctx.fillRect(-1, -65, 3, 7);
      ctx.fillRect(4, -62, 3, 4);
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
      const act = INTRO_ACTS[idx];
      const actT = clamp(actElapsedRef.current / act.duration);

      if (!pausedRef.current && actElapsedRef.current >= act.duration) {
        if (idx < INTRO_ACTS.length - 1) {
          goToAct(idx + 1);
        } else if (!finishedRef.current) {
          finishedRef.current = true;
          onFinishRef.current();
          return;
        }
      }

      if (act.storm > 0.35 && elapsedTotal >= nextLightning) {
        lightning = 0.72 + Math.random() * 0.25;
        nextLightning = elapsedTotal + 3.0 + Math.random() * 4.0;
        ambientRef.current?.playThunder(0.16 * act.storm);
      }
      lightning = Math.max(0, lightning - dt * 2.8);

      const camZoom =
        idx === 0
          ? lerp(1.0, 1.05, actT)
          : idx === 1
          ? lerp(1.02, 1.08, actT)
          : idx === 2
          ? lerp(1.08, 1.02, actT)
          : idx === 3
          ? lerp(1.04, 1.12, easeInOutQuad(actT))
          : lerp(1.08, 1.02, actT);
      const camPanX =
        idx === 0
          ? lerp(-8, 6, actT)
          : idx === 2
          ? lerp(0, 16, actT)
          : idx === 4
          ? lerp(-10, 6, actT)
          : 0;

      ctx.imageSmoothingEnabled = false;
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-W / 2 - camPanX, -H / 2);

      // Sky gradient per act
      const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      if (idx === 0) {
        skyGrad.addColorStop(0, '#2A1846');
        skyGrad.addColorStop(0.55, '#8A3E5D');
        skyGrad.addColorStop(1, '#F2AE63');
      } else if (idx === 1 || idx === 2) {
        skyGrad.addColorStop(0, '#070411');
        skyGrad.addColorStop(0.55, '#1D0C38');
        skyGrad.addColorStop(1, '#31144F');
      } else if (idx === 3) {
        skyGrad.addColorStop(0, '#04060D');
        skyGrad.addColorStop(0.55, '#0B1325');
        skyGrad.addColorStop(1, '#12203A');
      } else {
        skyGrad.addColorStop(0, '#0D1429');
        skyGrad.addColorStop(0.55, '#4F2C4C');
        skyGrad.addColorStop(1, '#E08B52');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-60, -40, W + 120, GROUND_Y + 40);

      // Sun / Rift / Moon
      if (idx === 0) {
        drawGlow(240, 118, 92, '#FEF08A', 0.42);
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(240, 118, 22, 0, Math.PI * 2);
        ctx.fill();
      } else if (idx === 1 || idx === 2) {
        const rx = idx === 1 ? 356 : 362;
        const ry = idx === 1 ? 132 : 84;
        const rr = 38 + Math.sin(elapsedTotal * 5) * 6;
        drawGlow(rx, ry, rr * 1.9, '#C084FC', 0.48);
        ctx.fillStyle = '#581C87';
        ctx.beginPath();
        ctx.ellipse(rx, ry, rr * 0.65, rr, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FAF5FF';
        ctx.beginPath();
        ctx.ellipse(rx, ry, rr * 0.28, rr * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (idx === 4) {
        drawGlow(360, 134, 96, '#FDBA74', 0.4);
      }

      // Distant hills & iron gate
      ctx.fillStyle = idx === 0 ? '#2A333D' : '#0B111E';
      ctx.beginPath();
      ctx.moveTo(-60, GROUND_Y);
      ctx.lineTo(50, 152);
      ctx.lineTo(145, 166);
      ctx.lineTo(240, 138);
      ctx.lineTo(350, 156);
      ctx.lineTo(440, 134);
      ctx.lineTo(540, 160);
      ctx.lineTo(540, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Gate pillars
      const drawPillar = (px: number, h: number) => {
        ctx.fillStyle = idx === 0 ? '#4B3A2F' : '#1E293B';
        ctx.fillRect(px, GROUND_Y - h, 18, h);
        ctx.fillStyle = idx === 0 ? '#2E231D' : '#0F172A';
        ctx.fillRect(px + 12, GROUND_Y - h, 6, h);
        ctx.fillStyle = idx === 0 ? '#6E5646' : '#334155';
        ctx.fillRect(px - 2, GROUND_Y - h - 4, 22, 5);
      };
      drawPillar(112, 72);
      drawPillar(196, 60);

      // Ground
      ctx.fillStyle = idx === 0 ? '#254430' : '#141B29';
      ctx.fillRect(-60, GROUND_Y, W + 120, H - GROUND_Y + 40);
      ctx.fillStyle = idx === 0 ? '#5C4B3B' : '#253147';
      ctx.fillRect(-60, GROUND_Y, W + 120, 3);

      // Act choreography
      if (idx === 0) {
        drawLantern(122, GROUND_Y - 76, '#FBBF24', 52, 0.92 + Math.sin(elapsedTotal * 5) * 0.08);
        drawLantern(206, GROUND_Y - 64, '#FBBF24', 52, 0.9 + Math.sin(elapsedTotal * 6 + 1) * 0.08);
        const meet = easeOutCubic(clamp(actT * 1.35));
        drawHero(lerp(138, 210, meet), GROUND_Y, 1, elapsedTotal, meet < 0.98 ? 'walk' : 'stand', 0, 0.08);
        drawMaya(lerp(334, 266, meet), GROUND_Y, -1, elapsedTotal, meet < 0.98, 0.08);
        // Drifting golden blossoms
        for (let i = 0; i < 24; i++) {
          const bx = (hash(i * 5.2) * W + elapsedTotal * 22) % W;
          const by = (hash(i * 9.7) * H + elapsedTotal * 16 + Math.sin(elapsedTotal * 2 + i) * 6) % H;
          ctx.fillStyle = i % 2 === 0 ? '#FBCFE8' : '#FEF08A';
          ctx.fillRect(bx, by, 2, 2);
        }
      } else if (idx === 1) {
        drawMaya(112, GROUND_Y, 1, elapsedTotal, false, 0.65);
        drawHero(158, GROUND_Y, 1, elapsedTotal, 'guard', 1, 0.7);
        const sx = lerp(420, 342, easeOutCubic(clamp(actT * 1.3)));
        drawSovereign(sx, GROUND_Y - 6, elapsedTotal, 0.8);
      } else if (idx === 2) {
        const lift = easeInOutQuad(actT);
        const mx = lerp(218, 356, lift);
        const my = lerp(GROUND_Y - 6, 98, lift);
        // Violet chains
        ctx.strokeStyle = '#E879F9';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(362, 84);
        ctx.lineTo(mx, my - 22);
        ctx.stroke();
        ctx.setLineDash([]);
        drawMaya(mx, my, -1, elapsedTotal, false, 0.9);
        drawSovereign(386, lerp(GROUND_Y - 12, 118, lift), elapsedTotal, 0.95);
        drawHero(lerp(128, 178, lift), GROUND_Y, 1, elapsedTotal, 'reach', lift, 0.85);
      } else if (idx === 3) {
        drawHero(188, GROUND_Y, 1, elapsedTotal, 'kneel', easeOutCubic(clamp(actT * 1.8)), 0.95);
        drawLantern(214, GROUND_Y - 2, '#F59E0B', 26, 0.25 + (Math.sin(elapsedTotal * 14) > 0.4 ? 0.15 : 0), 1.35);
        // Fallen blade
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(228, GROUND_Y - 2, 24, 3);
        ctx.fillStyle = '#B45309';
        ctx.fillRect(224, GROUND_Y - 3, 4, 5);
      } else {
        // Dawn breaking — Bassam stands and raises gleaming blade
        drawHero(192, GROUND_Y, 1, elapsedTotal, 'raise', easeOutCubic(actT), 0.25);
        for (let i = 0; i < 28; i++) {
          const ex = 80 + hash(i * 4.3) * 320 + Math.sin(elapsedTotal * 2 + i) * 5;
          const ey = H - ((hash(i * 8.1) * H + elapsedTotal * 40) % H);
          ctx.fillStyle = i % 2 === 0 ? '#FDE047' : '#FB923C';
          ctx.fillRect(ex, ey, 2, 2);
        }
      }

      // Rain & splashes
      const activeDrops = Math.floor(rainDrops.length * act.rain);
      for (let i = 0; i < activeDrops; i++) {
        const d = rainDrops[i];
        if (!pausedRef.current) {
          d.x -= (d.speed * 0.26 + act.storm * 45) * dt;
          d.y += d.speed * dt;
        }
        if (d.y > GROUND_Y + 28) {
          if (Math.random() < 0.3 && splashes.length < 44) {
            splashes.push({ x: d.x, y: GROUND_Y + 4 + Math.random() * 22, age: 0, maxAge: 0.32 });
          }
          d.y = -20;
          d.x = Math.random() * (W + 120);
        }
        ctx.strokeStyle = `rgba(186,230,253,${0.2 + d.layer * 0.14})`;
        ctx.lineWidth = d.layer === 2 ? 1.1 : 0.85;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.len * 0.26, d.y - d.len);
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
        ctx.fillStyle = `rgba(224,242,254,${lightning * 0.36})`;
        ctx.fillRect(0, 0, W, H);
      }

      const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.24, W / 2, H / 2, W * 0.66);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,4,10,0.68)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      // Clean crossfade at edges
      const fadeIn = actElapsedRef.current < 550 ? 1 - actElapsedRef.current / 550 : 0;
      const fadeOut = actElapsedRef.current > act.duration - 600 ? (actElapsedRef.current - (act.duration - 600)) / 600 : 0;
      const fade = Math.max(fadeIn, fadeOut);
      if (fade > 0.01) {
        ctx.fillStyle = `rgba(3,5,10,${clamp(fade)})`;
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

  const currentAct = INTRO_ACTS[actIndex];

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#03050A] p-4 select-none">
      {/* Top minimal chrome */}
      <div className="mb-2.5 flex w-full max-w-4xl items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2 font-mono uppercase tracking-[0.22em]">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          <span>{currentAct.title}</span>
          <span className="text-slate-600">
            {actIndex + 1}/{INTRO_ACTS.length}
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
          <button
            type="button"
            onClick={() => {
              retroAudio.playClick();
              if (!finishedRef.current) {
                finishedRef.current = true;
                onFinish();
              }
            }}
            className="rounded border border-slate-800 bg-slate-950/80 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer"
          >
            Skip
          </button>
        </div>
      </div>

      {/* Crisp 16-bit Pixel Canvas */}
      <div className="w-full max-w-4xl overflow-hidden rounded-t-lg border border-b-0 border-slate-800/90 bg-black shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        <canvas
          ref={canvasRef}
          width={480}
          height={270}
          className="block aspect-video w-full"
          style={{ imageRendering: 'pixelated' }}
        />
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
          {INTRO_ACTS.map((a, i) => (
            <button
              key={a.title}
              type="button"
              onClick={() => goToAct(i)}
              aria-label={`Jump to ${a.title}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                i === actIndex
                  ? 'w-7 bg-amber-400'
                  : i < actIndex
                  ? 'w-3 bg-slate-500'
                  : 'w-2 bg-slate-800 hover:bg-slate-600'
              }`}
            />
          ))}
        </div>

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
              if (actIndex < INTRO_ACTS.length - 1) goToAct(actIndex + 1);
              else if (!finishedRef.current) {
                finishedRef.current = true;
                onFinish();
              }
            }}
            className="flex items-center gap-1 rounded bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            <span>{actIndex < INTRO_ACTS.length - 1 ? 'Next' : 'Begin'}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
