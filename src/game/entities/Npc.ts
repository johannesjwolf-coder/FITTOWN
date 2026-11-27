/**
 * Wichtiger NPC mit Tagesablauf: kommt über Türen/Kartenränder, arbeitet, sitzt, joggt, gärtnert, trainiert,
 * geht mit dem Hund spazieren und verlässt die Karte wieder – immer auf begehbaren Wegen (A*), ohne Teleports.
 */
import type Phaser from 'phaser';
import type { Facing, NpcDef } from '../../types/game';
import type { Rect } from '../../data/objects';
import { benchSeat, type NpcActivity } from '../../data/ambient';
import { Character } from './Character';
import type { NavGrid, Point } from '../world/NavGrid';
import { PathAgent, type AgentEnv } from '../world/Agent';

const TILE = 32;
const WALK_SPEED = 46;

export type NpcState = 'arriving' | 'active' | 'leaving' | 'gone';

const tilePt = (x: number, y: number): Point => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE + 8 });

/** Startpunkt einer Aktivität in Pixeln. */
export function activityAnchor(a: NpcActivity): Point {
  switch (a.kind) {
    case 'work':
    case 'wander':
    case 'garden':
      return tilePt(a.x, a.y);
    case 'jog':
    case 'walk_dog':
      return tilePt(a.path[0][0], a.path[0][1]);
    case 'sit': {
      const s = benchSeat(a.bench[0], a.bench[1], a.seat);
      return { x: s.px, y: s.py + 20 };
    }
    case 'train':
      return { x: a.px, y: a.py };
  }
}

export class Npc extends Character {
  readonly def: NpcDef;
  readonly agent: PathAgent;
  state: NpcState = 'active';
  activity: NpcActivity | null = null;
  private grid: NavGrid;
  private talking = false;
  private seated = false;
  private waitUntil = 0;
  private routeIndex = 0;
  private exitTarget: Point | null = null;
  private pose: 'walk' | 'run' | 'idle' | 'train' | 'interact' = 'idle';
  private homeFacing: Facing;
  private rand: () => number;
  /** Grössere Box für das Ansprechen. */
  readonly talkRect: Rect = { x: 0, y: 0, w: 40, h: 52 };

  constructor(scene: Phaser.Scene, def: NpcDef, grid: NavGrid, x: number, y: number, seed: number) {
    super(scene, x, y, def.appearance, def.facing);
    this.def = def;
    this.grid = grid;
    this.homeFacing = def.facing;
    this.agent = new PathAgent(grid, x, y, WALK_SPEED, 3);
    let s = seed >>> 0 || 1;
    this.rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    this.updateTalkRect();
  }

  get isSeated() {
    return this.seated;
  }

  /** Wird angesprochen: anhalten und zum Spieler drehen. */
  setTalking(t: boolean, faceX?: number, faceY?: number) {
    this.talking = t;
    if (t && faceX !== undefined && faceY !== undefined) {
      if (!this.seated) this.faceTowards(faceX, faceY);
      this.play(this.seated ? 'idle' : 'idle');
    }
  }

  private updateTalkRect() {
    this.talkRect.x = this.x - 20;
    this.talkRect.y = this.y - 44;
  }

  /** Sofort an der Aktivität platzieren (beim Betreten der Karte – kein sichtbarer Sprung). */
  placeAt(activity: NpcActivity) {
    this.activity = activity;
    this.state = 'active';
    const p = activity.kind === 'sit' ? benchSeat(activity.bench[0], activity.bench[1], activity.seat) : null;
    if (p) {
      this.setPosition(p.px, p.py);
      this.agent.x = p.px;
      this.agent.y = p.py + 20;
      this.seated = true;
      this.facing = 'down';
      this.play('idle');
    } else {
      let a = activityAnchor(activity);
      if (activity.kind === 'jog' || activity.kind === 'walk_dog') {
        this.routeIndex = Math.floor(this.rand() * activity.path.length);
        a = tilePt(activity.path[this.routeIndex][0], activity.path[this.routeIndex][1]);
      }
      const free = activity.kind === 'train' ? a : (this.grid.nearestWalkable(a.x, a.y) ?? a);
      this.setPosition(free.x, free.y);
      this.agent.x = free.x;
      this.agent.y = free.y;
      if (activity.kind === 'work') this.facing = activity.facing;
    }
    this.updateTalkRect();
  }

  /** Neue Aktivität beginnen (hinlaufen). */
  startActivity(activity: NpcActivity) {
    this.activity = activity;
    if (this.state !== 'arriving') this.state = 'active';
    this.standUp();
    this.routeIndex = 0;
    if (activity.kind === 'jog' || activity.kind === 'walk_dog') {
      // nächstgelegener Routenpunkt
      let best = 0;
      let bd = Infinity;
      activity.path.forEach(([px, py], i) => {
        const p = tilePt(px, py);
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      this.routeIndex = best;
    }
    const a = activityAnchor(activity);
    this.agent.allowUnwalkableGoal = activity.kind === 'train';
    this.agent.speed = WALK_SPEED;
    this.agent.goTo(a.x, a.y);
  }

  /** Karte verlassen über einen Ausgang (dann ausblenden). */
  leave(exit: Point) {
    this.standUp();
    this.state = 'leaving';
    this.exitTarget = exit;
    this.agent.allowUnwalkableGoal = false;
    this.agent.speed = WALK_SPEED * 1.1;
    if (!this.agent.goTo(exit.x, exit.y)) this.fadeOut();
  }

  /** Ankunft über einen Eingang (eingeblendet). */
  arrive(from: Point, activity: NpcActivity) {
    this.setPosition(from.x, from.y);
    this.agent.x = from.x;
    this.agent.y = from.y;
    this.sprite.setAlpha(0);
    this.shadow.setAlpha(0);
    this.scene.tweens.add({ targets: [this.sprite, this.shadow], alpha: 1, duration: 450 });
    this.state = 'arriving';
    this.startActivity(activity);
  }

  private fadeOut() {
    if (this.state === 'gone') return;
    this.state = 'gone';
    this.scene.tweens.add({
      targets: [this.sprite, this.shadow],
      alpha: 0,
      duration: 420,
      onComplete: () => this.destroy(),
    });
  }

  private standUp() {
    if (!this.seated) return;
    this.seated = false;
    this.scene.tweens.killTweensOf(this);
    this.setPosition(this.agent.x, this.agent.y);
    this.updateTalkRect();
  }

  private sitDown(bench: [number, number], seat: 0 | 1) {
    const s = benchSeat(bench[0], bench[1], seat);
    this.seated = true;
    this.facing = 'down';
    this.play('idle');
    this.scene.tweens.add({
      targets: this,
      x: s.px,
      y: s.py,
      duration: 300,
      onUpdate: () => {
        this.sync();
        this.updateTalkRect();
      },
    });
  }

  private setPose(p: Npc['pose']) {
    if (p === this.pose && p !== 'walk' && p !== 'run') {
      return;
    }
    this.pose = p;
    if (p === 'train') this.play('train', false);
    else this.play(p);
  }

  update(time: number, delta: number, env: AgentEnv) {
    if (this.state === 'gone') return;
    if (this.talking) return;
    if (this.seated) {
      this.facing = 'down';
      this.setPose('idle');
      return;
    }
    const a = this.activity;
    const res = this.agent.update(delta, env);
    if (res.facing) this.facing = res.facing;
    if (res.moving) {
      this.x = this.agent.x;
      this.y = this.agent.y;
      this.sync();
      this.updateTalkRect();
      this.setPose(this.agent.speed > 60 ? 'run' : 'walk');
      return;
    }
    if (this.agent.hasGoal) {
      // blockiert/wartet
      this.setPose('idle');
      return;
    }
    // Ziel erreicht oder kein Ziel
    if (this.state === 'leaving') {
      this.fadeOut();
      return;
    }
    if (this.state === 'arriving') this.state = 'active';
    if (!a) {
      this.setPose('idle');
      return;
    }
    if (res.arrived) this.onArrived(a, time);
    if (time < this.waitUntil) return;
    this.nextStep(a, time);
  }

  private onArrived(a: NpcActivity, time: number) {
    switch (a.kind) {
      case 'work':
        this.facing = a.facing;
        this.setPose('idle');
        this.waitUntil = time + 4000 + this.rand() * 6000;
        break;
      case 'sit':
        this.sitDown(a.bench, a.seat);
        break;
      case 'train':
        this.setPosition(a.px, a.py);
        this.facing = 'down';
        this.setPose('train');
        this.waitUntil = time + 12000 + this.rand() * 8000;
        break;
      case 'garden':
        this.facing = (['left', 'right', 'down', 'up'] as Facing[])[Math.floor(this.rand() * 4)];
        this.pose = 'idle';
        this.play('interact');
        this.waitUntil = time + 2500 + this.rand() * 3500;
        break;
      case 'wander':
        this.setPose('idle');
        this.waitUntil = time + 1500 + this.rand() * 3500;
        break;
      default:
        break;
    }
  }

  private nextStep(a: NpcActivity, time: number) {
    switch (a.kind) {
      case 'work': {
        if (a.wander && this.rand() < 0.35) {
          const home = tilePt(a.x, a.y);
          const p = this.grid.randomWalkableNear(home.x, home.y, a.wander * TILE, this.rand);
          if (p) this.agent.goTo(p.x, p.y);
        } else {
          const home = tilePt(a.x, a.y);
          if (Math.hypot(home.x - this.x, home.y - this.y) > 6) this.agent.goTo(home.x, home.y);
          else {
            this.facing = a.facing;
            this.setPose('idle');
            this.waitUntil = time + 3000 + this.rand() * 4000;
          }
        }
        break;
      }
      case 'wander':
      case 'garden': {
        const c = tilePt(a.x, a.y);
        const p = this.grid.randomWalkableNear(c.x, c.y, a.radius * TILE, this.rand);
        if (p) this.agent.goTo(p.x, p.y);
        else this.waitUntil = time + 1500;
        break;
      }
      case 'jog':
      case 'walk_dog': {
        this.routeIndex = (this.routeIndex + 1) % a.path.length;
        const [px, py] = a.path[this.routeIndex];
        const p = tilePt(px, py);
        this.agent.speed = a.kind === 'jog' ? a.speed : 40;
        if (!this.agent.goTo(p.x, p.y)) this.waitUntil = time + 1000;
        break;
      }
      case 'sit': {
        const ap = activityAnchor(a);
        if (Math.hypot(ap.x - this.x, ap.y - this.y) > 4) this.agent.goTo(ap.x, ap.y);
        else this.sitDown(a.bench, a.seat);
        break;
      }
      case 'train': {
        this.setPose('idle');
        this.waitUntil = time + 2500;
        if (Math.hypot(a.px - this.x, a.py - this.y) > 4) {
          this.agent.allowUnwalkableGoal = true;
          this.agent.goTo(a.px, a.py);
        } else {
          this.setPose('train');
          this.waitUntil = time + 15000;
        }
        break;
      }
    }
  }

  get isGone() {
    return this.state === 'gone';
  }

  /** Wird für das Ausweich-System als Körper verwendet. */
  get body() {
    return this.agent;
  }

  get isLeaving() {
    return this.state === 'leaving';
  }

  get homeDir(): Facing {
    return this.homeFacing;
  }

  /** Synchronisiert den Agenten auf die (z. B. per Tween veränderte) Figurposition. */
  syncAgent() {
    if (!this.seated) {
      this.agent.x = this.x;
      this.agent.y = this.y;
    }
  }

  /** Position, an der ein Hund (walk_dog) folgen soll. */
  get exitPoint() {
    return this.exitTarget;
  }

  destroy() {
    this.state = 'gone';
    super.destroy();
  }
}

