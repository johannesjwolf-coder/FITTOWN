/**
 * NPC mit einfachem Verhalten: stehen, umherschlendern oder einer Route folgen.
 */
import Phaser from 'phaser';
import type { NpcDef } from '../../types/game';
import type { Rect } from '../../data/objects';
import { Character } from './Character';
import type { CollisionWorld } from '../systems/Collision';
import { rectsOverlap } from '../systems/Collision';

const TILE = 32;

export class Npc extends Character {
  readonly def: NpcDef;
  private world: CollisionWorld;
  private homeX: number;
  private homeY: number;
  private target: { x: number; y: number } | null = null;
  private waitUntil = 0;
  private pathIndex = 0;
  private talking = false;
  /** Grössere Box für das Ansprechen. */
  readonly talkRect: Rect = { x: 0, y: 0, w: 40, h: 52 };

  constructor(scene: Phaser.Scene, def: NpcDef, world: CollisionWorld) {
    super(scene, (def.x + 0.5) * TILE, (def.y + 0.5) * TILE + 8, def.appearance, def.facing);
    this.def = def;
    this.world = world;
    this.homeX = this.x;
    this.homeY = this.y;
    if (def.behavior.kind === 'patrol') {
      // Am nächstgelegenen Wegpunkt starten
      const p = def.behavior.path;
      let best = 0;
      let bestD = Infinity;
      p.forEach(([px, py], i) => {
        const d = Math.hypot((px + 0.5) * TILE - this.x, (py + 0.5) * TILE - this.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      this.pathIndex = best;
    }
    this.updateTalkRect();
  }

  setTalking(t: boolean, faceX?: number, faceY?: number) {
    this.talking = t;
    if (t && faceX !== undefined && faceY !== undefined) {
      this.faceTowards(faceX, faceY);
      this.play('idle');
    }
  }

  private updateTalkRect() {
    this.talkRect.x = this.x - 20;
    this.talkRect.y = this.y - 44;
  }

  update(time: number, delta: number, playerBox: Rect) {
    if (this.talking) return;
    const b = this.def.behavior;
    if (b.kind === 'idle') {
      this.play('idle');
      return;
    }
    if (time < this.waitUntil) {
      this.play('idle');
      return;
    }
    if (!this.target) {
      if (b.kind === 'wander') {
        const r = b.radius * TILE;
        this.target = { x: this.homeX + Phaser.Math.Between(-r, r), y: this.homeY + Phaser.Math.Between(-r, r) };
      } else {
        const [px, py] = b.path[this.pathIndex];
        this.target = { x: (px + 0.5) * TILE, y: (py + 0.5) * TILE + 8 };
      }
    }
    const speed = b.kind === 'patrol' ? b.speed : 40;
    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
      this.target = null;
      if (b.kind === 'patrol') this.pathIndex = (this.pathIndex + 1) % b.path.length;
      else this.waitUntil = time + Phaser.Math.Between(1500, 4000);
      return;
    }
    const step = Math.min(dist, (speed * delta) / 1000);
    const mx = (dx / dist) * step;
    const my = (dy / dist) * step;
    // Spieler im Weg? Kurz warten.
    const next = { x: this.box.x + mx, y: this.box.y + my, w: this.box.w, h: this.box.h };
    if (rectsOverlap(next, playerBox)) {
      this.play('idle');
      return;
    }
    let moved = { dx: mx, dy: my };
    if (b.kind === 'wander') {
      moved = this.world.move(this.box, mx, my, this.box);
      if (Math.abs(moved.dx) + Math.abs(moved.dy) < 0.01) {
        this.target = null;
        this.waitUntil = time + 800;
        return;
      }
    }
    if (Math.abs(mx) > Math.abs(my)) this.facing = mx > 0 ? 'right' : 'left';
    else this.facing = my > 0 ? 'down' : 'up';
    this.setPosition(this.x + moved.dx, this.y + moved.dy);
    this.updateTalkRect();
    this.play(b.kind === 'patrol' && b.speed > 60 ? 'run' : 'walk');
  }
}
