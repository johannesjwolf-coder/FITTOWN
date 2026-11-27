/**
 * Passant (dekorativer NPC) mit einfachem Plan aus Schritten: hinlaufen, umsehen, sitzen, trainieren, plaudern,
 * joggen, die Karte verlassen. Wird von LivingWorld erzeugt, verwaltet und gecullt.
 */
import type Phaser from 'phaser';
import type { Appearance, Facing } from '../../types/game';
import type { Archetype } from '../../data/ambient';
import { Character } from '../entities/Character';
import { PathAgent, type AgentEnv } from './Agent';
import type { NavGrid, Point } from './NavGrid';

export type PlanStep =
  | { kind: 'goto'; x: number; y: number; speed?: number }
  | { kind: 'idle'; ms: number; facing?: Facing; look?: boolean }
  | { kind: 'pose'; ms: number; anim: 'train' | 'interact' | 'run'; facing: Facing; mount?: Point; alternate?: boolean }
  | { kind: 'sit'; seat: Point; ms: number }
  | { kind: 'chat'; ms: number; face: Point }
  | { kind: 'route'; points: Point[]; laps: number; speed: number }
  | { kind: 'exit'; x: number; y: number };

const WALK = 44;

export class AmbientNpc extends Character {
  readonly name: string;
  readonly archetype: Archetype;
  readonly agent: PathAgent;
  readonly talkable: boolean;
  plan: PlanStep[];
  /** Reservierte Plätze (Bank/Station), werden bei Abschluss freigegeben. */
  reservations: string[] = [];
  /** Kind folgt diesem NPC (Familie). */
  follower: AmbientNpc | null = null;
  leader: AmbientNpc | null = null;
  /** Hund an der Leine (wird von Animals verwaltet). */
  dogId: string | null = null;
  done = false;
  talking = false;
  chatting = false;
  private stepStarted = false;
  private stepEnds = 0;
  private lookAt = 0;
  private altAt = 0;
  private routeLap = 0;
  private routeIdx = 0;
  private seated = false;
  private rand: () => number;
  private scale: number;
  culled = false;
  /** Zeitpunkt des letzten Updates (für Low-Rate-Updates ausserhalb des Sichtfelds). */
  lastUpdate = 0;

  constructor(
    scene: Phaser.Scene,
    grid: NavGrid,
    x: number,
    y: number,
    appearance: Appearance,
    opts: { name: string; archetype: Archetype; plan: PlanStep[]; seed: number; talkable: boolean; scale?: number; fadeIn?: boolean },
  ) {
    super(scene, x, y, appearance, 'down');
    this.name = opts.name;
    this.archetype = opts.archetype;
    this.plan = opts.plan;
    this.talkable = opts.talkable;
    this.scale = opts.scale ?? 1;
    this.agent = new PathAgent(grid, x, y, WALK, opts.scale && opts.scale < 1 ? 0 : 1);
    let s = opts.seed >>> 0 || 7;
    this.rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    if (this.scale !== 1) {
      this.sprite.setScale(this.scale);
      this.shadow.setScale(this.scale);
    }
    if (opts.fadeIn) {
      this.sprite.setAlpha(0);
      this.shadow.setAlpha(0);
      scene.tweens.add({ targets: [this.sprite, this.shadow], alpha: 1, duration: 450 });
    }
  }

  get isSeated() {
    return this.seated;
  }

  /** Gesprächspartner/Spieler: anhalten und hinschauen. */
  faceTo(x: number, y: number) {
    this.faceTowards(x, y);
    this.play('idle');
  }

  /** Plan abbrechen und Karte verlassen. */
  leaveVia(exit: Point) {
    if (this.done) return;
    this.standUp();
    this.plan = [{ kind: 'exit', x: exit.x, y: exit.y }];
    this.stepStarted = false;
  }

  private standUp() {
    if (!this.seated) return;
    this.seated = false;
    this.setPosition(this.agent.x, this.agent.y);
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    this.scene.tweens.add({ targets: [this.sprite, this.shadow], alpha: 0, duration: 400, onComplete: () => this.destroy() });
  }

  /** Haupt-Update. Liefert false, wenn der NPC fertig ist. */
  update(time: number, dt: number, env: AgentEnv): boolean {
    if (this.done) return false;
    if (this.talking) return true;
    // Kind folgt dem Elternteil
    if (this.leader) return this.followLeader(dt, env);
    const step = this.plan[0];
    if (!step) {
      this.finish();
      return false;
    }
    if (!this.stepStarted) {
      this.stepStarted = true;
      this.beginStep(step, time);
    }
    if (this.runStep(step, time, dt, env)) {
      this.plan.shift();
      this.stepStarted = false;
    }
    return true;
  }

  private beginStep(step: PlanStep, time: number) {
    switch (step.kind) {
      case 'goto':
      case 'exit':
        this.standUp();
        this.agent.allowUnwalkableGoal = false;
        this.agent.speed = step.kind === 'goto' ? (step.speed ?? WALK) : WALK;
        if (!this.agent.goTo(step.x, step.y)) {
          // kein Weg → Schritt überspringen bzw. ausblenden
          this.stepEnds = time;
        }
        break;
      case 'idle':
        this.stepEnds = time + step.ms;
        if (step.facing) this.facing = step.facing;
        this.play('idle');
        this.lookAt = time + 900 + this.rand() * 1200;
        break;
      case 'pose':
        this.stepEnds = time + step.ms;
        if (step.mount) {
          this.setPosition(step.mount.x, step.mount.y);
          this.sprite.setDepth(step.mount.y + 12);
        }
        this.facing = step.facing;
        if (step.anim === 'train') this.play('train', false);
        else this.play(step.anim);
        this.altAt = time + 1600;
        break;
      case 'sit':
        this.stepEnds = time + step.ms;
        this.seated = true;
        this.facing = 'down';
        this.play('idle');
        this.setPosition(step.seat.x, step.seat.y);
        break;
      case 'chat':
        this.stepEnds = time + step.ms;
        this.chatting = true;
        this.faceTowards(step.face.x, step.face.y);
        this.play('idle');
        break;
      case 'route':
        this.routeLap = 0;
        this.routeIdx = 0;
        this.agent.speed = step.speed;
        this.agent.goTo(step.points[0].x, step.points[0].y);
        break;
    }
  }

  /** Führt einen Schritt aus; true = abgeschlossen. */
  private runStep(step: PlanStep, time: number, dt: number, env: AgentEnv): boolean {
    switch (step.kind) {
      case 'goto':
      case 'exit': {
        if (!this.agent.hasGoal) {
          if (step.kind === 'exit') this.finish();
          return true;
        }
        this.move(dt, env, step.kind === 'goto' && (step.speed ?? WALK) > 60);
        if (!this.agent.hasGoal) {
          if (step.kind === 'exit') this.finish();
          return true;
        }
        return false;
      }
      case 'idle': {
        if (step.look && time > this.lookAt) {
          this.lookAt = time + 900 + this.rand() * 1500;
          this.facing = (['left', 'right', 'down', 'up'] as Facing[])[Math.floor(this.rand() * 4)];
          this.play('idle');
        }
        return time >= this.stepEnds;
      }
      case 'pose': {
        if (step.alternate && time > this.altAt) {
          this.altAt = time + 1800;
          this.facing = this.facing === 'left' ? 'right' : 'left';
          this.play(step.anim === 'train' ? 'idle' : step.anim);
        }
        if (time >= this.stepEnds) {
          if (step.mount) {
            this.setPosition(this.agent.x, this.agent.y);
          }
          return true;
        }
        return false;
      }
      case 'sit':
        if (time >= this.stepEnds) {
          this.standUp();
          return true;
        }
        return false;
      case 'chat':
        if (time >= this.stepEnds) {
          this.chatting = false;
          return true;
        }
        return false;
      case 'route': {
        this.move(dt, env, true);
        if (!this.agent.hasGoal) {
          this.routeIdx++;
          if (this.routeIdx >= step.points.length) {
            this.routeIdx = 0;
            this.routeLap++;
            if (this.routeLap >= step.laps) return true;
          }
          const p = step.points[this.routeIdx];
          this.agent.goTo(p.x, p.y);
        }
        return false;
      }
    }
  }

  private move(dt: number, env: AgentEnv, run: boolean) {
    const r = this.agent.update(dt, env);
    if (r.facing) this.facing = r.facing;
    if (r.moving) {
      this.x = this.agent.x;
      this.y = this.agent.y;
      this.sync();
      this.play(run ? 'run' : 'walk');
    } else this.play('idle');
  }

  private followLeader(dt: number, env: AgentEnv): boolean {
    const L = this.leader!;
    if (L.done) {
      this.finish();
      return false;
    }
    // hinter dem Elternteil bleiben (etwa 18 px versetzt)
    const tx = L.x - L.agent.dirX * 18 + 10;
    const ty = L.y - L.agent.dirY * 18 + 4;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      const sp = Math.min(d, ((L.agent.speed + 12) * dt) / 1000);
      this.x += (dx / d) * sp;
      this.y += (dy / d) * sp;
      this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      this.agent.x = this.x;
      this.agent.y = this.y;
      this.sync();
      this.play('walk');
    } else {
      this.facing = L.facing;
      this.play('idle');
    }
    void env;
    return true;
  }

  /** Sichtbarkeit für Culling. */
  setCulled(c: boolean) {
    if (c === this.culled) return;
    this.culled = c;
    this.sprite.setVisible(!c);
    this.shadow.setVisible(!c);
    if (c) this.sprite.anims.pause();
    else this.sprite.anims.resume();
  }

}
