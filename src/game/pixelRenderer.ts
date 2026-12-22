import { retroAudio } from './audio';
import { getDefaultHeroProfile } from './profile';
import {
  BiomeId,
  Direction,
  EnemyArchetype,
  EnemyState,
  HeroProfile,
  StepActionEvent,
  WorldSnapshot,
} from './types';
import { GRID_HEIGHT, GRID_WIDTH, WEAPON_CATALOG } from './waves';

export const TILE_PX = 32;
export const CANVAS_W = GRID_WIDTH * TILE_PX; // 512
export const CANVAS_H = GRID_HEIGHT * TILE_PX; // 384

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface ActiveProjectile {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  style:
    | 'arrow'
    | 'fire_arrow'
    | 'plasma_bolt'
    | 'bullet'
    | 'laser_beam'
    | 'plasma_round'
    | 'enemy_bolt';
}

interface MuzzleFlash {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

interface SlashArc {
  x: number;
  y: number;
  dir: Direction;
  color: string;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  color: string;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vy: number;
  drift: number;
  phase: number;
  size: number;
}

export function drawHeroPreview(
  ctx: CanvasRenderingContext2D,
  profile: HeroProfile,
  time: number,
  weaponKey: string = 'fire_sword'
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  // Subtle floor grid pedestal
  ctx.fillStyle = '#0B1119';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= w; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, h);
    ctx.stroke();
  }
  for (let j = 0; j <= h; j += 16) {
    ctx.beginPath();
    ctx.moveTo(0, j + 0.5);
    ctx.lineTo(w, j + 0.5);
    ctx.stroke();
  }

  // Pedestal glow
  const scale = 6;
  const drawW = 16 * scale;
  const drawH = 16 * scale;
  const cx = Math.floor((w - drawW) / 2);
  const bob = Math.round(Math.sin(time * 4) * 3);
  const cy = Math.floor((h - drawH) / 2) + 4 + bob;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(cx + 12, Math.floor((h - drawH) / 2) + drawH - 4, drawW - 24, 12);

  // Hero matrix
  const matrix = profile.spriteMatrix;
  const palette = profile.palette;
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (!ch || ch === '.' || ch === ' ') continue;
      ctx.fillStyle = palette[ch] ?? '#FFFFFF';
      ctx.fillRect(cx + c * scale, cy + r * scale, scale, scale);
    }
  }

  // Equipped preview weapon
  const spec = WEAPON_CATALOG[weaponKey];
  if (spec && weaponKey !== 'fists') {
    const handX = cx + drawW - 14;
    const handY = cy + 32;
    if (spec.category === 'gun') {
      // Crisp pixel gun/rifle
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(handX - 6, handY + 6, 36, 16);
      ctx.fillStyle = '#475569';
      ctx.fillRect(handX - 4, handY + 8, 30, 8);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(handX - 2, handY + 9, 26, 3);
      ctx.fillStyle = spec.accentColor;
      ctx.fillRect(handX + 20, handY + 9, 8, 4);
      ctx.fillStyle = '#78350F';
      ctx.fillRect(handX - 4, handY + 16, 10, 12);
    } else if (spec.kind === 'ranged') {
      // Recurve pixel bow
      ctx.fillStyle = '#451A03';
      ctx.fillRect(handX - 2, handY - 8, 12, 46);
      ctx.fillStyle = '#B45309';
      ctx.fillRect(handX, handY - 6, 8, 42);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(handX - 5, handY - 2, 3, 34);
      ctx.fillStyle = spec.accentColor;
      ctx.fillRect(handX - 8, handY + 12, 28, 6);
    } else {
      // Shaded outlined sword
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(handX, handY - 26, 13, 46);
      ctx.fillStyle = spec.accentColor;
      ctx.fillRect(handX + 2, handY - 24, 9, 42);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(handX + 3, handY - 22, 3, 36);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(handX - 6, handY + 16, 24, 7);
    }
  }

  // Name badge above preview
  ctx.fillStyle = 'rgba(13, 17, 23, 0.9)';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const name = profile.name || 'Hero';
  const textW = Math.max(48, ctx.measureText(name).width + 16);
  ctx.fillRect(Math.round(w / 2 - textW / 2), Math.max(8, cy - 26), Math.round(textW), 20);
  ctx.fillStyle = '#FDE68A';
  ctx.fillText(name, Math.round(w / 2), Math.max(22, cy - 12));
}

interface QueuedAnimation {
  event: StepActionEvent;
  duration: number;
  elapsed: number;
  started: boolean;
}

// 16x16 pixel art matrices (2px per pixel cell -> 32x32)
// '.' = transparent
const HERO_SPRITE = [
  '.....BBBBBB.....',
  '....BBBBBBBB....',
  '....BSSSSSSB....',
  '....BDDDDDDB....',
  '....BDCCCCDB....',
  '....BDDDDDDB....',
  '...CCBBBBBBCC...',
  '..CCBBBBBBBBCC..',
  '..CCBBAAAABBCC..',
  '..SSBBBBBBBBSS..',
  '...BBBBBBBBBB...',
  '...BBB....BBB...',
  '...DDD....DDD...',
  '..DDDD....DDDD..',
  '................',
  '................',
];

const SPRITE_MATRICES: Record<EnemyArchetype, string[]> = {
  dummy: [
    '.....OOOOOO.....',
    '....OLLLLLLO....',
    '...OLWWWRRWLO...',
    '...OLWWRRRWLO...',
    '...OLWWRRRWLO...',
    '....OWWWRWWO....',
    '..OOODDDDDDOOO..',
    '.OBBBBBBBBBBBBO.',
    '.OBDDDBBBBDDDDO.',
    '..OOOOOBBOOOOO..',
    '......OBBO......',
    '......OBBO......',
    '....OODDDDOO....',
    '...ODDDDDDDDO...',
    '....OOOOOOOO....',
    '................',
  ],
  slime: [
    '................',
    '................',
    '.....OOOOOO.....',
    '...OOGGLLGGOO...',
    '..OGLLWWGGLLGO..',
    '.OGGWWGGGGGGGO..',
    '.OGGGGGGGGGGGGO.',
    '.OGGWWGGGGWWGGO.',
    '.OGGWKGGGGWKGGO.',
    '.OGGGGGGGGGGGGO.',
    '.OGGDDDDDDDDGGO.',
    '..OGDDDDDDDDGO..',
    '...OOOOOOOOOO...',
    '................',
    '................',
    '................',
  ],
  goblin: [
    '..OO........OO..',
    '.OGGO.OOOO.OGGO.',
    '.OGGOGGLLGGOGGO.',
    '..OOGGLLLLGGOO..',
    '...OGGRGGGRGO...',
    '...OGGGKKGGGO...',
    '..OOOGGGGGGOOO..',
    '.OLLLBBBBBBLLLO.',
    '.OGLLBBAABBLLGO.',
    '.OGLLDDDDDDLLGO.',
    '..OOLLLLLLLLOO..',
    '...OLLOOOOLLO...',
    '...ODDO..ODDO...',
    '..ODDDO..ODDDO..',
    '..OOOO....OOOO..',
    '................',
  ],
  skeleton_archer: [
    '.....OOOOOO.....',
    '....OLWWWWLO....',
    '...OWWKWWKWWO...',
    '...OWWWWWWWWO...',
    '....OWWKKWWO....',
    '...OOOWWWWOOB...',
    '..OWW.OWWO.OWO..',
    '.OWW..OKKO..OWO.',
    '.OW...OWWO...OB.',
    '..O..OWWWWO..OB.',
    '.....OWOOWO...O.',
    '.....OWOOWO.....',
    '....ODDOODDO....',
    '...ODDDOODDDO...',
    '...OOOO..OOOO...',
    '................',
  ],
  shadow_knight: [
    '..OO........OO..',
    '.OPPO.OOOO.OPPO.',
    '..OPPOPPPPOPPO..',
    '...OPPRPPPRPO...',
    '...OPPPDDPPPO...',
    '..OOPPPPPPPPOO..',
    '.OPPPDDDDDDPPPO.',
    '.OPPPDDAAADPPPO.',
    '.OPPDODDDODDPPO.',
    '..OODDDDDDDDOO..',
    '...ODDOOOODDO...',
    '...OPPO..OPPO...',
    '..OPPPO..OPPPO..',
    '..OOOO....OOOO..',
    '................',
    '................',
  ],
  cyber_drone: [
    '................',
    '......OOOO......',
    '....OOCCCCOO....',
    '...OCDDWWDDCO...',
    '..OCDDWBBWDDCO..',
    '..OCDWWBBWWDCO..',
    '..OCDDDDDDDDCO..',
    '...OCCCCCCCCO...',
    '..OOC.OCCO.COO..',
    '..OC..OCCO..CO..',
    '.OFFO.OOOO.OFFO.',
    '.OYYO......OYYO.',
    '..OO........OO..',
    '................',
    '................',
    '................',
  ],
  laser_turret: [
    '................',
    '.....OOOOOO.....',
    '....ORRRRRRO....',
    '...ODDDDDDDDO...',
    '..ODDWLLLLWDD...',
    '..ODDWRRRRWDD...',
    '..ODDDDDDDDDDO..',
    '...OODDDDDDOO...',
    '..OMMMMMMMMMMO..',
    '.OMMOMMMMMMOMMO.',
    '.OMM.OMMMMO.MMO.',
    '.OMO..OOOO..OMO.',
    '..O..........O..',
    '................',
    '................',
    '................',
  ],
  mech_warden: [
    '..OOO......OOO..',
    '.ORRROOOOOORRRO.',
    '.ORRRDDDDDDRRRO.',
    '..ORDDWWWWDDRO..',
    '..ORDWRRRRWDRO..',
    '..ODDDDDDDDDDO..',
    '.ODDDAAAAAADDDO.',
    '.ODDAAYYYYAADDO.',
    '.ODDDAAAAAADDDO.',
    '..ODDDDDDDDDDO..',
    '..ODDOOOOOODDO..',
    '..ORRRO..ORRRO..',
    '.ORRRRO..ORRRRO.',
    '.OOOOOO..OOOOOO.',
    '................',
    '................',
  ],
};

const SPRITE_PALETTES: Record<EnemyArchetype, Record<string, string>> = {
  dummy: { O: '#1C1917', W: '#E2B478', L: '#FDE68A', R: '#EF4444', B: '#92400E', D: '#57534E' },
  slime: { O: '#052E16', G: '#22C55E', L: '#86EFAC', D: '#15803D', W: '#FFFFFF', K: '#0F172A' },
  goblin: { O: '#0F172A', G: '#65A30D', L: '#A3E635', R: '#EF4444', K: '#0F172A', B: '#92400E', A: '#F59E0B', D: '#451A03' },
  skeleton_archer: { O: '#0F172A', W: '#E2E8F0', L: '#FFFFFF', K: '#0F172A', D: '#64748B', B: '#92400E' },
  shadow_knight: { O: '#09090B', P: '#6366F1', R: '#F43F5E', D: '#312E81', A: '#F59E0B' },
  cyber_drone: { O: '#020617', C: '#38BDF8', D: '#1E293B', W: '#E0F2FE', B: '#0284C7', F: '#F59E0B', Y: '#FDE047' },
  laser_turret: { O: '#020617', R: '#EF4444', L: '#FEE2E2', D: '#334155', W: '#FCA5A5', M: '#64748B' },
  mech_warden: { O: '#020617', R: '#DC2626', D: '#334155', W: '#FEF2F2', A: '#F59E0B', Y: '#FDE047' },
};

const HERO_PALETTE: Record<string, string> = {
  O: '#0B1120',
  B: '#3B82F6',
  C: '#1D4ED8',
  S: '#FDE68A',
  D: '#1E293B',
  A: '#F59E0B',
  P: '#1E40AF',
  G: '#16A34A',
};

export class PixelArenaRenderer {
  private animQueue: QueuedAnimation[] = [];
  private activeAnim: QueuedAnimation | null = null;
  private onQueueDone: (() => void) | null = null;
  private speedMultiplier = 1;

  // Visual render positions (smoothed grid coords)
  private renderHeroPos = { x: 2, y: 6 };
  private renderEnemyPos = new Map<string, { x: number; y: number }>();
  private enemyHitFlash = new Map<string, number>();
  private heroHitFlash = 0;

  // Custom player profile & skin
  private heroProfile: HeroProfile = getDefaultHeroProfile();

  // Display options driven by Player Settings
  private showRangeOverlay = true;
  private showGridCoords = false;
  private showEnemyIntents = true;
  private showDamageNumbers = true;
  private previewRangeWeaponKey: string | null = null;

  // Ephemeral FX
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private muzzleFlashes: MuzzleFlash[] = [];
  private ambientMotes: AmbientMote[] = [];
  private projectile: ActiveProjectile | null = null;
  private slashArc: SlashArc | null = null;
  private heroLungeOffset = { x: 0, y: 0 };
  private heroHopHeight = 0;
  private enemyLungeOffsets = new Map<string, { x: number; y: number }>();
  private shakeTimer = 0;
  private shakeMagnitude = 0;

  // Cached offscreen layers for silky 60fps performance
  private terrainCacheCanvas: HTMLCanvasElement | null = null;
  private terrainCacheKey = '';
  private vignetteCanvas: HTMLCanvasElement | null = null;
  private glowSprites = new Map<string, HTMLCanvasElement>();
  private hitstopTimer = 0;
  private clock = 0;
  private paused = false;

  private displaySnapshot: WorldSnapshot | null = null;
  private targetSnapshot: WorldSnapshot | null = null;

  constructor() {
    for (let i = 0; i < 18; i++) {
      this.ambientMotes.push({
        x: Math.random() * CANVAS_W,
        y: Math.random() * CANVAS_H,
        vy: -8 - Math.random() * 14,
        drift: 8 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
        size: Math.random() > 0.5 ? 2 : 3,
      });
    }
  }

  public setHeroProfile(profile: HeroProfile): void {
    this.heroProfile = profile;
  }

  public setDisplayOptions(opts: {
    showRangeOverlay?: boolean;
    showGridCoords?: boolean;
    showEnemyIntents?: boolean;
    showDamageNumbers?: boolean;
  }): void {
    if (opts.showRangeOverlay !== undefined) this.showRangeOverlay = opts.showRangeOverlay;
    if (opts.showGridCoords !== undefined) this.showGridCoords = opts.showGridCoords;
    if (opts.showEnemyIntents !== undefined) this.showEnemyIntents = opts.showEnemyIntents;
    if (opts.showDamageNumbers !== undefined) this.showDamageNumbers = opts.showDamageNumbers;
  }

  public setPreviewRangeWeapon(weaponKey: string | null): void {
    this.previewRangeWeaponKey = weaponKey;
  }

  public setSnapshotImmediate(snap: WorldSnapshot): void {
    this.displaySnapshot = snap;
    this.targetSnapshot = snap;
    this.renderHeroPos = { x: snap.hero.x, y: snap.hero.y };
    this.renderEnemyPos.clear();
    snap.enemies.forEach((e) => {
      this.renderEnemyPos.set(e.handle, { x: e.x, y: e.y });
    });
    this.animQueue = [];
    this.activeAnim = null;
    this.onQueueDone = null;
    this.projectile = null;
    this.slashArc = null;
    this.floatingTexts = [];
    this.particles = [];
    this.shockwaves = [];
    this.heroLungeOffset = { x: 0, y: 0 };
    this.heroHopHeight = 0;
    this.enemyLungeOffsets.clear();
    this.enemyHitFlash.clear();
    this.heroHitFlash = 0;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public setSpeedMultiplier(mult: number): void {
    this.speedMultiplier = mult;
  }

  public enqueueStepSequence(
    prevSnapshot: WorldSnapshot,
    nextSnapshot: WorldSnapshot,
    events: StepActionEvent[],
    onDone: () => void,
    silentAudio = false
  ): void {
    this.displaySnapshot = {
      ...prevSnapshot,
      hero: { ...prevSnapshot.hero },
      enemies: prevSnapshot.enemies.map((e) => ({ ...e })),
      pickups: prevSnapshot.pickups.map((p) => ({ ...p })),
      variables: { ...prevSnapshot.variables },
    };
    this.targetSnapshot = nextSnapshot;
    this.renderHeroPos = { x: prevSnapshot.hero.x, y: prevSnapshot.hero.y };
    this.renderEnemyPos.clear();
    prevSnapshot.enemies.forEach((e) => {
      this.renderEnemyPos.set(e.handle, { x: e.x, y: e.y });
    });

    this.onQueueDone = onDone;
    this.animQueue = events.map((ev) => {
      let duration = 0.16;
      if (ev.type === 'declare_var') duration = 0.08;
      else if (ev.type === 'walk') duration = ev.blocked ? 0.12 : 0.15;
      else if (ev.type === 'equip') duration = 0.18;
      else if (ev.type === 'attack') duration = 0.28;
      else if (ev.type === 'shoot') duration = 0.34;
      else if (ev.type === 'enemy_move') duration = 0.15;
      else if (ev.type === 'enemy_attack') duration = 0.28;
      else if (ev.type === 'pickup' || ev.type === 'heal') duration = 0.2;
      else if (ev.type === 'wait') duration = 0.14;
      return { event: ev, duration, elapsed: 0, started: false };
    });

    if (this.animQueue.length === 0) {
      this.displaySnapshot = nextSnapshot;
      onDone();
    } else if (silentAudio) {
      // Replay still plays audio cleanly unless muted
    }
  }

  public isAnimating(): boolean {
    return this.activeAnim !== null || this.animQueue.length > 0;
  }

  private spawnParticles(cx: number, cy: number, color: string, count = 12, speed = 80): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.22,
        size: Math.random() > 0.4 ? 3 : 2,
        color,
      });
    }
  }

  private addFloatingText(tx: number, ty: number, text: string, color: string): void {
    this.floatingTexts.push({
      x: tx * TILE_PX + TILE_PX / 2,
      y: ty * TILE_PX + 4,
      text,
      color,
      life: 0,
      maxLife: 0.85,
    });
  }

  private applyEventStart(ev: StepActionEvent): void {
    if (!this.displaySnapshot) return;
    const snap = this.displaySnapshot;

    switch (ev.type) {
      case 'declare_var':
        retroAudio.playVarAssign();
        if (ev.isWeapon) {
          this.addFloatingText(snap.hero.x, snap.hero.y - 0.3, `+${ev.varName}`, '#F59E0B');
          this.spawnParticles(
            snap.hero.x * TILE_PX + 16,
            snap.hero.y * TILE_PX + 16,
            '#F59E0B',
            8,
            55
          );
        }
        break;
      case 'walk':
        retroAudio.playStep();
        if (ev.blocked) {
          this.shakeTimer = 0.1;
          this.shakeMagnitude = 2;
          this.addFloatingText(ev.from.x, ev.from.y, 'BLOCKED', '#94A3B8');
        } else {
          snap.hero.facing = ev.dir;
          this.spawnParticles(
            ev.from.x * TILE_PX + 16,
            ev.from.y * TILE_PX + 24,
            '#CBD5E1',
            5,
            35
          );
        }
        break;
      case 'equip':
        retroAudio.playEquip();
        snap.hero.equippedWeapon = ev.weaponKey;
        snap.hero.equippedLabel = ev.label;
        this.spawnParticles(
          snap.hero.x * TILE_PX + 16,
          snap.hero.y * TILE_PX + 16,
          (WEAPON_CATALOG[ev.weaponKey] ?? WEAPON_CATALOG.sword).accentColor,
          12,
          65
        );
        this.addFloatingText(snap.hero.x, snap.hero.y - 0.2, ev.label, '#38BDF8');
        break;
      case 'attack': {
        retroAudio.playSlash();
        const dx = ev.to.x - ev.from.x;
        const dy = ev.to.y - ev.from.y;
        const dir: Direction =
          Math.abs(dx) >= Math.abs(dy)
            ? dx >= 0
              ? 'right'
              : 'left'
            : dy >= 0
            ? 'down'
            : 'up';
        snap.hero.facing = dir;
        snap.hero.equippedWeapon = ev.weaponKey;
        const wSpec = WEAPON_CATALOG[ev.weaponKey] ?? WEAPON_CATALOG.sword;
        this.slashArc = {
          x: ev.from.x * TILE_PX + 16,
          y: ev.from.y * TILE_PX + 16,
          dir,
          color: wSpec.accentColor,
          life: 0,
          maxLife: 0.24,
        };
        if (ev.hit) {
          retroAudio.playHit(ev.killed);
          this.hitstopTimer = ev.killed ? 0.06 : 0.035;
          this.shakeTimer = ev.killed ? 0.22 : 0.12;
          this.shakeMagnitude = ev.killed ? 5 : 3;
          this.enemyHitFlash.set(ev.targetHandle, 0.18);
          const impactColor =
            ev.weaponKey === 'fire_sword'
              ? '#FB923C'
              : ev.weaponKey === 'cyber_blade'
              ? '#22D3EE'
              : ev.killed
              ? '#F59E0B'
              : '#EF4444';
          this.spawnParticles(
            ev.to.x * TILE_PX + 16,
            ev.to.y * TILE_PX + 16,
            impactColor,
            ev.killed ? 28 : 16,
            ev.killed ? 125 : 105
          );
          this.shockwaves.push({
            x: ev.to.x * TILE_PX + 16,
            y: ev.to.y * TILE_PX + 16,
            color: impactColor,
            radius: 4,
            maxRadius: ev.killed ? 34 : 20,
            life: 0,
            maxLife: ev.killed ? 0.34 : 0.22,
          });
          this.addFloatingText(ev.to.x, ev.to.y, `-${ev.damage}`, '#FCA5A5');
          const enemy = snap.enemies.find((e) => e.handle === ev.targetHandle);
          if (enemy) {
            enemy.hp = Math.max(0, enemy.hp - ev.damage);
            if (enemy.hp <= 0) enemy.alive = false;
          }
        } else {
          this.addFloatingText(snap.hero.x, snap.hero.y, 'MISS', '#94A3B8');
        }
        break;
      }
      case 'shoot': {
        const style = ev.projectileStyle;
        if (style === 'laser_beam' || style === 'plasma_round') {
          retroAudio.playLaser();
        } else if (style === 'bullet') {
          retroAudio.playGunshot();
        } else {
          retroAudio.playBowShoot();
        }
        const dx = ev.to.x - ev.from.x;
        const dy = ev.to.y - ev.from.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        snap.hero.equippedWeapon = ev.weaponKey;
        snap.hero.facing =
          Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'down' : 'up';
        if (style === 'bullet' || style === 'laser_beam' || style === 'plasma_round') {
          this.muzzleFlashes.push({
            x: ev.from.x * TILE_PX + 16 + (dx / len) * 14,
            y: ev.from.y * TILE_PX + 16 + (dy / len) * 14,
            color: style === 'laser_beam' ? '#F43F5E' : style === 'plasma_round' ? '#38BDF8' : '#FEF08A',
            life: 0,
            maxLife: 0.14,
          });
          this.shakeTimer = Math.max(this.shakeTimer, 0.08);
          this.shakeMagnitude = Math.max(this.shakeMagnitude, 2.2);
        }
        this.projectile = {
          fromX: ev.from.x * TILE_PX + 16,
          fromY: ev.from.y * TILE_PX + 16,
          toX: ev.to.x * TILE_PX + 16,
          toY: ev.to.y * TILE_PX + 16,
          progress: 0,
          style,
        };
        break;
      }
      case 'pickup':
        if (ev.kind === 'weapon') {
          retroAudio.playChestOpen();
          this.spawnParticles(ev.x * TILE_PX + 16, ev.y * TILE_PX + 16, '#FDE047', 22, 95);
          this.shockwaves.push({
            x: ev.x * TILE_PX + 16,
            y: ev.y * TILE_PX + 16,
            color: '#F59E0B',
            radius: 4,
            maxRadius: 42,
            life: 0,
            maxLife: 0.35,
          });
          this.addFloatingText(ev.x, ev.y, `Claimed ${ev.label}!`, '#FDE047');
        } else {
          retroAudio.playPickup();
          this.spawnParticles(ev.x * TILE_PX + 16, ev.y * TILE_PX + 16, '#10B981', 14, 70);
          this.addFloatingText(ev.x, ev.y, ev.label, '#34D399');
        }
        snap.pickups.forEach((p) => {
          if (p.x === ev.x && p.y === ev.y) p.collected = true;
        });
        if (ev.kind === 'heal') {
          snap.hero.potions += 1;
        }
        break;
      case 'heal':
        retroAudio.playPickup();
        snap.hero.hp = Math.min(snap.hero.maxHp, snap.hero.hp + ev.amount);
        this.spawnParticles(snap.hero.x * TILE_PX + 16, snap.hero.y * TILE_PX + 16, '#10B981', 14, 65);
        this.addFloatingText(snap.hero.x, snap.hero.y, `+${ev.amount} HP`, '#34D399');
        break;
      case 'enemy_move':
        retroAudio.playStep();
        break;
      case 'enemy_attack':
        if (ev.isRanged) {
          this.projectile = {
            fromX: ev.from.x * TILE_PX + 16,
            fromY: ev.from.y * TILE_PX + 16,
            toX: ev.to.x * TILE_PX + 16,
            toY: ev.to.y * TILE_PX + 16,
            progress: 0,
            style: 'enemy_bolt',
          };
        } else {
          this.applyEnemyImpact(ev);
        }
        break;
      case 'hazard_damage':
        retroAudio.playHit(false);
        this.heroHitFlash = 0.2;
        this.shakeTimer = 0.14;
        this.shakeMagnitude = 3;
        snap.hero.hp = Math.max(0, snap.hero.hp - ev.amount);
        this.addFloatingText(snap.hero.x, snap.hero.y, `-${ev.amount}`, '#FB923C');
        break;
      default:
        break;
    }
  }

  private applyEnemyImpact(ev: Extract<StepActionEvent, { type: 'enemy_attack' }>): void {
    if (!this.displaySnapshot) return;
    retroAudio.playEnemyAttack();
    this.heroHitFlash = 0.22;
    this.hitstopTimer = 0.04;
    this.shakeTimer = 0.18;
    this.shakeMagnitude = 4;
    this.displaySnapshot.hero.hp = Math.max(0, this.displaySnapshot.hero.hp - ev.damage);
    this.spawnParticles(
      ev.to.x * TILE_PX + 16,
      ev.to.y * TILE_PX + 16,
      '#EF4444',
      14,
      85
    );
    this.addFloatingText(ev.to.x, ev.to.y, `-${ev.damage}`, '#EF4444');
  }

  private applyEventEnd(ev: StepActionEvent): void {
    if (!this.displaySnapshot) return;
    const snap = this.displaySnapshot;

    if (ev.type === 'walk' && !ev.blocked) {
      snap.hero.x = ev.to.x;
      snap.hero.y = ev.to.y;
      this.renderHeroPos = { x: ev.to.x, y: ev.to.y };
    } else if (ev.type === 'shoot') {
      this.projectile = null;
      if (ev.hit) {
        retroAudio.playHit(ev.killed);
        const heavyHit = ev.damage >= 100 || ev.killed;
        const hugeHit = ev.damage >= 150;
        this.hitstopTimer = hugeHit ? 0.075 : ev.killed ? 0.055 : 0.032;
        this.shakeTimer = hugeHit ? 0.28 : ev.killed ? 0.22 : 0.12;
        this.shakeMagnitude = hugeHit ? 7.5 : ev.killed ? 5.2 : heavyHit ? 3.8 : 2.6;
        this.enemyHitFlash.set(ev.targetHandle, 0.2);
        const pColor =
          ev.projectileStyle === 'plasma_bolt' || ev.projectileStyle === 'plasma_round'
            ? '#22D3EE'
            : ev.projectileStyle === 'laser_beam'
            ? '#F43F5E'
            : ev.projectileStyle === 'bullet'
            ? '#FDE047'
            : ev.projectileStyle === 'fire_arrow'
            ? '#FB923C'
            : '#A3E635';
        const tx = ev.to.x * TILE_PX + 16;
        const ty = ev.to.y * TILE_PX + 16;
        // Directional recoil kick on the hero when firing heavy rounds
        const dx = ev.to.x - ev.from.x;
        const dy = ev.to.y - ev.from.y;
        const len = Math.hypot(dx, dy) || 1;
        this.heroLungeOffset.x = -(dx / len) * (heavyHit ? 5 : 2.5);
        this.heroLungeOffset.y = -(dy / len) * (heavyHit ? 5 : 2.5);
        // Eject brass shell casing near shooter
        if (ev.projectileStyle === 'bullet') {
          this.spawnParticles(ev.from.x * TILE_PX + 16, ev.from.y * TILE_PX + 14, '#F59E0B', 2, 48);
          this.spawnParticles(ev.from.x * TILE_PX + 16, ev.from.y * TILE_PX + 14, '#94A3B8', 4, 34);
        }
        // Impact sparks + smoke puff
        this.spawnParticles(tx, ty, pColor, ev.killed ? 32 : heavyHit ? 22 : 16, ev.killed ? 135 : 95);
        this.spawnParticles(tx, ty, '#E2E8F0', heavyHit ? 10 : 5, 55);
        this.shockwaves.push({
          x: tx,
          y: ty,
          color: pColor,
          radius: 4,
          maxRadius: hugeHit ? 52 : ev.killed ? 36 : 22,
          life: 0,
          maxLife: hugeHit ? 0.38 : ev.killed ? 0.34 : 0.22,
        });
        if (hugeHit) {
          this.shockwaves.push({
            x: tx,
            y: ty,
            color: '#FB923C',
            radius: 2,
            maxRadius: 34,
            life: 0,
            maxLife: 0.26,
          });
        }
        this.addFloatingText(ev.to.x, ev.to.y, `-${ev.damage}`, hugeHit ? '#FB923C' : '#FDE047');
        const enemy = snap.enemies.find((e) => e.handle === ev.targetHandle);
        if (enemy) {
          enemy.hp = Math.max(0, enemy.hp - ev.damage);
          if (enemy.hp <= 0) enemy.alive = false;
        }
      } else {
        const isWallBlock = ev.reason === 'Blocked by wall';
        this.spawnParticles(
          ev.to.x * TILE_PX + 16,
          ev.to.y * TILE_PX + 16,
          isWallBlock ? '#CBD5E1' : '#94A3B8',
          isWallBlock ? 14 : 6,
          isWallBlock ? 85 : 40
        );
        if (isWallBlock) {
          this.spawnParticles(ev.to.x * TILE_PX + 16, ev.to.y * TILE_PX + 16, '#FDE047', 8, 68);
          this.shakeTimer = 0.08;
          this.shakeMagnitude = 1.8;
          this.addFloatingText(ev.to.x, ev.to.y, 'WALL!', '#CBD5E1');
        } else {
          this.addFloatingText(ev.from.x, ev.from.y, ev.reason || 'BLOCKED', '#94A3B8');
        }
      }
    } else if (ev.type === 'enemy_move') {
      const enemy = snap.enemies.find((e) => e.handle === ev.handle);
      if (enemy) {
        enemy.x = ev.to.x;
        enemy.y = ev.to.y;
      }
      this.renderEnemyPos.set(ev.handle, { x: ev.to.x, y: ev.to.y });
    } else if (ev.type === 'enemy_attack' && ev.isRanged) {
      this.projectile = null;
      this.applyEnemyImpact(ev);
    }
  }

  public update(rawDt: number): void {
    if (this.paused) return;
    const dt = Math.min(rawDt, 0.05);
    this.clock += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.heroHitFlash > 0) {
      this.heroHitFlash = Math.max(0, this.heroHitFlash - dt);
    }
    for (const [k, v] of this.enemyHitFlash.entries()) {
      if (v - dt <= 0) this.enemyHitFlash.delete(k);
      else this.enemyHitFlash.set(k, v - dt);
    }

    // Update particles & floating text
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      return p.life < p.maxLife;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life += dt;
      ft.y -= 24 * dt;
      return ft.life < ft.maxLife;
    });

    this.shockwaves = this.shockwaves.filter((sw) => {
      sw.life += dt;
      sw.radius = 4 + (sw.maxRadius - 4) * (sw.life / sw.maxLife);
      return sw.life < sw.maxLife;
    });

    this.muzzleFlashes = this.muzzleFlashes.filter((mf) => {
      mf.life += dt;
      return mf.life < mf.maxLife;
    });

    for (const m of this.ambientMotes) {
      m.y += m.vy * dt;
      m.x += Math.sin(this.clock * 1.4 + m.phase) * m.drift * dt;
      if (m.y < -6) {
        m.y = CANVAS_H + 6;
        m.x = Math.random() * CANVAS_W;
      }
      if (m.x < -6) m.x = CANVAS_W + 6;
      if (m.x > CANVAS_W + 6) m.x = -6;
    }

    if (this.slashArc) {
      this.slashArc.life += dt * this.speedMultiplier;
      if (this.slashArc.life >= this.slashArc.maxLife) this.slashArc = null;
    }

    // Reset transient offsets before activeAnim applies them
    this.heroLungeOffset.x = 0;
    this.heroLungeOffset.y = 0;
    this.heroHopHeight = 0;
    this.enemyLungeOffsets.clear();

    // Advance animation queue
    if (!this.activeAnim && this.animQueue.length > 0) {
      this.activeAnim = this.animQueue.shift()!;
      this.applyEventStart(this.activeAnim.event);
      this.activeAnim.started = true;
    }

    if (this.activeAnim) {
      this.activeAnim.elapsed += dt * this.speedMultiplier;
      const t = Math.min(1, this.activeAnim.elapsed / this.activeAnim.duration);
      const ev = this.activeAnim.event;

      if (ev.type === 'walk' && !ev.blocked) {
        this.renderHeroPos.x = ev.from.x + (ev.to.x - ev.from.x) * t;
        this.renderHeroPos.y = ev.from.y + (ev.to.y - ev.from.y) * t;
        this.heroHopHeight = Math.sin(t * Math.PI) * 5;
      } else if (ev.type === 'attack') {
        const thrust = Math.sin(t * Math.PI) * 9;
        const dx = ev.to.x - ev.from.x;
        const dy = ev.to.y - ev.from.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        this.heroLungeOffset.x = (dx / len) * thrust;
        this.heroLungeOffset.y = (dy / len) * thrust;
      } else if (ev.type === 'shoot') {
        // Subtle bow recoil opposite shot direction
        const recoil = Math.sin(Math.min(1, t * 2.5) * Math.PI) * -4;
        const dx = ev.to.x - ev.from.x;
        const dy = ev.to.y - ev.from.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        this.heroLungeOffset.x = (dx / len) * recoil;
        this.heroLungeOffset.y = (dy / len) * recoil;
        if (this.projectile) {
          this.projectile.progress = t;
          const isFlatShot =
            this.projectile.style === 'bullet' ||
            this.projectile.style === 'laser_beam' ||
            this.projectile.style === 'plasma_round';
          if (Math.random() < 0.72) {
            const arcLift = isFlatShot ? 0 : Math.sin(t * Math.PI) * 10;
            const px = this.projectile.fromX + (this.projectile.toX - this.projectile.fromX) * t;
            const py =
              this.projectile.fromY + (this.projectile.toY - this.projectile.fromY) * t - arcLift;
            const trailColor =
              this.projectile.style === 'plasma_bolt' || this.projectile.style === 'plasma_round'
                ? '#22D3EE'
                : this.projectile.style === 'laser_beam'
                ? '#F43F5E'
                : this.projectile.style === 'bullet'
                ? '#FEF08A'
                : this.projectile.style === 'fire_arrow'
                ? '#FB923C'
                : '#BEF264';
            this.spawnParticles(px, py, trailColor, 1, 22);
          }
        }
      } else if (ev.type === 'enemy_move') {
        this.renderEnemyPos.set(ev.handle, {
          x: ev.from.x + (ev.to.x - ev.from.x) * t,
          y: ev.from.y + (ev.to.y - ev.from.y) * t,
        });
      } else if (ev.type === 'enemy_attack') {
        if (ev.isRanged) {
          if (this.projectile) {
            this.projectile.progress = t;
          }
        } else {
          const thrust = Math.sin(t * Math.PI) * 8;
          const dx = ev.to.x - ev.from.x;
          const dy = ev.to.y - ev.from.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          this.enemyLungeOffsets.set(ev.handle, {
            x: (dx / len) * thrust,
            y: (dy / len) * thrust,
          });
        }
      }

      if (t >= 1) {
        this.applyEventEnd(ev);
        this.activeAnim = null;
        if (this.animQueue.length === 0 && this.targetSnapshot) {
          this.displaySnapshot = this.targetSnapshot;
          this.renderHeroPos = { x: this.targetSnapshot.hero.x, y: this.targetSnapshot.hero.y };
          this.targetSnapshot.enemies.forEach((e) => {
            this.renderEnemyPos.set(e.handle, { x: e.x, y: e.y });
          });
          const cb = this.onQueueDone;
          this.onQueueDone = null;
          if (cb) cb();
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const snap = this.displaySnapshot;
    if (!snap) return;

    ctx.imageSmoothingEnabled = false;
    ctx.save();

    if (this.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      const sy = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      ctx.translate(Math.round(sx), Math.round(sy));
    }

    // 1. Render biome terrain tiles via cached offscreen canvas (rebuilt only when map layout changes)
    const mapSig = snap.map.tiles.map((row) => row.join('')).join('|');
    const mapKey = `${snap.waveNumber}:${snap.map.biome}:${snap.isTraining ? 1 : 0}:${mapSig}`;
    if (!this.terrainCacheCanvas || this.terrainCacheKey !== mapKey) {
      if (!this.terrainCacheCanvas) {
        this.terrainCacheCanvas = document.createElement('canvas');
        this.terrainCacheCanvas.width = CANVAS_W;
        this.terrainCacheCanvas.height = CANVAS_H;
      }
      const tCtx = this.terrainCacheCanvas.getContext('2d');
      if (tCtx) {
        tCtx.imageSmoothingEnabled = false;
        tCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
        this.renderTerrain(tCtx, snap);
      }
      this.terrainCacheKey = mapKey;
    }
    ctx.drawImage(this.terrainCacheCanvas, 0, 0);

    // 2. Subtle grid guide lines + optional tile coordinates
    ctx.strokeStyle =
      snap.map.biome === 'cyber'
        ? 'rgba(56, 189, 248, 0.09)'
        : snap.map.biome === 'dungeon'
        ? 'rgba(148, 163, 184, 0.07)'
        : 'rgba(15, 23, 42, 0.11)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= GRID_WIDTH; x++) {
      ctx.beginPath();
      ctx.moveTo(x * TILE_PX + 0.5, 0);
      ctx.lineTo(x * TILE_PX + 0.5, CANVAS_H);
      ctx.stroke();
    }
    for (let y = 0; y <= GRID_HEIGHT; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * TILE_PX + 0.5);
      ctx.lineTo(CANVAS_W, y * TILE_PX + 0.5);
      ctx.stroke();
    }

    if (this.showGridCoords) {
      ctx.font = '500 7px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
      for (let y = 0; y < GRID_HEIGHT; y++) {
        const userY = GRID_HEIGHT - 1 - y;
        for (let x = 0; x < GRID_WIDTH; x++) {
          ctx.fillText(`${x},${userY}`, x * TILE_PX + 2, y * TILE_PX + 8);
        }
      }
    }

    // 3. Y-depth sorted world entities (pickups, enemies, hero overlap naturally!)
    type DrawItem = { sortY: number; draw: () => void };
    const drawList: DrawItem[] = [];

    for (const pk of snap.pickups) {
      if (pk.collected) continue;
      drawList.push({
        sortY: pk.y - 0.05,
        draw: () => this.renderPickup(ctx, pk.x, pk.y, pk.kind),
      });
    }

    for (const enemy of snap.enemies) {
      if (!enemy.alive) continue;
      const ePos = this.renderEnemyPos.get(enemy.handle) ?? { x: enemy.x, y: enemy.y };
      drawList.push({
        sortY: ePos.y,
        draw: () => this.renderEnemy(ctx, enemy, snap),
      });
    }

    drawList.push({
      sortY: this.renderHeroPos.y + 0.01,
      draw: () => this.renderHero(ctx, snap),
    });

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) {
      item.draw();
    }

    // 4. Dynamic warm/cool additive light pools around torches, lanterns, chests & hazards
    this.renderLightingPools(ctx, snap);

    // 5. Slash arc, muzzle flashes, shockwave rings & Projectile
    for (const mf of this.muzzleFlashes) {
      const a = Math.max(0, 1 - mf.life / mf.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = mf.color;
      const r = 5 + (1 - a) * 11;
      ctx.fillRect(Math.round(mf.x - r), Math.round(mf.y - r / 2), Math.round(r * 2), Math.round(r));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(mf.x - 3), Math.round(mf.y - 3), 6, 6);
      ctx.restore();
    }

    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1, 3 * alpha);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.slashArc) {
      this.renderSlashArc(ctx, this.slashArc);
    }
    if (this.projectile) {
      this.renderProjectile(ctx, this.projectile);
    }

    // 6. Ambient biome motes (petals, embers, sparks, golden dust)
    const moteColor =
      snap.map.biome === 'village'
        ? '#FBCFE8'
        : snap.map.biome === 'dungeon'
        ? '#FB923C'
        : snap.map.biome === 'cyber'
        ? '#38BDF8'
        : '#FDE68A';
    for (const m of this.ambientMotes) {
      ctx.globalAlpha = 0.28 + 0.18 * Math.sin(this.clock * 3 + m.phase);
      ctx.fillStyle = moteColor;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }
    ctx.globalAlpha = 1;

    // 7. Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 8. Floating combat numbers
    if (this.showDamageNumbers) {
      for (const ft of this.floatingTexts) {
        const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
        ctx.globalAlpha = alpha;
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#090D13';
        ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      }
      ctx.globalAlpha = 1;
    }

    // 9. Atmospheric edge vignette (cached once)
    if (!this.vignetteCanvas) {
      this.vignetteCanvas = document.createElement('canvas');
      this.vignetteCanvas.width = CANVAS_W;
      this.vignetteCanvas.height = CANVAS_H;
      const vCtx = this.vignetteCanvas.getContext('2d');
      if (vCtx) {
        const vig = vCtx.createRadialGradient(
          CANVAS_W / 2,
          CANVAS_H / 2,
          CANVAS_H * 0.44,
          CANVAS_W / 2,
          CANVAS_H / 2,
          CANVAS_W * 0.68
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(3,7,18,0.46)');
        vCtx.fillStyle = vig;
        vCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
    }
    ctx.drawImage(this.vignetteCanvas, 0, 0);

    ctx.restore();
  }

  private getGlowSprite(r: number, g: number, b: number): HTMLCanvasElement {
    const key = `${r},${g},${b}`;
    let sprite = this.glowSprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = 64;
      sprite.height = 64;
      const gCtx = sprite.getContext('2d');
      if (gCtx) {
        const grad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
        grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
        grad.addColorStop(0.55, `rgba(${r},${g},${b},0.35)`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        gCtx.fillStyle = grad;
        gCtx.fillRect(0, 0, 64, 64);
      }
      this.glowSprites.set(key, sprite);
    }
    return sprite;
  }

  private renderLightingPools(ctx: CanvasRenderingContext2D, snap: WorldSnapshot): void {
    const biome = snap.map.biome;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const drawPool = (cx: number, cy: number, radius: number, r: number, g: number, b: number, a: number) => {
      const sprite = this.getGlowSprite(r, g, b);
      ctx.globalAlpha = a;
      ctx.drawImage(sprite, cx - radius, cy - radius, radius * 2, radius * 2);
    };

    // Subtle hero presence glow so Bassam always reads clearly
    drawPool(
      this.renderHeroPos.x * TILE_PX + 16,
      this.renderHeroPos.y * TILE_PX + 16,
      38,
      56,
      189,
      248,
      0.09
    );

    // Pickups bloom
    for (const pk of snap.pickups) {
      if (pk.collected) continue;
      const pulse = 0.14 + 0.05 * Math.sin(this.clock * 5 + pk.x);
      if (pk.kind === 'weapon') {
        drawPool(pk.x * TILE_PX + 16, pk.y * TILE_PX + 16, 46, 250, 204, 21, pulse);
      } else {
        drawPool(pk.x * TILE_PX + 16, pk.y * TILE_PX + 16, 36, 16, 185, 129, pulse);
      }
    }

    // Tile-based light sources (lanterns, torches, hazards, goal marker)
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        const tile = snap.map.tiles[y][x];
        const hash = (x * 73856093) ^ (y * 19349663);
        const cx = x * TILE_PX + 16;
        const cy = y * TILE_PX + 16;

        if (tile === 'goal') {
          const p = 0.18 + 0.06 * Math.sin(this.clock * 4);
          drawPool(cx, cy, 44, 250, 204, 21, p);
        } else if (tile === 'hazard') {
          const p = 0.16 + 0.06 * Math.sin(this.clock * 6 + x);
          if (biome === 'cyber') drawPool(cx, cy, 40, 244, 63, 94, p);
          else drawPool(cx, cy, 42, 234, 88, 12, p);
        } else if (tile === 'wall' && x > 0 && x < GRID_WIDTH - 1 && y > 0 && y < GRID_HEIGHT - 1) {
          if (biome === 'village' && (hash & 1) === 0) {
            const p = 0.16 + 0.05 * Math.sin(this.clock * 6 + x);
            drawPool(cx, cy, 52, 253, 224, 71, p);
          } else if (biome === 'dungeon') {
            const p = 0.18 + 0.07 * Math.sin(this.clock * 10 + x * 2);
            drawPool(cx, cy, 58, 251, 146, 60, p);
          } else if (biome === 'cyber') {
            const p = 0.12 + 0.05 * Math.sin(this.clock * 4 + x + y);
            drawPool(cx, cy, 44, 56, 189, 248, p);
          }
        }
      }
    }

    ctx.restore();
  }

  private renderTerrain(ctx: CanvasRenderingContext2D, snap: WorldSnapshot): void {
    const biome: BiomeId = snap.map.biome;

    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        const tile = snap.map.tiles[y][x];
        const px = x * TILE_PX;
        const py = y * TILE_PX;
        const checker = (x + y) % 2 === 0;
        const hash = Math.abs((x * 73856093) ^ (y * 19349663));

        if (biome === 'training') {
          if (tile === 'floor') {
            ctx.fillStyle = checker ? '#5D4B3A' : '#534334';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            // Subtle warm stone speckles and worn grass tufts
            ctx.fillStyle = '#47382A';
            ctx.fillRect(px, py + 31, TILE_PX, 1);
            ctx.fillRect(px + 31, py, 1, TILE_PX);
            if ((hash % 3) === 0) {
              ctx.fillStyle = '#6D5844';
              ctx.fillRect(px + 4, py + 11, 7, 2);
              ctx.fillRect(px + 19, py + 22, 6, 2);
            }
            if ((hash % 5) === 1) {
              ctx.fillStyle = '#4C6B3C';
              ctx.fillRect(px + 22, py + 7, 2, 4);
              ctx.fillRect(px + 25, py + 9, 2, 2);
            }
          } else if (tile === 'path') {
            ctx.fillStyle = '#6B5642';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            // Multi-stone beveled courtyard flagstones
            ctx.fillStyle = '#8F765B';
            ctx.fillRect(px + 1, py + 1, 14, 14);
            ctx.fillRect(px + 17, py + 1, 14, 14);
            ctx.fillRect(px + 1, py + 17, 14, 14);
            ctx.fillRect(px + 17, py + 17, 14, 14);
            ctx.fillStyle = '#A88E70';
            ctx.fillRect(px + 2, py + 2, 12, 3);
            ctx.fillRect(px + 18, py + 2, 12, 3);
            ctx.fillRect(px + 2, py + 18, 12, 3);
            ctx.fillRect(px + 18, py + 18, 12, 3);
            ctx.fillStyle = '#7A634C';
            ctx.fillRect(px + 2, py + 12, 12, 2);
            ctx.fillRect(px + 18, py + 28, 12, 2);
          } else if (tile === 'goal') {
            ctx.fillStyle = '#7C654D';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            const pulse = Math.sin(this.clock * 5) > 0 ? '#F59E0B' : '#FDE047';
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(px + 2, py + 2, 28, 28);
            ctx.fillStyle = pulse;
            ctx.fillRect(px + 4, py + 4, 24, 24);
            ctx.fillStyle = '#1E293B';
            ctx.fillRect(px + 8, py + 8, 16, 16);
            ctx.fillStyle = pulse;
            ctx.fillRect(px + 12, py + 12, 8, 8);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(px + 14, py + 14, 4, 4);
          } else if (tile === 'wall') {
            // Obvious high-contrast 3D bulletproof timber-and-stone bastion wall
            ctx.fillStyle = '#18100A';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#C29568';
            ctx.fillRect(px + 1, py + 1, 30, 15);
            ctx.fillStyle = '#E0B98A';
            ctx.fillRect(px + 2, py + 2, 28, 3);
            ctx.fillStyle = '#6B4932';
            ctx.fillRect(px + 1, py + 16, 30, 14);
            ctx.fillStyle = '#4A3120';
            ctx.fillRect(px + 1, py + 26, 30, 4);
            // Vertical steel-strapped plank seams & rivets
            ctx.fillStyle = '#2B1B11';
            ctx.fillRect(px + 10, py + 16, 2, 14);
            ctx.fillRect(px + 21, py + 16, 2, 14);
            ctx.fillStyle = '#94A3B8';
            ctx.fillRect(px + 3, py + 18, 2, 2);
            ctx.fillRect(px + 27, py + 18, 2, 2);
            if (x > 0 && x < GRID_WIDTH - 1 && y > 0 && y < GRID_HEIGHT - 1 && (hash & 1) === 0) {
              const wave = Math.round(Math.sin(this.clock * 5 + x) * 1.5);
              ctx.fillStyle = '#F59E0B';
              ctx.fillRect(px + 13, py + 4, 2, 13);
              ctx.fillStyle = '#DC2626';
              ctx.fillRect(px + 15, py + 4 + wave, 9, 6);
              ctx.fillStyle = '#FDE047';
              ctx.fillRect(px + 17, py + 6 + wave, 3, 2);
            }
          }
        } else if (biome === 'village') {
          if (tile === 'floor') {
            ctx.fillStyle = checker ? '#2E7543' : '#28683C';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            // Subtle pixel grass texture
            ctx.fillStyle = '#205630';
            ctx.fillRect(px + 3, py + 29, 26, 2);
            const sway = Math.round(Math.sin(this.clock * 2.6 + x * 0.7 + y * 0.5) * 1.2);
            if ((hash % 3) === 0) {
              ctx.fillStyle = '#48A25C';
              ctx.fillRect(px + 6 + sway, py + 6, 2, 6);
              ctx.fillRect(px + 9 + sway, py + 8, 2, 4);
              ctx.fillStyle = '#6BCB77';
              ctx.fillRect(px + 6 + sway, py + 6, 2, 2);
            }
            if ((hash % 6) === 1) {
              ctx.fillStyle = '#3F9153';
              ctx.fillRect(px + 21 + sway, py + 18, 2, 5);
              ctx.fillRect(px + 24 + sway, py + 20, 2, 3);
            }
            if ((hash % 11) === 3) {
              ctx.fillStyle = '#3F9153';
              ctx.fillRect(px + 15, py + 16, 2, 4);
              ctx.fillStyle = (hash & 1) === 0 ? '#FDE047' : '#FBCFE8';
              ctx.fillRect(px + 14 + sway, py + 12, 4, 4);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(px + 15 + sway, py + 13, 2, 2);
            }
          } else if (tile === 'path') {
            ctx.fillStyle = '#63503A';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#9E8464';
            ctx.fillRect(px + 1, py + 1, 13, 13);
            ctx.fillRect(px + 16, py + 2, 14, 11);
            ctx.fillRect(px + 2, py + 16, 12, 13);
            ctx.fillRect(px + 16, py + 16, 14, 14);
            ctx.fillStyle = '#B89E7C';
            ctx.fillRect(px + 2, py + 2, 10, 3);
            ctx.fillRect(px + 17, py + 3, 11, 2);
            ctx.fillRect(px + 17, py + 17, 11, 3);
            ctx.fillStyle = '#4B7D48';
            if ((hash & 1) === 0) ctx.fillRect(px + 14, py + 14, 3, 3);
          } else if (tile === 'wall') {
            // Obvious high-contrast 3D stone-and-timber village cover wall
            ctx.fillStyle = '#0F1A14';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#B89578';
            ctx.fillRect(px + 1, py + 1, 30, 15);
            ctx.fillStyle = '#DBC0A7';
            ctx.fillRect(px + 2, py + 2, 28, 3);
            ctx.fillStyle = '#5C4030';
            ctx.fillRect(px + 1, py + 16, 30, 14);
            ctx.fillStyle = '#3A261B';
            ctx.fillRect(px + 1, py + 27, 30, 3);
            // Crisp dressed-stone brick courses
            ctx.fillStyle = '#7A5742';
            ctx.fillRect(px + 3, py + 18, 12, 5);
            ctx.fillRect(px + 17, py + 18, 12, 5);
            ctx.fillRect(px + 9, py + 24, 14, 4);
            if (x > 0 && x < GRID_WIDTH - 1 && y > 0 && y < GRID_HEIGHT - 1 && (hash & 1) === 0) {
              ctx.fillStyle = '#1C1410';
              ctx.fillRect(px + 12, py + 7, 8, 9);
              ctx.fillStyle = '#F59E0B';
              ctx.fillRect(px + 13, py + 8, 6, 7);
              ctx.fillStyle = '#FEF08A';
              ctx.fillRect(px + 14, py + 10, 4, 4);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(px + 15, py + 11, 2, 2);
            }
          } else if (tile === 'water') {
            ctx.fillStyle = '#075985';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#0284C7';
            ctx.fillRect(px + 1, py + 2, 30, 28);
            // Shoreline foam edge
            if (y > 0 && snap.map.tiles[y - 1][x] !== 'water') {
              ctx.fillStyle = '#BAE6FD';
              ctx.fillRect(px, py, TILE_PX, 2);
            }
            const ws = Math.round(Math.sin(this.clock * 3 + x) * 3);
            ctx.fillStyle = '#38BDF8';
            ctx.fillRect(px + 4 + ws, py + 9, 13, 2);
            ctx.fillRect(px + 12 - ws, py + 19, 14, 2);
            ctx.fillStyle = '#E0F2FE';
            ctx.fillRect(px + 7 + ws, py + 9, 4, 1);
            ctx.fillRect(px + 16 - ws, py + 25, 6, 1);
          }
        } else if (biome === 'dungeon') {
          if (tile === 'floor') {
            ctx.fillStyle = checker ? '#25293A' : '#1F2332';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#171A26';
            ctx.fillRect(px, py + 30, TILE_PX, 2);
            ctx.fillRect(px + 30, py, 2, TILE_PX);
            ctx.fillStyle = '#2F3448';
            ctx.fillRect(px + 2, py + 2, 26, 2);
            if ((hash % 7) === 2) {
              ctx.fillStyle = '#365314';
              ctx.fillRect(px + 7, py + 11, 7, 3);
              ctx.fillStyle = '#65A30D';
              ctx.fillRect(px + 9, py + 10, 3, 2);
            }
            if ((hash % 13) === 5) {
              const rp = 0.28 + 0.2 * Math.sin(this.clock * 3 + x + y);
              ctx.fillStyle = `rgba(192, 132, 252, ${rp})`;
              ctx.fillRect(px + 11, py + 14, 10, 2);
              ctx.fillRect(px + 15, py + 10, 2, 10);
            }
          } else if (tile === 'path') {
            ctx.fillStyle = '#2A2F42';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#474D68';
            ctx.fillRect(px + 2, py + 2, 28, 28);
            ctx.fillStyle = '#5D6586';
            ctx.fillRect(px + 4, py + 4, 24, 3);
            ctx.fillStyle = '#3A3F57';
            ctx.fillRect(px + 15, py + 4, 2, 24);
          } else if (tile === 'wall') {
            // Obvious high-contrast 3D reinforced dungeon stone block
            ctx.fillStyle = '#080A12';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#6E7B9E';
            ctx.fillRect(px + 1, py + 1, 30, 15);
            ctx.fillStyle = '#9AA7C8';
            ctx.fillRect(px + 2, py + 2, 28, 3);
            ctx.fillStyle = '#343C54';
            ctx.fillRect(px + 1, py + 16, 30, 14);
            ctx.fillStyle = '#4B5575';
            ctx.fillRect(px + 3, py + 18, 12, 5);
            ctx.fillRect(px + 17, py + 18, 12, 5);
            ctx.fillRect(px + 9, py + 24, 14, 4);
            if (x > 0 && x < GRID_WIDTH - 1 && y > 0 && y < GRID_HEIGHT - 1) {
              const f = Math.sin(this.clock * 11 + x * 2);
              ctx.fillStyle = '#78350F';
              ctx.fillRect(px + 15, py + 14, 2, 8);
              ctx.fillStyle = f > 0 ? '#F59E0B' : '#EA580C';
              ctx.fillRect(px + 12, py + 7, 8, 7);
              ctx.fillStyle = '#FEF08A';
              ctx.fillRect(px + 14, py + 9, 4, 4);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(px + 15, py + 10, 2, 2);
            }
          } else if (tile === 'hazard') {
            ctx.fillStyle = '#1E1B24';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            const pulse = Math.sin(this.clock * 5 + x);
            ctx.fillStyle = '#991B1B';
            ctx.fillRect(px + 1, py + 1, 30, 30);
            ctx.fillStyle = pulse > 0 ? '#EA580C' : '#DC2626';
            ctx.fillRect(px + 3, py + 3, 26, 26);
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(px + 7 + Math.round(pulse * 2), py + 9, 6, 4);
            ctx.fillRect(px + 18 - Math.round(pulse * 2), py + 19, 6, 4);
            ctx.fillStyle = '#FEF08A';
            ctx.fillRect(px + 9 + Math.round(pulse * 2), py + 10, 2, 2);
          }
        } else {
          // Cyber Grid Lab — recessed steel grates & glowing data conduits
          if (tile === 'floor') {
            ctx.fillStyle = checker ? '#0D1526' : '#111C31';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#1A2742';
            ctx.fillRect(px + 2, py + 2, 28, 1);
            if ((hash % 4) === 0) {
              ctx.fillStyle = '#192640';
              ctx.fillRect(px + 5, py + 5, 22, 22);
              ctx.fillStyle = '#0C1424';
              ctx.fillRect(px + 8, py + 8, 16, 16);
              ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
              ctx.fillRect(px + 14, py + 14, 4, 4);
            }
          } else if (tile === 'path') {
            ctx.fillStyle = '#12223D';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            const pulseX = Math.floor((this.clock * 28 + x * 7) % TILE_PX);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
            ctx.fillRect(px + 14, py, 4, TILE_PX);
            ctx.fillRect(px, py + 14, TILE_PX, 4);
            ctx.fillStyle = '#7DD3FC';
            ctx.fillRect(px + pulseX, py + 14, 6, 4);
          } else if (tile === 'wall') {
            // Obvious high-contrast 3D armored steel bulkhead wall
            ctx.fillStyle = '#020617';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = '#526580';
            ctx.fillRect(px + 1, py + 1, 30, 15);
            ctx.fillStyle = '#7D92B0';
            ctx.fillRect(px + 2, py + 2, 28, 3);
            ctx.fillStyle = Math.sin(this.clock * 4 + x) > 0 ? '#38BDF8' : '#0EA5E9';
            ctx.fillRect(px + 2, py + 15, 28, 2);
            ctx.fillStyle = '#1E293B';
            ctx.fillRect(px + 1, py + 17, 30, 13);
            // Corner armor rivets + server LEDs
            ctx.fillStyle = '#94A3B8';
            ctx.fillRect(px + 3, py + 19, 2, 2);
            ctx.fillRect(px + 27, py + 19, 2, 2);
            ctx.fillStyle = Math.sin(this.clock * 6 + x + y) > 0 ? '#22C55E' : '#14532D';
            ctx.fillRect(px + 6, py + 23, 4, 3);
            ctx.fillStyle = Math.sin(this.clock * 5 + x * 2) > 0.2 ? '#F43F5E' : '#4C0519';
            ctx.fillRect(px + 14, py + 23, 4, 3);
            ctx.fillStyle = Math.sin(this.clock * 7 + y) > 0 ? '#38BDF8' : '#0C4A6E';
            ctx.fillRect(px + 22, py + 23, 4, 3);
          } else if (tile === 'hazard') {
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
            ctx.fillStyle = Math.sin(this.clock * 8) > 0 ? '#E11D48' : '#F43F5E';
            ctx.fillRect(px + 2, py + 2, 28, 28);
            ctx.fillStyle = '#FFE4E6';
            const barY = 6 + (Math.floor(this.clock * 20) % 16);
            ctx.fillRect(px + 5, py + barY, 22, 3);
          }
        }

        // Exposed-edge thick dark border around every wall tile so bulletproof cover pops off the floor immediately
        if (tile === 'wall') {
          ctx.fillStyle = biome === 'cyber' ? '#0F172A' : '#09090B';
          const upWall = y > 0 && snap.map.tiles[y - 1][x] === 'wall';
          const downWall = y < GRID_HEIGHT - 1 && snap.map.tiles[y + 1][x] === 'wall';
          const leftWall = x > 0 && snap.map.tiles[y][x - 1] === 'wall';
          const rightWall = x < GRID_WIDTH - 1 && snap.map.tiles[y][x + 1] === 'wall';
          if (!upWall) {
            ctx.fillRect(px, py, TILE_PX, 2);
            ctx.fillStyle = biome === 'cyber' ? 'rgba(125,211,252,0.55)' : 'rgba(255,255,255,0.28)';
            ctx.fillRect(px + (leftWall ? 0 : 2), py + 2, TILE_PX - (leftWall ? 0 : 2) - (rightWall ? 0 : 2), 1);
            ctx.fillStyle = biome === 'cyber' ? '#0F172A' : '#09090B';
          }
          if (!downWall) ctx.fillRect(px, py + TILE_PX - 2, TILE_PX, 2);
          if (!leftWall) ctx.fillRect(px, py, 2, TILE_PX);
          if (!rightWall) ctx.fillRect(px + TILE_PX - 2, py, 2, TILE_PX);
        }

        // Deep multi-step cast drop shadow below every wall onto the floor directly south
        if (tile !== 'wall' && y > 0 && snap.map.tiles[y - 1][x] === 'wall') {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
          ctx.fillRect(px, py, TILE_PX, 6);
          ctx.fillStyle = 'rgba(2, 6, 23, 0.22)';
          ctx.fillRect(px, py + 6, TILE_PX, 6);
        }
      }
    }

    // Gentle drifting sunlight / atmospheric beam across the arena
    const bandX = ((this.clock * 16) % (CANVAS_W + 220)) - 110;
    ctx.save();
    ctx.fillStyle =
      biome === 'village'
        ? 'rgba(254, 240, 138, 0.05)'
        : biome === 'cyber'
        ? 'rgba(56, 189, 248, 0.045)'
        : 'rgba(251, 146, 60, 0.035)';
    ctx.beginPath();
    ctx.moveTo(bandX, 0);
    ctx.lineTo(bandX + 80, 0);
    ctx.lineTo(bandX - 28, CANVAS_H);
    ctx.lineTo(bandX - 108, CANVAS_H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawMatrix(
    ctx: CanvasRenderingContext2D,
    matrix: string[],
    palette: Record<string, string>,
    px: number,
    py: number,
    flashWhite = false
  ): void {
    const cell = 2;
    for (let r = 0; r < matrix.length; r++) {
      const row = matrix[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        ctx.fillStyle = flashWhite ? '#FFFFFF' : palette[ch] ?? '#FFFFFF';
        ctx.fillRect(Math.round(px + c * cell), Math.round(py + r * cell), cell, cell);
      }
    }
  }

  private renderPickup(
    ctx: CanvasRenderingContext2D,
    tx: number,
    ty: number,
    kind: 'heal' | 'weapon'
  ): void {
    const bob = Math.round(Math.sin(this.clock * 4 + tx) * 2);
    const px = tx * TILE_PX;
    const py = ty * TILE_PX + bob;

    if (kind === 'heal') {
      // Glowing pixel health potion
      const glow = 0.2 + 0.1 * Math.sin(this.clock * 5 + tx);
      ctx.fillStyle = `rgba(16, 185, 129, ${glow})`;
      ctx.fillRect(px + 6, py + 6, 20, 20);
      ctx.fillStyle = '#090D13';
      ctx.fillRect(px + 12, py + 6, 8, 5);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(px + 13, py + 7, 6, 4);
      ctx.fillStyle = '#090D13';
      ctx.fillRect(px + 9, py + 10, 14, 15);
      ctx.fillStyle = '#10B981';
      ctx.fillRect(px + 10, py + 11, 12, 13);
      ctx.fillStyle = '#6EE7B7';
      ctx.fillRect(px + 12, py + 13, 3, 7);
    } else {
      // Sparkling golden weapon chest!
      const glow = 0.22 + 0.14 * Math.sin(this.clock * 6 + tx);
      ctx.fillStyle = `rgba(250, 204, 21, ${glow})`;
      ctx.fillRect(px + 2, py + 4, 28, 24);
      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(px + 5, ty * TILE_PX + 26, 22, 4);
      // Dark outline
      ctx.fillStyle = '#090D13';
      ctx.fillRect(px + 4, py + 8, 24, 18);
      // Chest wood body + lid
      ctx.fillStyle = '#78350F';
      ctx.fillRect(px + 5, py + 9, 22, 16);
      ctx.fillStyle = '#B45309';
      ctx.fillRect(px + 6, py + 10, 20, 6);
      // Golden metal bands & latch
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(px + 5, py + 14, 22, 3);
      ctx.fillRect(px + 5, py + 9, 3, 16);
      ctx.fillRect(px + 24, py + 9, 3, 16);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(px + 14, py + 12, 4, 7);
      // Twinkling star glint
      if (Math.sin(this.clock * 8 + tx * 2) > 0.25) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(px + 23, py + 4, 2, 6);
        ctx.fillRect(px + 21, py + 6, 6, 2);
      }
    }
  }

  private renderHero(ctx: CanvasRenderingContext2D, snap: WorldSnapshot): void {
    const bob = Math.round(Math.sin(this.clock * 5) * 1);
    const px = Math.round(this.renderHeroPos.x * TILE_PX + this.heroLungeOffset.x);
    const py = Math.round(
      this.renderHeroPos.y * TILE_PX + bob - this.heroHopHeight + this.heroLungeOffset.y
    );

    // Ground shadow (scales subtly with hop height)
    const shadowShrink = Math.round(this.heroHopHeight * 0.8);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fillRect(
      Math.round(this.renderHeroPos.x * TILE_PX) + 6 + shadowShrink,
      Math.round(this.renderHeroPos.y * TILE_PX) + 27,
      Math.max(8, 20 - shadowShrink * 2),
      4
    );

    this.drawMatrix(
      ctx,
      this.heroProfile.spriteMatrix ?? HERO_SPRITE,
      { ...HERO_PALETTE, ...this.heroProfile.palette },
      px,
      py,
      this.heroHitFlash > 0
    );

    // Equipped weapon in hero hand
    const wKey = snap.hero.equippedWeapon;
    const spec = WEAPON_CATALOG[wKey] ?? WEAPON_CATALOG.fists;
    if (wKey !== 'fists') {
      const facingLeft = snap.hero.facing === 'left';
      const handX = facingLeft ? px + 1 : px + 24;
      const handY = py + 10;
      if (spec.category === 'gun') {
        const gunX = facingLeft ? px - 5 : px + 22;
        ctx.fillStyle = '#020617';
        ctx.fillRect(gunX - 1, handY + 1, 14, 6);
        ctx.fillStyle = '#475569';
        ctx.fillRect(gunX, handY + 2, 12, 4);
        ctx.fillStyle = spec.accentColor;
        ctx.fillRect(facingLeft ? gunX : gunX + 8, handY + 2, 4, 2);
        ctx.fillStyle = '#78350F';
        ctx.fillRect(facingLeft ? gunX + 7 : gunX + 1, handY + 5, 3, 4);
      } else if (spec.kind === 'ranged') {
        ctx.fillStyle = '#451A03';
        ctx.fillRect(handX - 1, handY - 3, 5, 16);
        ctx.fillStyle = '#B45309';
        ctx.fillRect(handX, handY - 2, 3, 14);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(handX + (facingLeft ? 3 : -2), handY, 1, 10);
        ctx.fillStyle = spec.accentColor;
        ctx.fillRect(handX - 2, handY + 4, 9, 2);
      } else {
        ctx.fillStyle = '#020617';
        ctx.fillRect(handX, handY - 8, 5, 16);
        ctx.fillStyle = spec.accentColor;
        ctx.fillRect(handX + 1, handY - 7, 3, 14);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(handX + 1, handY - 6, 1, 11);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(handX - 1, handY + 6, 7, 2);
      }
    }

    // Clean unoutlined hero name directly above Bassam (no box, no text outline)
    const displayName = this.heroProfile.name || 'Bassam';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7DD3FC';
    ctx.fillText(displayName, Math.round(px + 16), Math.round(this.renderHeroPos.y * TILE_PX) - 4);
  }

  private renderEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyState, _snap: WorldSnapshot): void {
    const pos = this.renderEnemyPos.get(enemy.handle) ?? { x: enemy.x, y: enemy.y };
    const lunge = this.enemyLungeOffsets.get(enemy.handle) ?? { x: 0, y: 0 };
    const bob = Math.round(Math.sin(this.clock * 4 + enemy.x) * 1);
    const px = Math.round(pos.x * TILE_PX + lunge.x);
    const py = Math.round(pos.y * TILE_PX + bob + lunge.y);
    const flash = this.enemyHitFlash.has(enemy.handle);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.fillRect(Math.round(pos.x * TILE_PX) + 6, Math.round(pos.y * TILE_PX) + 27, 20, 4);

    this.drawMatrix(
      ctx,
      SPRITE_MATRICES[enemy.archetype],
      SPRITE_PALETTES[enemy.archetype],
      px,
      py,
      flash
    );

    // Clean unoutlined real enemy name + index (no dark box, no stroke outline)
    const barW = 40;
    const barX = Math.round(px + 16 - barW / 2);
    const barY = Math.round(pos.y * TILE_PX) - 5;

    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`${enemy.name} [${enemy.index}]`, px + 16, barY - 3);

    ctx.fillStyle = '#070A10';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(barX, barY, barW, 4);
    const hpRatio = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = hpRatio > 0.5 ? '#EF4444' : '#F59E0B';
    ctx.fillRect(barX, barY, Math.round(barW * hpRatio), 4);
    ctx.fillStyle = hpRatio > 0.5 ? '#FCA5A5' : '#FDE68A';
    ctx.fillRect(barX, barY, Math.round(barW * hpRatio), 1);
  }

  private renderSlashArc(ctx: CanvasRenderingContext2D, slash: SlashArc): void {
    const progress = slash.life / slash.maxLife;
    ctx.save();

    const dirAngles: Record<Direction, number> = {
      right: 0,
      down: Math.PI / 2,
      left: Math.PI,
      up: -Math.PI / 2,
    };
    const base = dirAngles[slash.dir];
    const sweepStart = base - 1.15;
    const sweepEnd = base - 1.15 + 2.3 * Math.min(1, progress * 1.6);

    // Outer colored crescent glow
    ctx.globalAlpha = Math.max(0, (1 - progress) * 0.7);
    ctx.strokeStyle = slash.color;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(slash.x, slash.y, 26, sweepStart, sweepEnd);
    ctx.stroke();

    // Inner razor-white steel core
    ctx.globalAlpha = Math.max(0, 1 - progress);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(slash.x, slash.y, 25, sweepStart + 0.12, sweepEnd);
    ctx.stroke();

    ctx.restore();
  }

  private renderProjectile(ctx: CanvasRenderingContext2D, proj: ActiveProjectile): void {
    const t = proj.progress;
    const isFlat =
      proj.style === 'enemy_bolt' ||
      proj.style === 'bullet' ||
      proj.style === 'laser_beam' ||
      proj.style === 'plasma_round';
    const arcLift = isFlat ? 0 : Math.sin(t * Math.PI) * 10;
    const x = proj.fromX + (proj.toX - proj.fromX) * t;
    const y = proj.fromY + (proj.toY - proj.fromY) * t - arcLift;
    const prevT = Math.max(0, t - (proj.style === 'laser_beam' ? 0.25 : 0.1));
    const prevLift = isFlat ? 0 : Math.sin(prevT * Math.PI) * 10;
    const prevX = proj.fromX + (proj.toX - proj.fromX) * prevT;
    const prevY = proj.fromY + (proj.toY - proj.fromY) * prevT - prevLift;
    const ang = Math.atan2(y - prevY, x - prevX);

    // Soft glowing ribbon trail behind projectile
    ctx.save();
    ctx.globalAlpha = proj.style === 'laser_beam' ? 0.85 : 0.5;
    ctx.strokeStyle =
      proj.style === 'enemy_bolt' || proj.style === 'laser_beam'
        ? '#F43F5E'
        : proj.style === 'plasma_bolt' || proj.style === 'plasma_round'
        ? '#22D3EE'
        : proj.style === 'bullet'
        ? '#FDE047'
        : proj.style === 'fire_arrow'
        ? '#FB923C'
        : '#BEF264';
    ctx.lineWidth =
      proj.style === 'laser_beam' ? 5 : proj.style === 'plasma_bolt' || proj.style === 'plasma_round' ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(prevX, prevY);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(ang);

    if (proj.style === 'enemy_bolt') {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-7, -2, 14, 4);
      ctx.fillStyle = '#FEE2E2';
      ctx.fillRect(2, -1, 4, 2);
    } else if (proj.style === 'bullet') {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.fillRect(-10, -3, 18, 6);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-6, -1, 11, 3);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(2, -1, 4, 2);
    } else if (proj.style === 'laser_beam') {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.4)';
      ctx.fillRect(-16, -4, 30, 8);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(-12, -2, 24, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-8, -1, 18, 2);
    } else if (proj.style === 'plasma_bolt' || proj.style === 'plasma_round') {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.38)';
      ctx.fillRect(-12, -4, 22, 8);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(-9, -2, 18, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-3, -1, 9, 2);
    } else {
      ctx.fillStyle = proj.style === 'fire_arrow' ? '#FB923C' : '#D97706';
      ctx.fillRect(-8, -1, 14, 2);
      ctx.fillStyle = proj.style === 'fire_arrow' ? '#FEF08A' : '#E2E8F0';
      ctx.fillRect(4, -3, 4, 6);
      ctx.fillStyle = proj.style === 'fire_arrow' ? '#EF4444' : '#84CC16';
      ctx.fillRect(-9, -2, 3, 4);
    }

    ctx.restore();
  }
}
