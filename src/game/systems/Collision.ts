/**
 * Kollision ohne Physik-Engine: Raster aus Bodenkacheln + statische Objekt-Rechtecke + dynamische Hindernisse.
 * Bewegung wird achsenweise aufgelöst, sodass man an Wänden entlanggleitet.
 */
import type { Rect } from '../../data/objects';

export const rectsOverlap = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const pointInRect = (px: number, py: number, r: Rect) => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;

export class CollisionWorld {
  readonly tileSize: number;
  readonly cols: number;
  readonly rows: number;
  private solid: Uint8Array;
  private rects: Rect[] = [];
  /** Zellenindex → Rechtecke, für schnelle Abfragen. */
  private buckets = new Map<number, Rect[]>();
  private bucketSize = 128;
  dynamic: () => Rect[] = () => [];

  constructor(cols: number, rows: number, tileSize = 32) {
    this.cols = cols;
    this.rows = rows;
    this.tileSize = tileSize;
    this.solid = new Uint8Array(cols * rows);
  }

  get width() {
    return this.cols * this.tileSize;
  }

  get height() {
    return this.rows * this.tileSize;
  }

  setSolidTile(x: number, y: number, solid: boolean) {
    if (x >= 0 && y >= 0 && x < this.cols && y < this.rows) this.solid[y * this.cols + x] = solid ? 1 : 0;
  }

  isSolidTile(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return true;
    return this.solid[y * this.cols + x] === 1;
  }

  addRect(r: Rect) {
    if (r.w <= 0 || r.h <= 0) return;
    this.rects.push(r);
    const bs = this.bucketSize;
    for (let by = Math.floor(r.y / bs); by <= Math.floor((r.y + r.h) / bs); by++)
      for (let bx = Math.floor(r.x / bs); bx <= Math.floor((r.x + r.w) / bs); bx++) {
        const k = by * 1000 + bx;
        let list = this.buckets.get(k);
        if (!list) this.buckets.set(k, (list = []));
        list.push(r);
      }
  }

  get staticRects(): readonly Rect[] {
    return this.rects;
  }

  /** Ist ein Rechteck (Fussbox) blockiert? `ignore` = eigene dynamische Box. */
  blocked(box: Rect, ignore?: Rect): boolean {
    if (box.x < 0 || box.y < 0 || box.x + box.w > this.width || box.y + box.h > this.height) return true;
    const ts = this.tileSize;
    const x0 = Math.floor(box.x / ts);
    const x1 = Math.floor((box.x + box.w - 0.001) / ts);
    const y0 = Math.floor(box.y / ts);
    const y1 = Math.floor((box.y + box.h - 0.001) / ts);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.isSolidTile(x, y)) return true;
    const bs = this.bucketSize;
    for (let by = Math.floor(box.y / bs); by <= Math.floor((box.y + box.h) / bs); by++)
      for (let bx = Math.floor(box.x / bs); bx <= Math.floor((box.x + box.w) / bs); bx++) {
        const list = this.buckets.get(by * 1000 + bx);
        if (list) for (const r of list) if (rectsOverlap(box, r)) return true;
      }
    for (const r of this.dynamic()) if (r !== ignore && rectsOverlap(box, r)) return true;
    return false;
  }

  /**
   * Bewegt eine Box um (dx, dy) und löst Kollisionen achsenweise auf. Liefert die tatsächliche Verschiebung.
   * Grosse Schritte werden unterteilt, damit dünne Hindernisse nicht übersprungen werden.
   */
  move(box: Rect, dx: number, dy: number, ignore?: Rect): { dx: number; dy: number } {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
    const sx = dx / steps;
    const sy = dy / steps;
    let mx = 0;
    let my = 0;
    const b = { ...box };
    for (let i = 0; i < steps; i++) {
      if (sx) {
        b.x += sx;
        if (this.blocked(b, ignore)) b.x -= sx;
        else mx += sx;
      }
      if (sy) {
        b.y += sy;
        if (this.blocked(b, ignore)) b.y -= sy;
        else my += sy;
      }
    }
    return { dx: mx, dy: my };
  }
}
