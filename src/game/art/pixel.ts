/**
 * Pixel-Art-Werkzeuge: Zeichenprimitive auf Ganzzahl-Pixeln, Farbhelfer, deterministischer Zufall und Palette.
 * Alle Grafiken in FitTown werden zur Laufzeit mit diesen Helfern erzeugt (keine externen Bilddateien).
 */

export type Color = string;

/** Deterministischer Zufallsgenerator (Mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Einfacher String-Hash für Seeds. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join('');
}

/** Hellt (amount > 0) oder dunkelt (amount < 0) eine Farbe ab. amount in [-1, 1]. */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  if (amount >= 0) return rgbToHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount);
  const f = 1 + amount;
  return rgbToHex(r * f, g * f, b * f);
}

/** Dunkelt ab und verschiebt leicht Richtung Violett – wirkt bei Pixel-Art natürlicher als reines Schwarz. */
export function shadow(hex: string, amount = 0.25): string {
  const [r, g, b] = hexToRgb(hex);
  const f = 1 - amount;
  return rgbToHex(r * f - 4, g * f - 6, b * f + 6);
}

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Erzeugt ein Canvas (DOM). */
export function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const ctx = c.getContext('2d');
  if (ctx) ctx.imageSmoothingEnabled = false;
  return c;
}

/**
 * Pixel-Pinsel. Alle Koordinaten werden auf ganze Pixel gerundet und um (ox, oy) verschoben.
 */
export class Px {
  readonly ctx: CanvasRenderingContext2D;
  ox: number;
  oy: number;

  constructor(ctx: CanvasRenderingContext2D, ox = 0, oy = 0) {
    this.ctx = ctx;
    this.ox = ox;
    this.oy = oy;
    ctx.imageSmoothingEnabled = false;
  }

  /** Verschobener Pinsel (für Teilgrafiken). */
  at(dx: number, dy: number): Px {
    return new Px(this.ctx, this.ox + dx, this.oy + dy);
  }

  rect(x: number, y: number, w: number, h: number, color: Color): this {
    if (w <= 0 || h <= 0) return this;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(this.ox + x), Math.round(this.oy + y), Math.round(w), Math.round(h));
    return this;
  }

  px(x: number, y: number, color: Color): this {
    return this.rect(x, y, 1, 1, color);
  }

  hline(x: number, y: number, w: number, color: Color): this {
    return this.rect(x, y, w, 1, color);
  }

  vline(x: number, y: number, h: number, color: Color): this {
    return this.rect(x, y, 1, h, color);
  }

  /** Rechteck-Umriss (1 px). */
  outline(x: number, y: number, w: number, h: number, color: Color): this {
    this.hline(x, y, w, color);
    this.hline(x, y + h - 1, w, color);
    this.vline(x, y, h, color);
    this.vline(x + w - 1, y, h, color);
    return this;
  }

  /** Rechteck mit abgerundeten (1 px abgeschnittenen) Ecken. */
  roundRect(x: number, y: number, w: number, h: number, color: Color, radius = 1): this {
    for (let i = 0; i < h; i++) {
      let inset = 0;
      if (i < radius) inset = radius - i;
      else if (i >= h - radius) inset = i - (h - radius) + 1;
      this.hline(x + inset, y + i, w - inset * 2, color);
    }
    return this;
  }

  /** Gefüllte Ellipse (pixelgenau). */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: Color): this {
    for (let y = -ry; y <= ry; y++) {
      const t = 1 - (y * y) / (ry * ry + 0.0001);
      if (t < 0) continue;
      const half = Math.round(rx * Math.sqrt(t));
      this.hline(cx - half, cy + y, half * 2 + 1, color);
    }
    return this;
  }

  circle(cx: number, cy: number, r: number, color: Color): this {
    return this.ellipse(cx, cy, r, r, color);
  }

  /** Linie (Bresenham). */
  line(x0: number, y0: number, x1: number, y1: number, color: Color): this {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
    return this;
  }

  /** Schachbrett-Dithering zweier Farben. */
  dither(x: number, y: number, w: number, h: number, a: Color, b: Color): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, (i + j) % 2 === 0 ? a : b);
    return this;
  }

  /** Verstreute Einzelpixel (Textur). */
  speckle(x: number, y: number, w: number, h: number, colors: Color[], density: number, rand: () => number): this {
    const count = Math.round(w * h * density);
    for (let i = 0; i < count; i++) {
      const c = colors[Math.floor(rand() * colors.length)];
      this.px(x + Math.floor(rand() * w), y + Math.floor(rand() * h), c);
    }
    return this;
  }

  /** Weicher Bodenschatten (Ellipse mit Transparenz). */
  groundShadow(cx: number, cy: number, rx: number, ry: number, alpha = 0.22): this {
    return this.ellipse(cx, cy, rx, ry, `rgba(40,30,50,${alpha})`);
  }

  /** Zeichnet eine Pixelmatrix: jede Zeile ein String, Zeichen → Farbe laut Map ('.' oder ' ' = transparent). */
  sprite(x: number, y: number, rows: string[], colors: Record<string, Color>): this {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.' || ch === ' ') continue;
        const c = colors[ch];
        if (c) this.px(x + i, y + j, c);
      }
    });
    return this;
  }

  clear(x: number, y: number, w: number, h: number): this {
    this.ctx.clearRect(Math.round(this.ox + x), Math.round(this.oy + y), w, h);
    return this;
  }
}

/**
 * Zentrale Palette: warme, natürliche Töne. Alle Grafiken sollen sich daraus bedienen,
 * damit der Stil einheitlich bleibt.
 */
export const PAL = {
  outline: '#3b2f3a',
  outlineSoft: '#5a4a52',
  shadowInk: 'rgba(40,30,50,0.25)',

  grass: '#7fb85e',
  grassLight: '#94c96d',
  grassDark: '#6aa24f',
  grassDeep: '#558a42',
  flowerPink: '#f2a7b8',
  flowerYellow: '#f7d774',
  flowerWhite: '#f6f1e4',
  flowerBlue: '#8fb8e8',

  stone: '#d8c9a3',
  stoneLight: '#e6dabb',
  stoneDark: '#bfae86',
  stoneDeep: '#a8976f',
  sidewalk: '#cfc6b4',
  sidewalkLight: '#ddd6c6',
  sidewalkDark: '#b7ad99',

  dirt: '#c9a273',
  dirtLight: '#d8b588',
  dirtDark: '#ad8659',

  sand: '#e8d4a2',
  track: '#c4664a',
  trackLight: '#d27a5c',
  trackDark: '#a9533b',
  trackLine: '#f3ead8',

  water: '#5fa8c9',
  waterLight: '#86c4de',
  waterDark: '#4a8db0',
  waterFoam: '#d9f0f7',

  wood: '#a86f43',
  woodLight: '#c08557',
  woodDark: '#87542f',
  woodDeep: '#6b4024',
  floorWood: '#c99a6b',
  floorWoodLight: '#d7aa7b',
  floorWoodDark: '#b0835a',

  roofRed: '#b9563f',
  roofRedLight: '#cc6c52',
  roofRedDark: '#97422f',
  roofBlue: '#4c6b8c',
  roofBlueLight: '#5f80a3',
  roofBlueDark: '#3b5672',
  roofGreen: '#5c8a5a',
  roofGreenLight: '#6f9f6b',
  roofGreenDark: '#486f47',

  wallPeach: '#ecc7a0',
  wallPeachDark: '#d6ab82',
  wallGrey: '#aebccb',
  wallGreyDark: '#94a3b5',
  wallCream: '#efdca4',
  wallCreamDark: '#d9c287',
  wallWhite: '#f3ede0',

  windowGlass: '#7fb3cf',
  windowGlassLight: '#b5dcef',
  windowFrame: '#f6f1e4',
  door: '#7a5134',
  doorDark: '#5e3c25',

  metal: '#9aa3ad',
  metalLight: '#c4cbd3',
  metalDark: '#6c7480',
  rubber: '#3f3d47',
  rubberLight: '#55525f',

  signBg: '#f6ebcf',
  signText: '#4a3b32',

  leaf: '#5f9c4a',
  leafLight: '#7db862',
  leafDark: '#467a37',
  leafDeep: '#355e2a',
  trunk: '#7a5134',
  blossom: '#f0b3c4',
  blossomLight: '#f8d2dc',

  red: '#d0573f',
  orange: '#e8904a',
  yellow: '#f2c94c',
  green: '#6fbf73',
  blue: '#5c9bd6',
  purple: '#9b7fc9',
  pink: '#e98fb0',
  white: '#fbf7ee',
  cream: '#f4ead2',
  black: '#2b2433',
} as const;
