/**
 * Navigationsraster + A*-Pfadsuche für NPCs und Tiere (ohne Phaser, testbar).
 * Zellen sind 16 px gross (halbe Kachel). Eine Zelle ist begehbar, wenn eine Fussbox (14×8) mit dem Fusspunkt in
 * der Zellmitte weder eine feste Kachel noch ein statisches Objekt-Rechteck schneidet.
 * Pro Karte gecacht (statische Kollision ändert sich nicht).
 */
import type { Rect } from '../../data/objects';

export const NAV_CELL = 16;
const FOOT_W = 14;
const FOOT_H = 8;

/** Minimale Sicht auf die Kollision (CollisionWorld erfüllt dieses Interface). */
export interface StaticCollision {
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  isSolidTile(x: number, y: number): boolean;
  readonly staticRects: readonly Rect[];
}

export interface Point {
  x: number;
  y: number;
}

/** Binärer Min-Heap über (Zellindex, Priorität) – keine Objektallokation pro Knoten. */
class MinHeap {
  private idx: Int32Array;
  private pri: Float32Array;
  size = 0;

  constructor(capacity: number) {
    this.idx = new Int32Array(capacity);
    this.pri = new Float32Array(capacity);
  }

  clear() {
    this.size = 0;
  }

  push(i: number, p: number) {
    if (this.size >= this.idx.length) {
      const ni = new Int32Array(this.idx.length * 2);
      const np = new Float32Array(this.pri.length * 2);
      ni.set(this.idx);
      np.set(this.pri);
      this.idx = ni;
      this.pri = np;
    }
    let n = this.size++;
    while (n > 0) {
      const parent = (n - 1) >> 1;
      if (this.pri[parent] <= p) break;
      this.idx[n] = this.idx[parent];
      this.pri[n] = this.pri[parent];
      n = parent;
    }
    this.idx[n] = i;
    this.pri[n] = p;
  }

  pop(): number {
    const top = this.idx[0];
    const lastI = this.idx[--this.size];
    const lastP = this.pri[this.size];
    let n = 0;
    for (;;) {
      const l = n * 2 + 1;
      if (l >= this.size) break;
      const r = l + 1;
      const c = r < this.size && this.pri[r] < this.pri[l] ? r : l;
      if (this.pri[c] >= lastP) break;
      this.idx[n] = this.idx[c];
      this.pri[n] = this.pri[c];
      n = c;
    }
    this.idx[n] = lastI;
    this.pri[n] = lastP;
    return top;
  }
}

const SQRT2 = Math.SQRT2;

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cell = NAV_CELL;
  /** 1 = begehbar */
  readonly walkable: Uint8Array;
  // Wiederverwendete A*-Puffer
  private g: Float32Array;
  private came: Int32Array;
  private stamp: Uint32Array;
  private closed: Uint32Array;
  private run = 1;
  private heap: MinHeap;

  constructor(cols: number, rows: number, walkable: Uint8Array) {
    this.cols = cols;
    this.rows = rows;
    this.walkable = walkable;
    const n = cols * rows;
    this.g = new Float32Array(n);
    this.came = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.heap = new MinHeap(256);
  }

  /** Baut das Raster aus Kacheln und statischen Rechtecken (Objekt-Kollisionen). */
  static fromCollision(c: StaticCollision): NavGrid {
    const ratio = c.tileSize / NAV_CELL;
    const cols = Math.round(c.cols * ratio);
    const rows = Math.round(c.rows * ratio);
    const walk = new Uint8Array(cols * rows);
    const ts = c.tileSize;
    const wpx = c.cols * ts;
    const hpx = c.rows * ts;
    for (let cy = 0; cy < rows; cy++)
      for (let cx = 0; cx < cols; cx++) {
        // Fusspunkt = Zellmitte; Fussbox reicht 8 px nach oben
        const fx = cx * NAV_CELL + NAV_CELL / 2;
        const fy = cy * NAV_CELL + NAV_CELL / 2 + 4;
        const x0 = fx - FOOT_W / 2;
        const y0 = fy - FOOT_H;
        const x1 = fx + FOOT_W / 2;
        const y1 = fy;
        let ok = x0 >= 0 && y0 >= 0 && x1 <= wpx && y1 <= hpx;
        if (ok)
          for (let ty = Math.floor(y0 / ts); ok && ty <= Math.floor((y1 - 0.001) / ts); ty++)
            for (let tx = Math.floor(x0 / ts); tx <= Math.floor((x1 - 0.001) / ts); tx++)
              if (c.isSolidTile(tx, ty)) {
                ok = false;
                break;
              }
        walk[cy * cols + cx] = ok ? 1 : 0;
      }
    // Objekt-Rechtecke: alle Zellen sperren, deren Fussbox das Rechteck schneidet
    for (const r of c.staticRects) {
      const cx0 = Math.max(0, Math.floor((r.x - FOOT_W / 2 - NAV_CELL / 2) / NAV_CELL));
      const cx1 = Math.min(cols - 1, Math.ceil((r.x + r.w + FOOT_W / 2 - NAV_CELL / 2) / NAV_CELL));
      const cy0 = Math.max(0, Math.floor((r.y - 4 - NAV_CELL / 2) / NAV_CELL));
      const cy1 = Math.min(rows - 1, Math.ceil((r.y + r.h + FOOT_H - 4 - NAV_CELL / 2) / NAV_CELL));
      for (let cy = cy0; cy <= cy1; cy++)
        for (let cx = cx0; cx <= cx1; cx++) {
          const fx = cx * NAV_CELL + NAV_CELL / 2;
          const fy = cy * NAV_CELL + NAV_CELL / 2 + 4;
          if (fx - FOOT_W / 2 < r.x + r.w && fx + FOOT_W / 2 > r.x && fy - FOOT_H < r.y + r.h && fy > r.y) walk[cy * cols + cx] = 0;
        }
    }
    return new NavGrid(cols, rows, walk);
  }

  /** Pixel-Fusspunkt einer Zelle. */
  cellPoint(cx: number, cy: number): Point {
    return { x: cx * NAV_CELL + NAV_CELL / 2, y: cy * NAV_CELL + NAV_CELL / 2 + 4 };
  }

  cellOf(x: number, y: number): { cx: number; cy: number } {
    return { cx: Math.floor(x / NAV_CELL), cy: Math.floor((y - 4) / NAV_CELL) };
  }

  isWalkableCell(cx: number, cy: number): boolean {
    return cx >= 0 && cy >= 0 && cx < this.cols && cy < this.rows && this.walkable[cy * this.cols + cx] === 1;
  }

  isWalkableAt(x: number, y: number): boolean {
    const { cx, cy } = this.cellOf(x, y);
    return this.isWalkableCell(cx, cy);
  }

  /** Nächste begehbare Zelle (Spiralsuche). */
  nearestWalkable(x: number, y: number, maxRadius = 12): Point | null {
    const { cx, cy } = this.cellOf(x, y);
    if (this.isWalkableCell(cx, cy)) return this.cellPoint(cx, cy);
    for (let r = 1; r <= maxRadius; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (this.isWalkableCell(cx + dx, cy + dy)) return this.cellPoint(cx + dx, cy + dy);
        }
    return null;
  }

  /** Zufällige begehbare Position in einem Radius (Pixel) – deterministisch über `rand`. */
  randomWalkableNear(x: number, y: number, radiusPx: number, rand: () => number, tries = 12): Point | null {
    for (let i = 0; i < tries; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * radiusPx;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      if (this.isWalkableAt(px, py)) {
        const { cx, cy } = this.cellOf(px, py);
        return this.cellPoint(cx, cy);
      }
    }
    return null;
  }

  /** Sichtlinie auf dem Raster (Supercover-Linie, keine Ecken schneiden). */
  lineOfSight(ax: number, ay: number, bx: number, by: number): boolean {
    let { cx: x0, cy: y0 } = this.cellOf(ax, ay);
    const { cx: x1, cy: y1 } = this.cellOf(bx, by);
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let steps = dx + dy + 1;
    while (steps-- > 0) {
      if (!this.isWalkableCell(x0, y0)) return false;
      if (x0 === x1 && y0 === y1) return true;
      const e2 = 2 * err;
      if (e2 > -dy && e2 < dx) {
        // diagonaler Schritt: beide Nachbarn müssen frei sein
        if (!this.isWalkableCell(x0 + sx, y0) || !this.isWalkableCell(x0, y0 + sy)) return false;
        err -= dy;
        x0 += sx;
        err += dx;
        y0 += sy;
      } else if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      } else {
        err += dx;
        y0 += sy;
      }
    }
    return true;
  }

  /**
   * A* von (ax, ay) nach (bx, by) in Pixeln. Liefert geglättete Wegpunkte (ohne Start) oder null.
   * Unbegehbare Start-/Zielpunkte werden auf die nächste begehbare Zelle verschoben.
   */
  findPath(ax: number, ay: number, bx: number, by: number, maxExpanded = 6000): Point[] | null {
    const start = this.isWalkableAt(ax, ay) ? this.cellOf(ax, ay) : (() => {
      const p = this.nearestWalkable(ax, ay, 4);
      return p ? this.cellOf(p.x, p.y) : null;
    })();
    const goalP = this.isWalkableAt(bx, by) ? { x: bx, y: by } : this.nearestWalkable(bx, by, 8);
    if (!start || !goalP) return null;
    const goal = this.cellOf(goalP.x, goalP.y);
    const cols = this.cols;
    const si = start.cy * cols + start.cx;
    const gi = goal.cy * cols + goal.cx;
    if (si === gi) return [goalP];

    const run = ++this.run;
    const heap = this.heap;
    heap.clear();
    this.g[si] = 0;
    this.stamp[si] = run;
    this.came[si] = -1;
    heap.push(si, this.h(start.cx, start.cy, goal.cx, goal.cy));
    let expanded = 0;
    let found = false;
    while (heap.size > 0) {
      const cur = heap.pop();
      if (this.closed[cur] === run) continue;
      this.closed[cur] = run;
      if (cur === gi) {
        found = true;
        break;
      }
      if (++expanded > maxExpanded) break;
      const cx = cur % cols;
      const cy = (cur - cx) / cols;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (!this.isWalkableCell(nx, ny)) continue;
          if (dx && dy && (!this.isWalkableCell(cx + dx, cy) || !this.isWalkableCell(cx, cy + dy))) continue;
          const ni = ny * cols + nx;
          if (this.closed[ni] === run) continue;
          const ng = this.g[cur] + (dx && dy ? SQRT2 : 1);
          if (this.stamp[ni] !== run || ng < this.g[ni]) {
            this.stamp[ni] = run;
            this.g[ni] = ng;
            this.came[ni] = cur;
            heap.push(ni, ng + this.h(nx, ny, goal.cx, goal.cy));
          }
        }
    }
    if (!found) return null;
    // Pfad rekonstruieren
    const cells: number[] = [];
    for (let c = gi; c !== -1; c = this.came[c]) cells.push(c);
    cells.reverse();
    const raw = cells.map((c) => this.cellPoint(c % cols, Math.floor(c / cols)));
    raw[raw.length - 1] = goalP;
    return this.smooth({ x: ax, y: ay }, raw);
  }

  private h(ax: number, ay: number, bx: number, by: number) {
    const dx = Math.abs(ax - bx);
    const dy = Math.abs(ay - by);
    return dx + dy + (SQRT2 - 2) * Math.min(dx, dy);
  }

  /** String-Pulling: überspringt Wegpunkte mit freier Sichtlinie. */
  smooth(from: Point, pts: Point[]): Point[] {
    if (pts.length <= 1) return pts;
    const out: Point[] = [];
    let anchor = from;
    let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.lineOfSight(anchor.x, anchor.y, pts[j].x, pts[j].y)) j--;
      out.push(pts[j]);
      anchor = pts[j];
      i = j + 1;
    }
    return out;
  }
}

const cache = new Map<string, NavGrid>();

/** Raster pro Karte cachen (Schlüssel enthält die Anzahl statischer Rechtecke als einfache Versionierung). */
export function navGridFor(mapId: string, c: StaticCollision): NavGrid {
  const key = `${mapId}:${c.cols}x${c.rows}:${c.staticRects.length}`;
  let g = cache.get(key);
  if (!g) {
    g = NavGrid.fromCollision(c);
    cache.set(key, g);
  }
  return g;
}
