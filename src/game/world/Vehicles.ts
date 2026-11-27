/**
 * Gelegentlich vorbeifahrende Autos, ein Lieferwagen (hält vor dem Supermarkt) und Radfahrer auf der Lindenallee.
 * Fahrzeuge halten an, wenn der Spieler, ein Passant oder ein anderes Fahrzeug im Weg ist.
 */
import Phaser from 'phaser';
import { creatureAnimKey, creatureTextureKey } from '../textures';
import { CREATURE_MAP } from '../art/creatureSpec';
import type { Rect } from '../../data/objects';
import { audio } from '../../services/audioService';

interface Vehicle {
  sprite: Phaser.GameObjects.Sprite;
  sheet: string;
  dir: 1 | -1;
  x: number;
  y: number;
  speed: number;
  cur: number;
  halfW: number;
  stopAtX: number | null;
  stopMs: number;
  blockedMs: number;
  bike: boolean;
}

export interface VehicleCtx {
  hour: number;
  playerBox: Rect;
  /** Fusspunkte von Passanten (für das Anhalten). */
  pedestrians: readonly { x: number; y: number }[];
  view: Phaser.Geom.Rectangle;
  rand: () => number;
}

/** Fahrspuren (Fuss-y in Pixeln) der Lindenallee (Kacheln y 15–17). */
const LANE_WEST = 15 * 32 + 26;
const LANE_EAST = 17 * 32 + 22;
const BIKE_WEST = 15 * 32 + 14;
const BIKE_EAST = 17 * 32 + 28;

export class VehicleSystem {
  private scene: Phaser.Scene;
  private widthPx: number;
  private list: Vehicle[] = [];
  private nextCar: number;
  private nextBike: number;
  private nextVan: number;
  private density: number;

  constructor(scene: Phaser.Scene, widthPx: number, density: number, now: number) {
    this.scene = scene;
    this.widthPx = widthPx;
    this.density = density;
    this.nextCar = now + 6000;
    this.nextBike = now + 3000;
    this.nextVan = now + 40000;
  }

  private spawn(sheet: string, dir: 1 | -1, speed: number, bike: boolean, stopAtX: number | null = null) {
    const spec = CREATURE_MAP[sheet];
    if (!spec) return;
    const y = bike ? (dir === 1 ? BIKE_EAST : BIKE_WEST) : dir === 1 ? LANE_EAST : LANE_WEST;
    const x = dir === 1 ? -spec.w : this.widthPx + spec.w;
    // nicht direkt auf ein anderes Fahrzeug setzen
    if (this.list.some((v) => v.dir === dir && Math.abs(v.x - x) < 120 && Math.abs(v.y - y) < 20)) return;
    const s = this.scene.add.sprite(x, y, creatureTextureKey(sheet), 0).setOrigin(0.5, spec.footY / spec.h);
    const anim = bike ? (dir === 1 ? 'ride_right' : 'ride_left') : dir === 1 ? 'drive_right' : 'drive_left';
    const key = creatureAnimKey(sheet, anim);
    if (this.scene.anims.exists(key)) s.play(key);
    this.list.push({ sprite: s, sheet, dir, x, y, speed, cur: speed, halfW: spec.w / 2, stopAtX, stopMs: 0, blockedMs: 0, bike });
  }

  update(time: number, dt: number, ctx: VehicleCtx) {
    const day = ctx.hour >= 6.5 && ctx.hour < 22;
    const r = ctx.rand;
    if (time > this.nextCar) {
      this.nextCar = time + (day ? 22000 + r() * 45000 : 70000 + r() * 90000) / this.density;
      this.spawn(r() < 0.5 ? 'car_red' : 'car_blue', r() < 0.5 ? 1 : -1, 105 + r() * 30, false);
    }
    if (day && time > this.nextBike) {
      this.nextBike = time + (16000 + r() * 30000) / this.density;
      this.spawn(`cyclist_${['a', 'b', 'c'][Math.floor(r() * 3)]}`, r() < 0.5 ? 1 : -1, 66 + r() * 22, true);
    }
    if (ctx.hour >= 7 && ctx.hour < 18 && time > this.nextVan) {
      this.nextVan = time + 140000 + r() * 120000;
      // Lieferung für den Supermarkt: hält auf Höhe des Markts
      this.spawn('van_delivery', 1, 88, false, 8 * 32);
    }

    const pb = ctx.playerBox;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const v = this.list[i];
      // Blick nach vorne
      const front = v.x + v.dir * v.halfW;
      const look0 = v.dir === 1 ? front : front - 46;
      const look1 = v.dir === 1 ? front + 46 : front;
      const y0 = v.y - 22;
      const y1 = v.y + 6;
      let blocked = pb.x < look1 && pb.x + pb.w > look0 && pb.y < y1 && pb.y + pb.h > y0;
      const byPlayer = blocked;
      if (!blocked)
        for (const p of ctx.pedestrians)
          if (p.x > look0 && p.x < look1 && p.y > y0 && p.y < y1 + 4) {
            blocked = true;
            break;
          }
      if (!blocked)
        for (const o of this.list) {
          if (o === v || o.dir !== v.dir || Math.abs(o.y - v.y) > 18) continue;
          const gap = (o.x - v.x) * v.dir - (o.halfW + v.halfW);
          if (gap > -4 && gap < 26) {
            blocked = true;
            break;
          }
        }
      // geplanter Halt (Lieferung)
      if (v.stopAtX !== null && v.stopMs === 0 && (v.x - v.stopAtX) * v.dir >= 0) v.stopMs = 18000;
      if (v.stopMs > 0) {
        v.stopMs -= dt;
        if (v.stopMs <= 0) {
          v.stopMs = 0;
          v.stopAtX = null;
        }
      }
      const want = blocked || v.stopMs > 0 ? 0 : v.speed;
      v.cur += (want - v.cur) * Math.min(1, dt / (want < v.cur ? 160 : 600));
      if (blocked && byPlayer) {
        v.blockedMs += dt;
        if (v.bike && v.blockedMs > 900 && v.blockedMs - dt <= 900) audio.play('bell');
      } else v.blockedMs = 0;
      v.x += (v.cur * v.dir * dt) / 1000;
      const moving = v.cur > 4;
      if (moving && !v.sprite.anims.isPlaying) v.sprite.anims.resume();
      if (!moving && v.sprite.anims.isPlaying) v.sprite.anims.pause();
      const vis = v.x > ctx.view.x - 100 && v.x < ctx.view.right + 100 && v.y > ctx.view.y - 60 && v.y < ctx.view.bottom + 80;
      v.sprite.setVisible(vis);
      if (vis) v.sprite.setPosition(Math.round(v.x), Math.round(v.y)).setDepth(v.y);
      if ((v.dir === 1 && v.x > this.widthPx + 120) || (v.dir === -1 && v.x < -120)) {
        v.sprite.destroy();
        this.list.splice(i, 1);
      }
    }
  }

  /** Fusspunkte für Radar/Debug. */
  get count() {
    return this.list.length;
  }

  destroy() {
    for (const v of this.list) v.sprite.destroy();
    this.list = [];
  }
}

void Phaser;
