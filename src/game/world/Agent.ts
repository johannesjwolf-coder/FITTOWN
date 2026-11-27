/**
 * Bewegungs-Agent für Figuren (NPCs, Passanten): folgt A*-Pfaden, weicht dem Spieler und anderen Agenten aus,
 * wartet kurz, tritt zur Seite und plant bei Bedarf neu. Keine Teleports.
 */
import type { Rect } from '../../data/objects';
import type { Facing } from '../../types/game';
import type { NavGrid, Point } from './NavGrid';

export interface AgentBody {
  x: number;
  y: number;
  /** Höhere Priorität muss nicht ausweichen (wichtige NPCs > Passanten > Kinder). */
  priority: number;
  /** Aktuelle Bewegungsrichtung (normiert, 0 wenn steht). */
  dirX: number;
  dirY: number;
}

export interface AgentEnv {
  playerBox: Rect;
  bodies: readonly AgentBody[];
  now: number;
}

export interface MoveResult {
  moving: boolean;
  arrived: boolean;
  facing: Facing | null;
}

const RESULT: MoveResult = { moving: false, arrived: false, facing: null };

export class PathAgent implements AgentBody {
  x: number;
  y: number;
  priority: number;
  dirX = 0;
  dirY = 0;
  speed: number;
  private grid: NavGrid;
  private path: Point[] = [];
  private pi = 0;
  private goal: Point | null = null;
  private blockedMs = 0;
  private ghostUntil = 0;
  private side: Point | null = null;
  private progressRef = 0;
  private progressMs = 0;
  /** Darf durch nicht begehbare Zellen (z. B. auf ein Laufband steigen) – nur für den letzten Schritt. */
  allowUnwalkableGoal = false;

  constructor(grid: NavGrid, x: number, y: number, speed: number, priority: number) {
    this.grid = grid;
    this.x = x;
    this.y = y;
    this.speed = speed;
    this.priority = priority;
  }

  get hasGoal() {
    return this.goal !== null;
  }

  get target(): Point | null {
    return this.goal;
  }

  /** Neues Ziel setzen. Liefert false, wenn kein Weg existiert. */
  goTo(x: number, y: number): boolean {
    const path = this.grid.findPath(this.x, this.y, x, y);
    if (!path || !path.length) {
      this.goal = null;
      this.path = [];
      return false;
    }
    if (this.allowUnwalkableGoal) path[path.length - 1] = { x, y };
    this.goal = { x, y };
    this.path = path;
    this.pi = 0;
    this.blockedMs = 0;
    this.side = null;
    this.progressRef = Infinity;
    this.progressMs = 0;
    return true;
  }

  /** Feste Route ohne Pfadsuche (z. B. Laufbahn – Punkte liegen auf freiem Gelände). */
  follow(points: Point[]) {
    this.path = points.slice();
    this.pi = 0;
    this.goal = points[points.length - 1] ?? null;
    this.blockedMs = 0;
    this.side = null;
  }

  stop() {
    this.goal = null;
    this.path = [];
    this.dirX = 0;
    this.dirY = 0;
  }

  private conflict(nx: number, ny: number, env: AgentEnv, ignoreBodies: boolean): boolean {
    const pb = env.playerBox;
    // eigene Fussbox an der neuen Position (14×8), Spielerbox mit kleinem Abstand
    if (nx + 7 > pb.x - 3 && nx - 7 < pb.x + pb.w + 3 && ny > pb.y - 3 && ny - 8 < pb.y + pb.h + 3) return true;
    if (ignoreBodies) return false;
    for (const b of env.bodies) {
      if (b === this || b.priority < this.priority) continue;
      const dx = b.x - nx;
      const dy = b.y - ny;
      if (dx * dx + dy * dy < 13 * 13) {
        // nur blockieren, wenn der andere vor uns ist
        if (dx * this.dirX + dy * this.dirY > 0 || (this.dirX === 0 && this.dirY === 0)) return true;
      }
    }
    return false;
  }

  /** Bewegungsschritt. dtMs in Millisekunden. */
  update(dtMs: number, env: AgentEnv): MoveResult {
    RESULT.moving = false;
    RESULT.arrived = false;
    RESULT.facing = null;
    if (!this.goal || this.pi >= this.path.length) {
      if (this.goal) {
        this.goal = null;
        RESULT.arrived = true;
      }
      this.dirX = 0;
      this.dirY = 0;
      return RESULT;
    }
    const target = this.side ?? this.path[this.pi];
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);
    const step = (this.speed * dtMs) / 1000;
    if (dist <= Math.max(1, step)) {
      this.x = target.x;
      this.y = target.y;
      if (this.side) this.side = null;
      else this.pi++;
      this.progressRef = Infinity;
      this.progressMs = 0;
      if (this.pi >= this.path.length) {
        this.goal = null;
        this.dirX = 0;
        this.dirY = 0;
        RESULT.arrived = true;
        return RESULT;
      }
      RESULT.moving = true;
      return RESULT;
    }
    const ux = dx / dist;
    const uy = dy / dist;
    this.dirX = ux;
    this.dirY = uy;
    const nx = this.x + ux * step;
    const ny = this.y + uy * step;
    const ghost = env.now < this.ghostUntil;
    if (this.conflict(nx, ny, env, ghost)) {
      this.blockedMs += dtMs;
      if (this.blockedMs > 450 && !this.side) {
        // rechts ausweichen (dann links)
        for (const sgn of [1, -1]) {
          const sx = this.x - uy * 14 * sgn;
          const sy = this.y + ux * 14 * sgn;
          if (this.grid.isWalkableAt(sx, sy) && !this.conflict(sx, sy, env, false)) {
            this.side = { x: sx, y: sy };
            this.blockedMs = 0;
            break;
          }
        }
      }
      if (this.blockedMs > 1600) {
        // nicht dauerhaft blockieren: kurz "durchschlüpfen" (nur gegenüber anderen NPCs)
        this.ghostUntil = env.now + 900;
        this.blockedMs = 0;
      }
      RESULT.facing = Math.abs(ux) > Math.abs(uy) ? (ux > 0 ? 'right' : 'left') : uy > 0 ? 'down' : 'up';
      return RESULT;
    }
    this.blockedMs = 0;
    this.x = nx;
    this.y = ny;
    // Fortschritt überwachen: hängt der Agent fest → neu planen
    if (dist < this.progressRef - 2) {
      this.progressRef = dist;
      this.progressMs = 0;
    } else {
      this.progressMs += dtMs;
      if (this.progressMs > 2500 && this.goal) {
        const g = this.goal;
        this.goTo(g.x, g.y);
      }
    }
    RESULT.moving = true;
    RESULT.facing = Math.abs(ux) > Math.abs(uy) * 1.05 ? (ux > 0 ? 'right' : 'left') : uy > 0 ? 'down' : 'up';
    return RESULT;
  }
}
