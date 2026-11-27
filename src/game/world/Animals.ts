/**
 * Tiere der lebendigen Welt: Hunde (an der Leine), Katzen, Vögel/Tauben, Enten, Eichhörnchen, Schmetterlinge,
 * Kaninchen und Glühwürmchen. Einfache Zustandsautomaten, reagieren auf den Spieler, gecullt ausserhalb der Sicht.
 */
import Phaser from 'phaser';
import type { MapDef } from '../../data/maps';
import { OBJECT_MAP } from '../../data/objects';
import { CAT_NAMES, DOG_NAMES, MAP_POIS } from '../../data/ambient';
import type { Facing } from '../../types/game';
import { creatureAnimKey, creatureTextureKey } from '../textures';
import { CREATURE_MAP } from '../art/creatureSpec';
import { DEPTH } from '../systems/MapBuilder';
import type { NavGrid, Point } from './NavGrid';
import type { DynamicTarget } from './LivingWorld';

export interface AnimalCtx {
  scene: Phaser.Scene;
  grid: NavGrid;
  map: MapDef;
  rand: () => number;
  /** Spielerposition (Fuss) und ob er läuft/rennt. */
  player: { x: number; y: number; moving: boolean; jogging: boolean };
  hour: number;
  view: Phaser.Geom.Rectangle;
  reduce: boolean;
  onPet: (name: string) => void;
}

const DIRS: Facing[] = ['down', 'left', 'right', 'up'];
const dirOf = (dx: number, dy: number): Facing => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
const inView = (v: Phaser.Geom.Rectangle, x: number, y: number, m = 48) => x > v.x - m && x < v.right + m && y > v.y - m && y < v.bottom + m;

function makeSprite(scene: Phaser.Scene, id: string, x: number, y: number) {
  const spec = CREATURE_MAP[id];
  const s = scene.add.sprite(Math.round(x), Math.round(y), creatureTextureKey(id), 0);
  s.setOrigin(0.5, spec ? spec.footY / spec.h : 1);
  return s;
}

function playAnim(s: Phaser.GameObjects.Sprite, id: string, anim: string) {
  const key = creatureAnimKey(id, anim);
  if (s.anims.currentAnim?.key !== key && s.scene.anims.exists(key)) s.play(key, true);
}

// ───────────────────────────── Hund ─────────────────────────────

/** Etwas mit Position und Blickrichtung, dem ein Hund folgen kann. */
export interface DogOwner {
  x: number;
  y: number;
  facing: Facing;
  agent: { dirX: number; dirY: number; speed: number };
}

export class Dog {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly name: string;
  readonly id: string;
  owner: DogOwner | null;
  x: number;
  y: number;
  private facing: Facing = 'down';
  private leash: Phaser.GameObjects.Graphics;
  private curiousUntil = 0;
  private wagUntil = 0;
  private nextCurious = 0;
  done = false;

  constructor(scene: Phaser.Scene, kind: string, owner: DogOwner, name: string, uid: string) {
    this.id = uid;
    this.name = name;
    this.owner = owner;
    this.x = owner.x + 14;
    this.y = owner.y + 2;
    this.sprite = makeSprite(scene, kind, this.x, this.y);
    this.leash = scene.add.graphics();
    this.kind = kind;
  }
  private kind: string;

  update(time: number, dt: number, ctx: AnimalCtx) {
    const o = this.owner;
    if (!o) return;
    const p = ctx.player;
    const dpx = p.x - this.x;
    const dpy = p.y - this.y;
    const dPlayer = Math.hypot(dpx, dpy);
    // Neugier: läuft an der langen Leine zum Spieler, wenn er stillsteht
    if (time > this.nextCurious && dPlayer < 90 && !p.moving && Math.hypot(o.x - p.x, o.y - p.y) < 110) {
      this.curiousUntil = time + 2500 + ctx.rand() * 2000;
      this.nextCurious = time + 12000 + ctx.rand() * 10000;
    }
    let tx: number;
    let ty: number;
    let leashLen = 26;
    if (time < this.curiousUntil) {
      tx = p.x - Math.sign(dpx || 1) * 14;
      ty = p.y + 2;
      leashLen = 64;
    } else {
      tx = o.x - o.agent.dirX * 16 + (o.facing === 'left' ? 10 : -10) * (o.agent.dirX === 0 ? 0 : 1) + 12;
      ty = o.y - o.agent.dirY * 16 + 3;
    }
    // Leine begrenzen
    const lox = tx - o.x;
    const loy = ty - o.y;
    const ll = Math.hypot(lox, loy);
    if (ll > leashLen) {
      tx = o.x + (lox / ll) * leashLen;
      ty = o.y + (loy / ll) * leashLen;
    }
    if (!ctx.grid.isWalkableAt(tx, ty)) {
      tx = o.x + 10;
      ty = o.y + 3;
    }
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d > 3) {
      const sp = Math.min(d, ((Math.max(o.agent.speed, 40) * 1.35 + d * 0.8) * dt) / 1000);
      this.x += (dx / d) * sp;
      this.y += (dy / d) * sp;
      this.facing = dirOf(dx, dy);
      playAnim(this.sprite, this.kind, `walk_${this.facing}`);
    } else if (time < this.curiousUntil || time < this.wagUntil) {
      playAnim(this.sprite, this.kind, 'wag');
    } else if (o.agent.dirX === 0 && o.agent.dirY === 0) {
      playAnim(this.sprite, this.kind, 'sit');
    } else playAnim(this.sprite, this.kind, `idle_${this.facing}`);
    this.sprite.setPosition(Math.round(this.x), Math.round(this.y)).setDepth(this.y);
    // Leine
    const g = this.leash;
    g.clear();
    const vis = inView(ctx.view, this.x, this.y);
    this.sprite.setVisible(vis);
    if (vis) {
      g.lineStyle(1, 0x3b2f3a, 0.85);
      const hx = o.x + (o.facing === 'left' ? -6 : 6);
      const hy = o.y - 17;
      const cx = this.x;
      const cy = this.y - 9;
      const sag = Math.max(0, leashLen - Math.hypot(cx - hx, cy - hy)) * 0.35 + 3;
      g.beginPath();
      g.moveTo(hx, hy);
      const mx = (hx + cx) / 2;
      const my = (hy + cy) / 2 + sag;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const qx = (1 - t) * (1 - t) * hx + 2 * (1 - t) * t * mx + t * t * cx;
        const qy = (1 - t) * (1 - t) * hy + 2 * (1 - t) * t * my + t * t * cy;
        g.lineTo(qx, qy);
      }
      g.strokePath();
      g.setDepth(Math.max(this.y, o.y) + 0.6);
    }
  }

  target(ctx: AnimalCtx): DynamicTarget | null {
    const p = ctx.player;
    if (Math.hypot(p.x - this.x, p.y - this.y) > 40) return null;
    return {
      id: this.id,
      label: this.name,
      verb: 'Streicheln',
      rect: { x: this.x - 12, y: this.y - 18, w: 24, h: 22 },
      anchorX: this.x,
      anchorY: this.y - 22,
      onInteract: () => {
        this.wagUntil = performance.now() + 2500;
        ctx.onPet(this.name);
        burst(ctx.scene, 'wb_wuff', this.x, this.y - 26);
        heart(ctx.scene, this.x, this.y - 18);
      },
    };
  }

  destroy() {
    this.done = true;
    this.sprite.destroy();
    this.leash.destroy();
  }
}

/** Kleine Sprechblase/Herz über einem Tier (selbstzerstörend). */
export function burst(scene: Phaser.Scene, key: string, x: number, y: number) {
  if (!scene.textures.exists(key)) return;
  const img = scene.add.image(Math.round(x), Math.round(y), key).setOrigin(0.3, 1).setDepth(DEPTH.indicator - 1).setAlpha(0);
  scene.tweens.add({ targets: img, alpha: 1, y: y - 4, duration: 160 });
  scene.tweens.add({ targets: img, alpha: 0, delay: 1300, duration: 300, onComplete: () => img.destroy() });
}

function heart(scene: Phaser.Scene, x: number, y: number) {
  const key = creatureTextureKey('fx_heart');
  if (!scene.textures.exists(key)) return;
  for (let i = 0; i < 3; i++) {
    const h = scene.add.image(x + (i - 1) * 7, y, key, 0).setDepth(DEPTH.indicator - 1);
    scene.tweens.add({ targets: h, y: y - 18 - i * 4, alpha: 0, delay: i * 120, duration: 900, onComplete: () => h.destroy() });
  }
}

// ───────────────────────────── Generische Kleintiere ─────────────────────────────

type CritterKind = 'cat' | 'bird' | 'duck' | 'squirrel' | 'butterfly' | 'rabbit' | 'firefly';

interface Critter {
  kind: CritterKind;
  sheet: string;
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  x: number;
  y: number;
  state: string;
  t: number;
  tx: number;
  ty: number;
  home: Point;
  phase: number;
  facing: Facing;
  name: string;
  extra: number;
  depthBoost: number;
  hidden: boolean;
}

export class AnimalSystem {
  private ctxRef: AnimalCtx;
  private critters: Critter[] = [];
  readonly dogs: Dog[] = [];
  private perches: { x: number; y: number; depth: number }[] = [];
  private groundSpots: Point[] = [];
  private waterCells: Point[] = [];
  private trees: Point[] = [];
  private flowers: Point[] = [];
  private catSpots: Point[] = [];
  private lastQuack = 0;
  private dogSeq = 0;

  constructor(ctx: AnimalCtx, counts: { scale: number }) {
    this.ctxRef = ctx;
    this.collectSpots();
    const s = counts.scale;
    const id = ctx.map.id;
    const outdoor = ctx.map.outdoor;
    if (!outdoor) return;
    const n = (v: number) => Math.max(0, Math.round(v * s));
    for (let i = 0; i < n(id === 'town' ? 7 : 6); i++) this.spawnBird(i % 3 === 0 ? 'pigeon' : 'bird', true);
    if (id === 'town') for (let i = 0; i < n(4); i++) this.spawnPigeonGround();
    for (let i = 0; i < n(id === 'town' ? 3 : 3); i++) this.spawnDuck();
    if (id === 'town') for (let i = 0; i < n(2); i++) this.spawnCat(i);
    if (id === 'park') {
      for (let i = 0; i < n(3); i++) this.spawnSquirrel();
      for (let i = 0; i < n(3); i++) this.spawnRabbit();
      for (let i = 0; i < n(12); i++) this.spawnFirefly();
    }
    for (let i = 0; i < n(id === 'park' ? 7 : 5); i++) this.spawnButterfly(i);
  }

  private collectSpots() {
    const { map, grid } = this.ctxRef;
    for (const o of map.objects) {
      const def = OBJECT_MAP[o.type];
      if (!def) continue;
      const ox = o.x * 32 + (o.ox ?? 0);
      const oy = o.y * 32 + (o.oy ?? 0);
      const sortY = def.sortY ?? Math.max(def.h, ...def.colliders.map((c) => c.y + c.h));
      const depth = oy + sortY + 2;
      if (o.type.startsWith('tree_')) {
        this.perches.push({ x: ox + 24 + (o.x % 3) * 6, y: oy + 14, depth });
        this.trees.push({ x: ox + 32, y: oy + def.h - 4 });
      } else if (o.type === 'lamp_post') this.perches.push({ x: ox + 16, y: oy + 3, depth });
      else if (o.type === 'fence_h' && (o.x + o.y) % 3 === 0) this.perches.push({ x: ox + 16, y: oy + 13, depth });
      else if (o.type === 'park_bench') {
        this.perches.push({ x: ox + 10 + (o.x % 2) * 40, y: oy + 9, depth });
        this.catSpots.push({ x: ox + 32, y: oy + 40 });
      } else if (o.type.startsWith('house_') || o.type === 'market_building' || o.type === 'gym_building') {
        this.perches.push({ x: ox + def.w * 0.35, y: oy + 22, depth: oy + def.h + 2 });
        this.perches.push({ x: ox + def.w * 0.7, y: oy + 30, depth: oy + def.h + 2 });
        if (def.door) this.catSpots.push({ x: ox + def.door.x + def.door.w + 12, y: oy + def.door.y + def.door.h + 12 });
      } else if (o.type === 'flower_bed' || o.type === 'bush_flower') this.flowers.push({ x: ox + def.w / 2, y: oy + 10 });
    }
    // Wasser- und Platzzellen
    map.ground.forEach((row, ty) => {
      for (let tx = 0; tx < row.length; tx++) {
        const ch = row[tx];
        if (ch === '~') {
          const isEdge = [row[tx - 1], row[tx + 1], map.ground[ty - 1]?.[tx], map.ground[ty + 1]?.[tx]].some((c) => c !== '~');
          if (!isEdge) this.waterCells.push({ x: tx * 32 + 16, y: ty * 32 + 20 });
        } else if ((ch === '+' || ch === ',') && grid.isWalkableAt(tx * 32 + 16, ty * 32 + 20)) {
          if (ch === '+') this.groundSpots.push({ x: tx * 32 + 16, y: ty * 32 + 20 });
          else if (this.flowers.length < 40 && (tx * 7 + ty * 13) % 5 === 0) this.flowers.push({ x: tx * 32 + 16, y: ty * 32 + 16 });
        }
      }
    });
  }

  private base(kind: CritterKind, sheet: string, x: number, y: number, name = ''): Critter {
    const sprite = makeSprite(this.ctxRef.scene, sheet, x, y);
    const c: Critter = { kind, sheet, sprite, x, y, state: 'idle', t: 0, tx: x, ty: y, home: { x, y }, phase: this.ctxRef.rand() * 6.28, facing: 'down', name, extra: 0, depthBoost: 0, hidden: false };
    this.critters.push(c);
    return c;
  }

  // ── Spawner ──
  private spawnBird(sheet: 'bird' | 'pigeon', perched: boolean) {
    if (!this.perches.length) return;
    const p = this.perches[Math.floor(this.ctxRef.rand() * this.perches.length)];
    const c = this.base('bird', sheet, p.x, p.y);
    c.depthBoost = p.depth;
    c.state = perched ? 'perch' : 'gone';
    c.t = 1000 + this.ctxRef.rand() * 4000;
    playAnim(c.sprite as Phaser.GameObjects.Sprite, sheet, 'perch');
    if (this.ctxRef.rand() < 0.5) (c.sprite as Phaser.GameObjects.Sprite).setFlipX(true);
  }

  private spawnPigeonGround() {
    if (!this.groundSpots.length) return;
    const p = this.groundSpots[Math.floor(this.ctxRef.rand() * this.groundSpots.length)];
    const c = this.base('bird', 'pigeon', p.x + (this.ctxRef.rand() - 0.5) * 20, p.y);
    c.state = 'ground';
    c.home = p;
    c.depthBoost = 0;
    playAnim(c.sprite as Phaser.GameObjects.Sprite, 'pigeon', 'peck');
  }

  private spawnDuck() {
    if (!this.waterCells.length) return;
    const p = this.waterCells[Math.floor(this.ctxRef.rand() * this.waterCells.length)];
    const c = this.base('duck', 'duck_swim', p.x, p.y);
    c.state = 'swim';
    c.t = 0;
    playAnim(c.sprite as Phaser.GameObjects.Sprite, 'duck_swim', 'swim_left');
  }

  private spawnCat(i: number) {
    if (!this.catSpots.length) return;
    const p = this.catSpots[(i * 3 + 1) % this.catSpots.length];
    const sheet = i % 2 === 0 ? 'cat_orange' : 'cat_black';
    const c = this.base('cat', sheet, p.x, p.y, CAT_NAMES[(i * 5 + this.ctxRef.map.width) % CAT_NAMES.length]);
    c.state = 'sit';
    c.t = 3000 + this.ctxRef.rand() * 6000;
    playAnim(c.sprite as Phaser.GameObjects.Sprite, sheet, 'sit');
  }

  private spawnSquirrel() {
    if (!this.trees.length) return;
    const p = this.trees[Math.floor(this.ctxRef.rand() * this.trees.length)];
    const c = this.base('squirrel', 'squirrel', p.x + 10, p.y + 6);
    c.state = 'idle';
    c.t = 2000 + this.ctxRef.rand() * 3000;
  }

  private spawnRabbit() {
    const meadows = MAP_POIS[this.ctxRef.map.id].meadows;
    if (!meadows.length) return;
    const m = meadows[Math.floor(this.ctxRef.rand() * meadows.length)];
    const x = (m.x + this.ctxRef.rand() * m.w) * 32;
    const y = (m.y + this.ctxRef.rand() * m.h) * 32 + 16;
    const c = this.base('rabbit', 'rabbit', x, y);
    c.state = 'idle';
    c.t = 2000;
    c.home = { x, y };
  }

  private spawnButterfly(i: number) {
    const spots = this.flowers.length ? this.flowers : this.groundSpots;
    if (!spots.length) return;
    const p = spots[(i * 5 + 3) % spots.length];
    const c = this.base('butterfly', 'butterfly', p.x, p.y - 12);
    c.home = { x: p.x, y: p.y - 10 };
    c.extra = i % 4;
    playAnim(c.sprite as Phaser.GameObjects.Sprite, 'butterfly', ['yellow', 'white', 'blue', 'orange'][c.extra]);
  }

  private spawnFirefly() {
    const r = this.ctxRef.rand;
    const anchor = this.trees.length ? this.trees[Math.floor(r() * this.trees.length)] : { x: 400, y: 400 };
    const c = this.base('firefly', 'fx_firefly', anchor.x + (r() - 0.5) * 80, anchor.y - 20 - r() * 30);
    c.home = { x: c.x, y: c.y };
    c.sprite.setBlendMode(Phaser.BlendModes.ADD);
    c.sprite.setDepth(DEPTH.glow + 2);
    playAnim(c.sprite as Phaser.GameObjects.Sprite, 'fx_firefly', 'glow');
  }

  /** Hund an einen Besitzer hängen. */
  addDog(owner: DogOwner, name?: string): Dog {
    const kinds = ['dog_brown', 'dog_white', 'dog_golden'];
    const r = this.ctxRef.rand;
    const d = new Dog(this.ctxRef.scene, kinds[Math.floor(r() * kinds.length)], owner, name ?? DOG_NAMES[Math.floor(r() * DOG_NAMES.length)], `dog_${this.dogSeq++}`);
    this.dogs.push(d);
    return d;
  }

  removeDog(d: Dog) {
    d.destroy();
    const i = this.dogs.indexOf(d);
    if (i >= 0) this.dogs.splice(i, 1);
  }

  /** Taubenschwarm aufschrecken (zufälliges Ereignis). */
  scatterPigeons() {
    for (const c of this.critters) if (c.kind === 'bird' && c.state === 'ground') this.flyAway(c, c.x + (this.ctxRef.rand() - 0.5) * 40, c.y);
  }

  private flyAway(c: Critter, fromX: number, _fromY?: number) {
    c.state = 'fly';
    const dx = c.x - fromX || 1;
    c.tx = c.x + Math.sign(dx) * (180 + this.ctxRef.rand() * 120);
    c.ty = c.y - 160 - this.ctxRef.rand() * 80;
    c.t = 2600;
    c.depthBoost = DEPTH.overlay - 10;
    (c.sprite as Phaser.GameObjects.Sprite).setFlipX(false);
    playAnim(c.sprite as Phaser.GameObjects.Sprite, c.sheet, dx > 0 ? 'fly_right' : 'fly_left');
  }

  /** Interaktionsziele (Hunde, sitzende Katzen). */
  targets(out: DynamicTarget[]) {
    const ctx = this.ctxRef;
    for (const d of this.dogs) {
      const t = d.target(ctx);
      if (t) out.push(t);
    }
    for (const c of this.critters) {
      if (c.kind !== 'cat' || (c.state !== 'sit' && c.state !== 'groom') || c.hidden) continue;
      if (Math.hypot(ctx.player.x - c.x, ctx.player.y - c.y) > 36) continue;
      out.push({
        id: `cat_${c.name}`,
        label: c.name,
        verb: 'Streicheln',
        rect: { x: c.x - 10, y: c.y - 14, w: 20, h: 18 },
        anchorX: c.x,
        anchorY: c.y - 18,
        onInteract: () => {
          c.state = 'groom';
          c.t = 3000;
          playAnim(c.sprite as Phaser.GameObjects.Sprite, c.sheet, 'groom');
          ctx.onPet(c.name);
          burst(ctx.scene, 'wb_miau', c.x, c.y - 20);
          heart(ctx.scene, c.x, c.y - 14);
        },
      });
    }
  }

  update(time: number, dt: number, ctx: AnimalCtx) {
    this.ctxRef = ctx;
    const p = ctx.player;
    const r = ctx.rand;
    const day = ctx.hour >= 7.5 && ctx.hour < 19;
    const night = ctx.hour >= 21 || ctx.hour < 5;
    const dusk = (ctx.hour >= 5 && ctx.hour < 8.5) || (ctx.hour >= 18 && ctx.hour < 21.5);
    for (const d of this.dogs) d.update(time, dt, ctx);
    for (const c of this.critters) {
      const vis = inView(ctx.view, c.x, c.y, 64);
      const sprite = c.sprite as Phaser.GameObjects.Sprite;
      const dpx = c.x - p.x;
      const dpy = c.y - p.y;
      const dist = Math.hypot(dpx, dpy);
      switch (c.kind) {
        case 'bird': {
          if (c.state === 'perch' || c.state === 'ground') {
            c.t -= dt;
            if (c.t <= 0) {
              c.t = 1500 + r() * 3500;
              playAnim(sprite, c.sheet, r() < 0.5 ? 'peck' : 'perch');
              if (c.state === 'ground' && r() < 0.5) {
                c.x = Phaser.Math.Clamp(c.x + (r() - 0.5) * 16, c.home.x - 24, c.home.x + 24);
                sprite.setFlipX(r() < 0.5);
              }
            }
            const scare = c.state === 'ground' ? (p.moving ? (p.jogging ? 90 : 56) : 30) : p.jogging ? 70 : 46;
            if (dist < scare) {
              const wasGround = c.state === 'ground';
              this.flyAway(c, p.x, p.y);
              if (wasGround && vis && c.sheet === 'pigeon') this.scatterNear(c);
            }
          } else if (c.state === 'fly') {
            c.t -= dt;
            const k = Math.min(1, dt / 600);
            c.x += (c.tx - c.x) * k;
            c.y += (c.ty - c.y) * k;
            sprite.setAlpha(Math.min(1, c.t / 600));
            if (c.t <= 0) {
              c.state = 'gone';
              c.t = 15000 + r() * 25000;
              sprite.setVisible(false);
            }
          } else if (c.state === 'gone') {
            c.t -= dt;
            if (c.t <= 0 && day !== false) {
              // zurückfliegen: Landeplatz wählen
              const target = this.perches.length && (c.home === undefined || r() < 0.7) ? this.perches[Math.floor(r() * this.perches.length)] : null;
              const land = target ?? { x: c.home.x, y: c.home.y, depth: 0 };
              c.state = 'land';
              c.tx = land.x;
              c.ty = land.y;
              c.extra = land.depth;
              c.x = land.x + (r() < 0.5 ? -1 : 1) * 220;
              c.y = land.y - 180;
              c.t = 3000;
              sprite.setVisible(true).setAlpha(1);
              c.depthBoost = DEPTH.overlay - 10;
              playAnim(sprite, c.sheet, c.tx > c.x ? 'fly_right' : 'fly_left');
            }
          } else if (c.state === 'land') {
            const dx = c.tx - c.x;
            const dy = c.ty - c.y;
            const d = Math.hypot(dx, dy);
            const sp = (95 * dt) / 1000;
            if (d <= sp || Math.hypot(c.tx - p.x, c.ty - p.y) < 50) {
              if (d <= sp) {
                c.x = c.tx;
                c.y = c.ty;
                c.state = c.extra ? 'perch' : 'ground';
                c.depthBoost = c.extra;
                c.t = 2000;
                playAnim(sprite, c.sheet, 'perch');
              } else {
                // Landeplatz besetzt vom Spieler → weiterfliegen
                this.flyAway(c, p.x, p.y);
              }
            } else {
              c.x += (dx / d) * sp;
              c.y += (dy / d) * sp;
            }
          }
          break;
        }
        case 'duck': {
          c.t -= dt;
          if (c.state === 'dive') {
            if (c.t <= 0) {
              c.state = 'swim';
              c.t = 0;
            }
            break;
          }
          const dx = c.tx - c.x;
          const dy = c.ty - c.y;
          const d = Math.hypot(dx, dy);
          if (d < 2 || c.t < -9000) {
            if (r() < 0.12) {
              c.state = 'dive';
              c.t = 1400;
              playAnim(sprite, c.sheet, 'dive');
              break;
            }
            const near = this.waterCells.filter((w) => Math.abs(w.x - c.x) < 120 && Math.abs(w.y - c.y) < 90);
            const nxt = near.length ? near[Math.floor(r() * near.length)] : c.home;
            c.tx = nxt.x + (r() - 0.5) * 12;
            c.ty = nxt.y + (r() - 0.5) * 8;
            c.t = 0;
          } else {
            const sp = (11 * dt) / 1000;
            c.x += (dx / d) * Math.min(sp, d);
            c.y += (dy / d) * Math.min(sp, d);
            playAnim(sprite, c.sheet, dx >= 0 ? 'swim_right' : 'swim_left');
          }
          if (dist < 64 && time - this.lastQuack > 6000 && vis) {
            this.lastQuack = time;
            burst(ctx.scene, 'wb_quak', c.x, c.y - 14);
          }
          break;
        }
        case 'cat': {
          c.t -= dt;
          const scared = dist < (p.jogging ? 80 : 26) && (p.moving || p.jogging);
          if (scared && c.state !== 'flee') {
            c.state = 'flee';
            const far = this.catSpots.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) > Math.hypot(a.x - p.x, a.y - p.y) ? b : a), this.catSpots[0]);
            c.tx = far.x;
            c.ty = far.y;
            c.extra = 0;
          }
          if (c.state === 'sit' || c.state === 'groom') {
            if (c.t <= 0) {
              if (r() < 0.35) {
                c.state = 'walk';
                const spot = this.catSpots[Math.floor(r() * this.catSpots.length)];
                c.tx = spot.x;
                c.ty = spot.y;
              } else {
                c.state = r() < 0.5 ? 'groom' : 'sit';
                c.t = 4000 + r() * 6000;
                playAnim(sprite, c.sheet, c.state);
              }
            }
          } else {
            const speed = c.state === 'flee' ? 95 : 28;
            const step = this.walkTowards(c, speed, dt);
            if (step) playAnim(sprite, c.sheet, `walk_${c.facing}`);
            else {
              c.state = 'sit';
              c.t = 5000 + r() * 8000;
              playAnim(sprite, c.sheet, 'sit');
            }
          }
          break;
        }
        case 'squirrel': {
          c.t -= dt;
          if (c.state === 'hidden') {
            if (c.t <= 0) {
              c.state = 'idle';
              c.hidden = false;
              sprite.setVisible(true);
              c.t = 2000;
            }
            break;
          }
          if (c.state === 'idle') {
            if (dist < 52 || c.t <= 0) {
              const tree = this.trees[Math.floor(r() * this.trees.length)];
              c.tx = tree.x + 8;
              c.ty = tree.y + 6;
              c.state = 'run';
            }
            playAnim(sprite, 'squirrel', c.facing === 'right' ? 'idle_right' : 'idle_left');
          } else {
            const dx = c.tx - c.x;
            const dy = c.ty - c.y;
            const d = Math.hypot(dx, dy);
            const sp = (90 * dt) / 1000;
            if (d <= sp) {
              // "klettert auf den Baum"
              c.state = r() < 0.5 ? 'hidden' : 'idle';
              c.t = 4000 + r() * 6000;
              if (c.state === 'hidden') {
                c.hidden = true;
                ctx.scene.tweens.add({ targets: sprite, y: sprite.y - 18, alpha: 0, duration: 380, onComplete: () => sprite.setVisible(false).setAlpha(1) });
              }
            } else {
              c.x += (dx / d) * sp;
              c.y += (dy / d) * sp;
              c.facing = dx >= 0 ? 'right' : 'left';
              playAnim(sprite, 'squirrel', c.facing === 'right' ? 'run_right' : 'run_left');
            }
          }
          break;
        }
        case 'rabbit': {
          const active = dusk;
          if (!active) {
            if (!vis && !c.hidden) {
              c.hidden = true;
              sprite.setVisible(false);
            }
            break;
          }
          if (c.hidden && !vis) {
            c.hidden = false;
            sprite.setVisible(true);
          }
          if (c.hidden) break;
          c.t -= dt;
          if (dist < 70 && c.state !== 'flee') {
            c.state = 'flee';
            c.tx = c.x + Math.sign(dpx || 1) * 120;
            c.ty = c.y + Math.sign(dpy || 1) * 60;
          }
          if (c.state === 'idle') {
            if (c.t <= 0) {
              c.state = 'hop';
              c.tx = c.home.x + (r() - 0.5) * 120;
              c.ty = c.home.y + (r() - 0.5) * 60;
            }
            playAnim(sprite, 'rabbit', c.facing === 'right' ? 'idle_right' : 'idle_left');
          } else {
            const moved = this.walkTowards(c, c.state === 'flee' ? 110 : 38, dt);
            if (moved) playAnim(sprite, 'rabbit', c.facing === 'right' ? 'hop_right' : 'hop_left');
            else {
              c.state = 'idle';
              c.t = 2000 + r() * 4000;
              if (Math.hypot(c.x - c.home.x, c.y - c.home.y) > 200) c.home = { x: c.x, y: c.y };
            }
          }
          break;
        }
        case 'butterfly': {
          const on = day && !ctx.reduce;
          if (!on) {
            sprite.setVisible(false);
            break;
          }
          c.phase += dt / 1000;
          if (r() < dt / 9000) {
            const spots = this.flowers.length ? this.flowers : [c.home];
            const s = spots[Math.floor(r() * spots.length)];
            if (Math.hypot(s.x - c.home.x, s.y - c.home.y) < 260) c.home = { x: s.x, y: s.y - 10 };
          }
          c.tx = c.home.x + Math.sin(c.phase * 0.9) * 22 + Math.sin(c.phase * 2.3) * 6;
          c.ty = c.home.y + Math.cos(c.phase * 1.3) * 10 - 6 - Math.abs(Math.sin(c.phase * 3.1)) * 6;
          c.x += (c.tx - c.x) * Math.min(1, dt / 300);
          c.y += (c.ty - c.y) * Math.min(1, dt / 300);
          if (dist < 22) c.home = { x: c.home.x + Math.sign(dpx || 1) * 30, y: c.home.y - 6 };
          c.depthBoost = c.y + 40;
          break;
        }
        case 'firefly': {
          sprite.setVisible(night && vis);
          if (!night) break;
          c.phase += dt / 1000;
          c.x = c.home.x + Math.sin(c.phase * 0.7 + c.extra) * 26;
          c.y = c.home.y + Math.cos(c.phase * 0.5) * 14;
          sprite.setAlpha(0.45 + Math.sin(c.phase * 2.2) * 0.4);
          break;
        }
      }
      if (c.kind !== 'firefly') {
        const show = vis && !c.hidden && !(c.kind === 'bird' && c.state === 'gone') && !(c.kind === 'butterfly' && !(day && !ctx.reduce));
        sprite.setVisible(show);
        if (show) sprite.setPosition(Math.round(c.x), Math.round(c.y)).setDepth(c.depthBoost || c.y);
      } else if (sprite.visible) sprite.setPosition(Math.round(c.x), Math.round(c.y));
    }
  }

  /** Taube fliegt auf → Nachbartauben fliegen mit (Schwarm). */
  private scatterNear(src: Critter) {
    for (const c of this.critters)
      if (c !== src && c.kind === 'bird' && c.state === 'ground' && Math.hypot(c.x - src.x, c.y - src.y) < 90) this.flyAway(c, src.x, src.y + 10);
  }

  private walkTowards(c: Critter, speed: number, dt: number): boolean {
    const dx = c.tx - c.x;
    const dy = c.ty - c.y;
    const d = Math.hypot(dx, dy);
    const sp = (speed * dt) / 1000;
    if (d <= sp) return false;
    const nx = c.x + (dx / d) * sp;
    const ny = c.y + (dy / d) * sp;
    if (!this.ctxRef.grid.isWalkableAt(nx, ny)) {
      // Hindernis → Ziel aufgeben
      c.tx = c.x;
      c.ty = c.y;
      return false;
    }
    c.x = nx;
    c.y = ny;
    c.facing = dirOf(dx, dy);
    if (c.kind === 'cat' && !DIRS.includes(c.facing)) c.facing = 'down';
    return true;
  }

  destroy() {
    for (const c of this.critters) c.sprite.destroy();
    for (const d of this.dogs) d.destroy();
    this.critters = [];
    this.dogs.length = 0;
  }
}
