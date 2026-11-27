/**
 * Atmosphäre: fallende Blätter mit Windböen, Glitzern auf Wasser, Schornsteinrauch, seltener Heissluftballon.
 * Alle Sprites sind gepoolt und werden nur im Sichtbereich aktualisiert.
 */
import type Phaser from 'phaser';
import type { MapDef } from '../../data/maps';
import { OBJECT_MAP } from '../../data/objects';
import { creatureAnimKey, creatureTextureKey } from '../textures';
import { DEPTH, hasWorldUnlock } from '../systems/MapBuilder';

interface Leaf {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  phase: number;
  active: boolean;
}

interface Puff {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  life: number;
  active: boolean;
}

export interface EnvCtx {
  hour: number;
  view: Phaser.Geom.Rectangle;
  rand: () => number;
  reduce: boolean;
}

/** Schornsteinpositionen relativ zum Gebäude-Sprite. */
const CHIMNEYS: Record<string, { x: number; y: number }> = {
  house_home: { x: 164, y: 6 },
  house_blue: { x: 114, y: 22 },
  house_green: { x: 38, y: 22 },
};

export class EnvironmentFx {
  private scene: Phaser.Scene;
  private outdoor: boolean;
  private leaves: Leaf[] = [];
  private puffs: Puff[] = [];
  private sparkles: Phaser.GameObjects.Sprite[] = [];
  private waterCells: { x: number; y: number }[] = [];
  private trees: { x: number; y: number; base: number }[] = [];
  private chimneys: { x: number; y: number }[] = [];
  private wind = 0;
  private gustUntil = 0;
  private nextGust: number;
  private nextLeaf = 0;
  private nextPuff = 0;
  private balloon: Phaser.GameObjects.Sprite | null = null;
  private balloonX = 0;
  private balloonEnd = 0;
  private balloonY = 0;
  private nextBalloon: number;
  private sparkleAt = 0;
  private now = 0;

  /** Weht gerade eine Böe? */
  get gusting() {
    return this.now < this.gustUntil;
  }

  constructor(scene: Phaser.Scene, map: MapDef, scale: number, rand: () => number, now: number) {
    this.scene = scene;
    this.outdoor = map.outdoor;
    this.nextGust = now + 15000 + rand() * 20000;
    this.nextBalloon = now + 60000 + rand() * 120000;
    if (!this.outdoor) return;
    for (const o of map.objects) {
      if (o.requires && !hasWorldUnlock(o.requires)) continue;
      const def = OBJECT_MAP[o.type];
      if (!def) continue;
      const ox = o.x * 32 + (o.ox ?? 0);
      const oy = o.y * 32 + (o.oy ?? 0);
      if (o.type.startsWith('tree_')) this.trees.push({ x: ox + 32, y: oy + 26, base: oy + (def.sortY ?? def.h) });
      const ch = CHIMNEYS[o.type];
      if (ch) this.chimneys.push({ x: ox + ch.x, y: oy + ch.y });
    }
    map.ground.forEach((row, ty) => {
      for (let tx = 0; tx < row.length; tx++) if (row[tx] === '~') this.waterCells.push({ x: tx * 32, y: ty * 32 });
    });
    // Pools
    const leafKey = creatureTextureKey('fx_leaf');
    const nLeaves = Math.round(22 * scale);
    for (let i = 0; i < nLeaves; i++) {
      const img = scene.add.image(-50, -50, leafKey, i % 3).setVisible(false);
      this.leaves.push({ img, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, phase: 0, active: false });
    }
    const smokeKey = creatureTextureKey('fx_smoke');
    for (let i = 0; i < Math.min(18, this.chimneys.length * 6); i++) {
      const img = scene.add.image(-50, -50, smokeKey, 0).setVisible(false).setDepth(DEPTH.overlay - 20);
      this.puffs.push({ img, x: 0, y: 0, life: 0, active: false });
    }
    const nSpark = Math.min(this.waterCells.length, Math.round(14 * scale));
    for (let i = 0; i < nSpark; i++) {
      const c = this.waterCells[Math.floor(rand() * this.waterCells.length)];
      const s = scene.add.sprite(c.x + 6 + rand() * 20, c.y + 6 + rand() * 20, creatureTextureKey('fx_sparkle'), 0).setDepth(DEPTH.floor - 10).setAlpha(0);
      this.sparkles.push(s);
    }
  }

  update(time: number, dt: number, ctx: EnvCtx) {
    this.now = time;
    if (!this.outdoor) return;
    const r = ctx.rand;
    const v = ctx.view;
    // ── Wind & Böen ──
    if (time > this.nextGust) {
      this.gustUntil = time + 2600 + r() * 1800;
      this.nextGust = time + 25000 + r() * 30000;
      // Böe: viele Blätter auf einmal
      for (let i = 0; i < (ctx.reduce ? 4 : 12); i++) this.spawnLeaf(ctx, true);
    }
    const target = time < this.gustUntil ? 55 : 8 + Math.sin(time / 4000) * 6;
    this.wind += (target - this.wind) * Math.min(1, dt / 700);
    // ── Blätter ──
    if (time > this.nextLeaf) {
      this.nextLeaf = time + (ctx.reduce ? 3500 : 1400) + r() * 1600;
      this.spawnLeaf(ctx, false);
    }
    for (const l of this.leaves) {
      if (!l.active) continue;
      l.life += dt;
      l.phase += dt / 260;
      l.x += ((this.wind + Math.sin(l.phase) * 14 + l.vx) * dt) / 1000;
      l.y += (l.vy * dt) / 1000;
      const k = l.life / l.max;
      l.img.setPosition(Math.round(l.x), Math.round(l.y)).setAlpha(k > 0.75 ? (1 - k) * 4 : 1);
      l.img.setFlipX(Math.sin(l.phase) > 0);
      if (l.life >= l.max) {
        l.active = false;
        l.img.setVisible(false);
      }
    }
    // ── Rauch ──
    const smoky = (ctx.hour >= 6 && ctx.hour < 10.5) || ctx.hour >= 17 || ctx.hour < 2;
    if (smoky && time > this.nextPuff && this.chimneys.length) {
      this.nextPuff = time + 650 + r() * 500;
      for (const c of this.chimneys) {
        if (c.x < v.x - 40 || c.x > v.right + 40 || c.y < v.y - 80 || c.y > v.bottom + 40) continue;
        const p = this.puffs.find((q) => !q.active);
        if (!p) break;
        p.active = true;
        p.life = 0;
        p.x = c.x + (r() - 0.5) * 3;
        p.y = c.y;
        p.img.setVisible(true).setFrame(0).setScale(0.7);
      }
    }
    for (const p of this.puffs) {
      if (!p.active) continue;
      p.life += dt;
      const k = p.life / 2600;
      p.y -= (11 * dt) / 1000;
      p.x += ((this.wind * 0.35 + 3) * dt) / 1000;
      p.img
        .setPosition(Math.round(p.x), Math.round(p.y))
        .setFrame(Math.min(2, Math.floor(k * 3)))
        .setScale(0.7 + k * 0.9)
        .setAlpha(0.75 * (1 - k));
      if (k >= 1) {
        p.active = false;
        p.img.setVisible(false);
      }
    }
    // ── Glitzern auf dem Wasser (tagsüber) ──
    const sunny = ctx.hour >= 7 && ctx.hour < 19.5;
    if (time > this.sparkleAt) {
      this.sparkleAt = time + 220;
      for (const s of this.sparkles) {
        const visible = sunny && s.x > v.x - 20 && s.x < v.right + 20 && s.y > v.y - 20 && s.y < v.bottom + 20;
        if (!visible) {
          s.setAlpha(0);
          continue;
        }
        if (!s.anims.isPlaying && r() < 0.12) {
          const c = this.waterCells[Math.floor(r() * this.waterCells.length)];
          s.setPosition(c.x + 6 + r() * 20, c.y + 6 + r() * 20).setAlpha(0.9);
          s.play({ key: creatureAnimKey('fx_sparkle', 'twinkle'), repeat: 0 });
          s.once('animationcomplete', () => s.setAlpha(0));
        }
      }
    }
    // ── Heissluftballon (selten, tagsüber) ──
    if (!this.balloon && ctx.hour >= 8 && ctx.hour < 19 && time > this.nextBalloon) {
      this.nextBalloon = time + 180000 + r() * 240000;
      this.balloonX = v.x - 40;
      this.balloonEnd = v.right + 60;
      this.balloonY = v.y + 34 + r() * 30;
      this.balloon = this.scene.add.sprite(this.balloonX, this.balloonY, creatureTextureKey('balloon'), 0).setDepth(DEPTH.overlay - 5);
      const key = creatureAnimKey('balloon', 'float');
      if (this.scene.anims.exists(key)) this.balloon.play(key);
    }
    if (this.balloon) {
      this.balloonX += (16 * dt) / 1000;
      this.balloon.setPosition(Math.round(this.balloonX), Math.round(this.balloonY + Math.sin(time / 1400) * 3));
      if (this.balloonX > this.balloonEnd) {
        this.balloon.destroy();
        this.balloon = null;
      }
    }
  }

  private spawnLeaf(ctx: EnvCtx, gust: boolean) {
    if (!this.trees.length) return;
    const v = ctx.view;
    const visible = this.trees.filter((t) => t.x > v.x - 60 && t.x < v.right + 60 && t.y > v.y - 60 && t.y < v.bottom + 20);
    if (!visible.length) return;
    const l = this.leaves.find((q) => !q.active);
    if (!l) return;
    const t = visible[Math.floor(ctx.rand() * visible.length)];
    l.active = true;
    l.life = 0;
    l.max = 2800 + ctx.rand() * 1800;
    l.x = t.x + (ctx.rand() - 0.5) * 40;
    l.y = t.y + (ctx.rand() - 0.5) * 16;
    l.vx = gust ? 20 + ctx.rand() * 30 : (ctx.rand() - 0.5) * 8;
    l.vy = 14 + ctx.rand() * 10;
    l.phase = ctx.rand() * 6;
    const season = (Math.floor(ctx.rand() * 10) % 3) as 0 | 1 | 2;
    l.img.setFrame(season).setVisible(true).setAlpha(1).setDepth(t.base + 6);
  }

  destroy() {
    for (const l of this.leaves) l.img.destroy();
    for (const p of this.puffs) p.img.destroy();
    for (const s of this.sparkles) s.destroy();
    this.balloon?.destroy();
    this.leaves = [];
    this.puffs = [];
    this.sparkles = [];
  }
}
