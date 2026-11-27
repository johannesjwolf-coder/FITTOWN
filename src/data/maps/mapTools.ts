/**
 * Hilfsmittel zum Aufbau der Kartenböden in den Kartendateien.
 */
export class Ground {
  readonly w: number;
  readonly h: number;
  private cells: string[][];

  constructor(w: number, h: number, fill: string) {
    this.w = w;
    this.h = h;
    this.cells = Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
  }

  set(x: number, y: number, ch: string): this {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y][x] = ch;
    return this;
  }

  get(x: number, y: number): string | undefined {
    return this.cells[y]?.[x];
  }

  fill(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, ch);
    return this;
  }

  /** Füllt alle Zellen, für die `pred` wahr ist. */
  where(pred: (x: number, y: number, cur: string) => boolean, ch: string): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (pred(x, y, this.cells[y][x])) this.cells[y][x] = ch;
    return this;
  }

  /** Verstreut ein Zeichen deterministisch über passende Zellen. */
  sprinkle(ch: string, onlyOn: string, density: number, seed: number): this {
    let s = seed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.cells[y][x] === onlyOn && rand() < density) this.cells[y][x] = ch;
    return this;
  }

  rows(): string[] {
    return this.cells.map((r) => r.join(''));
  }
}

/** Innenraum-Grundriss: Wandkrone, zwei Reihen Wandfläche, Boden, untere Wand mit Tür(en). */
export function interiorGround(w: number, h: number, wallCh: string, floorCh: string, doorXs: number[]): Ground {
  const g = new Ground(w, h, 'W');
  g.fill(1, 1, w - 2, 2, wallCh);
  g.fill(1, 3, w - 2, h - 4, floorCh);
  for (const x of doorXs) g.set(x, h - 1, 'D');
  return g;
}

/** Ist (x, y) innerhalb eines abgerundeten Rechtecks (inklusive Grenzen)? */
export function inRoundRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x;
  const cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r + 0.5;
}
