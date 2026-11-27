/**
 * Pixel-Art für Innenräume: Zuhause, Fitnessstudio, Supermarkt.
 * Perspektive: Top-down 3/4 – sichtbare Oberseite + Vorderseite. Hohe Möbel stehen an der Rückwand; ihr
 * Kollisionsbereich ist die untere Partie, der obere Teil ragt vor die Wand.
 */
import type { ObjectDrawer } from './index';
import { createCanvas, hashString, hexToRgb, mix, mulberry32, PAL, Px, shade, shadow } from './pixel';
import { OBJECT_MAP } from '../../data/objects';
import { drawTextCentered } from './font';

// ───────────────────────────── Helfer ─────────────────────────────

const INK = hexToRgb(PAL.outline);

/** Automatische Silhouetten-Kontur (dunkel getönte Nachbarfarbe). */
function applyOutline(canvas: HTMLCanvasElement, strength = 0.72): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const out = new Uint8ClampedArray(d);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 90;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] > 90) continue;
      let n = -1;
      for (const [dx, dy] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ])
        if (solid(x + dx, y + dy)) {
          n = ((y + dy) * w + x + dx) * 4;
          break;
        }
      if (n < 0) continue;
      out[i] = d[n] + (INK[0] - d[n]) * strength;
      out[i + 1] = d[n + 1] + (INK[1] - d[n + 1]) * strength;
      out[i + 2] = d[n + 2] + (INK[2] - d[n + 2]) * strength;
      out[i + 3] = 255;
    }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
}

type DrawFn = (p: Px, frame: number, rand: () => number) => void;

/**
 * Baut einen Drawer: zeichnet in ein temporäres Canvas in Objektgrösse, setzt optional die Kontur und
 * überträgt das Ergebnis an die Pinselposition.
 */
function obj(id: string, draw: DrawFn, opts: { outline?: boolean; strength?: number } = {}): ObjectDrawer {
  return (target, frame) => {
    const def = OBJECT_MAP[id];
    const c = createCanvas(def?.w ?? 32, def?.h ?? 32);
    const p = new Px(c.getContext('2d')!);
    draw(p, frame, mulberry32(hashString(id) + frame * 7919));
    if (opts.outline !== false) applyOutline(c, opts.strength);
    target.ctx.drawImage(c, Math.round(target.ox), Math.round(target.oy));
  };
}

/** Holzmaserung als horizontale Linien. */
function grainH(p: Px, x: number, y: number, w: number, h: number, color: string, rand: () => number, gap = 4): void {
  for (let yy = y + 2; yy < y + h - 1; yy += gap) {
    const sx = x + Math.floor(rand() * 6);
    const len = Math.floor(w * (0.3 + rand() * 0.5));
    p.hline(sx, yy, Math.min(len, x + w - sx - 1), color);
  }
}

const WOOD = PAL.wood;
const WOOD_L = PAL.woodLight;
const WOOD_D = PAL.woodDark;
const WOOD_DD = PAL.woodDeep;
const METAL = PAL.metal;
const METAL_L = PAL.metalLight;
const METAL_D = PAL.metalDark;
const RUBBER = PAL.rubber;
const RUBBER_L = PAL.rubberLight;
const WHITE = PAL.white;
const CREAM = PAL.cream;
const SAGE = '#8fb39a';
const SAGE_D = '#73977f';
const SAGE_L = '#a9c8b2';
const COUNTER_TOP = '#d9b48a';
const GLASS = 'rgba(160,210,235,0.2)';
const GYM_TEAL = '#3f8d8a';
const GYM_TEAL_D = '#2f6f6d';

// ───────────────────────────── Zuhause ─────────────────────────────

const bed = obj('bed', (p, _f, rand) => {
  // Rahmen
  p.rect(1, 3, 62, 75, WOOD);
  // Kopfteil
  p.rect(1, 1, 62, 16, WOOD_D);
  p.rect(2, 2, 60, 3, WOOD_L);
  for (let x = 8; x < 60; x += 8) p.vline(x, 6, 10, WOOD_DD);
  p.hline(1, 16, 62, WOOD_DD);
  // Matratze / Laken
  p.rect(4, 16, 56, 54, '#f3ecdc');
  // Kissen
  for (const x of [6, 33]) {
    p.roundRect(x, 18, 25, 11, WHITE, 2);
    p.hline(x + 2, 27, 21, '#ddd3c0');
    p.hline(x + 3, 19, 10, '#ffffff');
  }
  // Decke mit Quilt-Muster
  const q = '#6aa3b5';
  const qL = '#86bccb';
  const qD = '#4f8799';
  p.rect(3, 33, 58, 38, q);
  p.rect(3, 31, 58, 4, '#f3ecdc');
  p.hline(3, 34, 58, '#ddd3c0');
  for (let yy = 37; yy < 70; yy += 8)
    for (let xx = 5; xx < 58; xx += 8) {
      if (((xx + yy) / 8) % 2 < 1) p.rect(xx, yy, 6, 6, qL);
      p.px(xx + 6, yy + 6, qD);
    }
  p.vline(60, 35, 36, qD);
  p.hline(3, 70, 58, qD);
  // Fussteil (Vorderseite)
  p.rect(1, 71, 62, 7, WOOD_D);
  p.hline(1, 71, 62, WOOD);
  grainH(p, 2, 72, 60, 5, WOOD_DD, rand, 3);
  p.rect(2, 78, 4, 2, WOOD_DD).rect(58, 78, 4, 2, WOOD_DD);
});

const wardrobe = obj('wardrobe', (p) => {
  p.rect(2, 2, 60, 6, WOOD_L); // Oberseite
  p.hline(2, 2, 60, shade(WOOD_L, 0.2));
  p.rect(2, 8, 60, 66, WOOD);
  p.rect(2, 8, 60, 3, WOOD_D); // Gesims
  // Türen
  for (const x of [5, 33]) {
    p.rect(x, 13, 26, 44, WOOD_L);
    p.rect(x + 2, 15, 22, 40, WOOD);
    p.vline(x + 2, 15, 40, WOOD_D);
    p.hline(x + 2, 15, 22, WOOD_D);
    p.vline(x + 25, 13, 44, WOOD_D);
  }
  p.vline(31, 11, 47, WOOD_DD);
  p.vline(32, 11, 47, WOOD_D);
  // Griffe
  p.rect(27, 33, 2, 6, METAL_L).rect(35, 33, 2, 6, METAL_L);
  p.px(27, 38, METAL_D).px(35, 38, METAL_D);
  // Schublade
  p.rect(5, 60, 54, 10, WOOD_L);
  p.rect(6, 61, 52, 8, WOOD);
  p.rect(28, 64, 8, 2, METAL_L);
  // Sockel
  p.rect(2, 74, 60, 4, WOOD_DD);
  p.rect(3, 78, 4, 1, WOOD_DD).rect(57, 78, 4, 1, WOOD_DD);
});

const fridge = obj('fridge', (p) => {
  const body = '#e3ecec';
  const side = '#c4d1d3';
  p.rect(2, 2, 28, 4, '#f3f7f7');
  p.rect(2, 6, 28, 56, body);
  p.vline(29, 6, 56, side);
  p.vline(2, 6, 56, '#f3f7f7');
  p.hline(2, 24, 28, '#9fb0b3');
  p.hline(2, 25, 28, '#f3f7f7');
  // Griffe
  p.rect(24, 12, 2, 9, METAL_D);
  p.rect(24, 28, 2, 14, METAL_D);
  p.vline(24, 12, 9, METAL_L).vline(24, 28, 14, METAL_L);
  // Magnete & Notiz
  p.rect(6, 30, 7, 8, '#fbf3c8');
  p.hline(7, 32, 5, '#c9b98a').hline(7, 34, 4, '#c9b98a');
  p.rect(9, 29, 2, 2, PAL.red);
  p.rect(15, 33, 3, 3, PAL.blue);
  p.rect(7, 12, 3, 3, PAL.yellow);
  // Sockelgitter
  p.rect(3, 58, 26, 4, '#9fb0b3');
  for (let x = 4; x < 28; x += 2) p.vline(x, 59, 2, '#7c8d90');
});

/** Gemeinsame Küchenzeile: Fliesenspiegel, Arbeitsplatte, Fronten. */
function kitchenUnit(p: Px, rand: () => number, fronts: 'doors' | 'oven' | 'sink'): void {
  // Fliesenspiegel (Wand)
  p.rect(0, 5, 32, 13, '#c9d5d2');
  for (let y = 6; y < 18; y += 4)
    for (let x = 0; x < 32; x += 8) {
      const ox = (y / 4) % 2 === 0 ? 0 : 4;
      p.rect(x + ox - 4, y, 7, 3, '#eef3f1');
      p.px(x + ox + 2, y + 3, '#c9d5d2');
    }
  // Arbeitsplatte
  p.rect(0, 18, 32, 7, COUNTER_TOP);
  p.hline(0, 18, 32, shade(COUNTER_TOP, 0.2));
  p.hline(0, 24, 32, shadow(COUNTER_TOP, 0.22));
  grainH(p, 0, 19, 32, 5, shadow(COUNTER_TOP, 0.08), rand, 2);
  // Front
  p.rect(0, 25, 32, 20, SAGE);
  p.hline(0, 25, 32, SAGE_D);
  if (fronts === 'oven') {
    p.rect(3, 27, 26, 3, SAGE_D);
    for (const x of [6, 11, 20, 25]) p.rect(x, 28, 2, 1, WHITE);
    p.rect(3, 31, 26, 12, '#3f3d47');
    p.rect(5, 33, 22, 7, '#2b2433');
    p.rect(6, 34, 10, 2, 'rgba(255,190,120,0.45)');
    p.hline(5, 32, 22, METAL_L);
    p.hline(6, 33, 20, METAL_D);
  } else {
    p.rect(2, 27, 13, 16, SAGE_L);
    p.rect(17, 27, 13, 16, SAGE_L);
    p.rect(3, 28, 11, 14, SAGE);
    p.rect(18, 28, 11, 14, SAGE);
    p.rect(12, 33, 1, 4, WOOD_D).rect(19, 33, 1, 4, WOOD_D);
  }
  // Sockel
  p.rect(0, 45, 32, 3, '#5f7d68');
}

const stove = obj(
  'stove',
  (p, _f, rand) => {
    kitchenUnit(p, rand, 'oven');
    // Kochfeld
    p.rect(2, 18, 28, 7, '#3f3d47');
    p.hline(2, 18, 28, '#55525f');
    p.ellipse(9, 21, 4, 2, '#2b2433').ellipse(23, 21, 4, 2, '#2b2433');
    p.ellipse(9, 21, 2, 1, '#6c4a4a');
    // Topf
    p.rect(18, 13, 11, 8, METAL);
    p.rect(18, 12, 11, 2, METAL_L);
    p.hline(18, 20, 11, METAL_D);
    p.rect(16, 15, 2, 2, METAL_D).rect(29, 15, 2, 2, METAL_D);
    p.px(21, 10, 'rgba(255,255,255,0.7)').px(22, 9, 'rgba(255,255,255,0.7)').px(25, 10, 'rgba(255,255,255,0.7)');
  },
  { outline: false },
);

const counter = obj(
  'counter',
  (p, _f, rand) => {
    kitchenUnit(p, rand, 'doors');
    // Schneidebrett mit Gemüse
    p.rect(5, 19, 14, 5, WOOD_L);
    p.hline(5, 23, 14, WOOD);
    p.rect(8, 20, 3, 2, PAL.red).rect(13, 20, 4, 2, PAL.orange);
    // Utensilien-Topf
    p.rect(23, 13, 6, 8, '#e8e2d2');
    p.vline(24, 9, 5, WOOD_D).vline(26, 8, 6, METAL).vline(27, 10, 4, WOOD);
  },
  { outline: false },
);

const counterSink = obj(
  'counter_sink',
  (p, _f, rand) => {
    kitchenUnit(p, rand, 'doors');
    // Becken
    p.rect(4, 19, 24, 5, METAL_D);
    p.rect(5, 20, 22, 3, '#8fa0a8');
    p.hline(5, 20, 22, '#6c7d86');
    p.px(16, 22, '#5f6f78');
    // Armatur
    p.rect(15, 11, 2, 8, METAL);
    p.rect(15, 11, 6, 2, METAL);
    p.px(20, 13, METAL_D);
    p.rect(12, 16, 2, 2, METAL_L).rect(18, 16, 2, 2, METAL_L);
    // Pflänzchen
    p.rect(25, 12, 4, 5, '#c9715a');
    p.rect(24, 9, 2, 3, PAL.leaf).rect(27, 8, 2, 4, PAL.leafLight).px(26, 10, PAL.leafDark);
  },
  { outline: false },
);

const pantry = obj('pantry', (p, _f, rand) => {
  p.rect(2, 2, 28, 4, WOOD_L);
  p.rect(2, 6, 28, 56, WOOD_D);
  p.rect(4, 8, 24, 50, '#6b4024');
  // Regalböden
  for (const y of [20, 34, 48]) {
    p.rect(4, y, 24, 2, WOOD);
    p.hline(4, y, 24, WOOD_L);
  }
  // Gläser & Packungen
  const jar = (x: number, y: number, fill: string) => {
    p.rect(x, y - 7, 5, 7, 'rgba(220,240,245,0.55)');
    p.rect(x, y - 5, 5, 5, fill);
    p.rect(x, y - 8, 5, 2, PAL.red);
    p.px(x + 1, y - 6, 'rgba(255,255,255,0.8)');
  };
  jar(5, 20, '#e9d6a6');
  jar(11, 20, '#f2d057');
  jar(17, 20, '#c9715a');
  p.rect(23, 11, 4, 9, '#e5b85a').hline(23, 14, 4, '#cf9a3c');
  // Haferflocken-Packungen
  p.rect(5, 25, 7, 9, '#e5b85a').rect(5, 25, 7, 2, '#cf9a3c').rect(7, 29, 3, 2, CREAM);
  p.rect(13, 26, 7, 8, '#e5b85a').rect(13, 26, 7, 2, '#cf9a3c').rect(15, 29, 3, 2, CREAM);
  p.rect(21, 28, 6, 6, '#efe6cf').hline(21, 30, 6, '#7fb3cf');
  // Unten: Körbe mit Kartoffeln
  p.rect(5, 40, 22, 8, '#c8a070');
  for (let x = 6; x < 26; x += 3) p.vline(x, 41, 7, '#a98055');
  for (let i = 0; i < 6; i++) p.ellipse(7 + i * 3 + Math.floor(rand() * 2), 39, 1, 1, '#c89a5e');
  // Sockel / Schublade
  p.rect(4, 51, 24, 8, WOOD);
  p.rect(14, 54, 4, 2, METAL_L);
  p.rect(2, 60, 28, 2, WOOD_DD);
});

const tableWood = obj('table_wood', (p, _f, rand) => {
  // Beine
  p.rect(4, 36, 4, 11, WOOD_D).rect(56, 36, 4, 11, WOOD_D);
  p.rect(20, 36, 3, 8, WOOD_DD).rect(41, 36, 3, 8, WOOD_DD);
  // Platte
  p.rect(2, 4, 60, 30, WOOD_L);
  p.hline(2, 4, 60, shade(WOOD_L, 0.2));
  for (let y = 10; y < 34; y += 7) p.hline(2, y, 60, WOOD);
  grainH(p, 3, 5, 58, 28, shade(WOOD_L, 0.08), rand, 3);
  p.rect(2, 34, 60, 4, WOOD_D);
  p.hline(2, 34, 60, WOOD);
  // Tischläufer, Vase & Teller
  p.rect(22, 6, 20, 26, '#f1e6c8');
  p.vline(22, 6, 26, '#ddd3c0').vline(41, 6, 26, '#ddd3c0');
  p.rect(29, 12, 6, 8, '#7fa7c9');
  p.hline(29, 12, 6, '#a6c4dd');
  p.vline(31, 6, 6, PAL.leafDark).vline(33, 7, 5, PAL.leafDark);
  p.rect(30, 4, 3, 3, PAL.flowerPink).rect(33, 5, 2, 2, PAL.flowerYellow);
  p.ellipse(11, 22, 5, 3, WHITE).ellipse(11, 22, 3, 2, '#e8e2d2');
  p.ellipse(52, 22, 5, 3, WHITE).ellipse(52, 22, 3, 2, '#e8e2d2');
});

const chair = obj('chair', (p) => {
  // Lehne
  p.rect(8, 2, 16, 3, WOOD_D);
  p.rect(9, 5, 2, 9, WOOD_D).rect(21, 5, 2, 9, WOOD_D);
  p.rect(13, 5, 2, 9, WOOD).rect(17, 5, 2, 9, WOOD);
  p.hline(8, 2, 16, WOOD);
  // Sitz
  p.rect(7, 13, 18, 9, WOOD_L);
  p.hline(7, 13, 18, shade(WOOD_L, 0.2));
  p.rect(7, 22, 18, 2, WOOD_D);
  // Beine
  p.rect(8, 24, 2, 6, WOOD_DD).rect(22, 24, 2, 6, WOOD_DD);
  // Sitzkissen
  p.rect(10, 15, 12, 5, '#c9715a');
  p.hline(10, 15, 12, '#dd8b74');
});

const sofa = obj('sofa', (p) => {
  const c = '#c9715a';
  const cL = '#dd8b74';
  const cD = '#a95a46';
  // Rückenlehne
  p.roundRect(4, 3, 88, 20, cD, 2);
  p.rect(5, 4, 86, 16, c);
  p.hline(6, 4, 84, cL);
  p.vline(36, 6, 14, cD).vline(60, 6, 14, cD);
  // Sitz
  p.rect(12, 21, 72, 15, cL);
  for (const x of [12, 36, 60]) {
    p.rect(x, 21, 24, 15, cL);
    p.hline(x + 1, 22, 22, shade(cL, 0.15));
    p.vline(x + 23, 21, 15, c);
  }
  // Armlehnen
  for (const x of [2, 83]) {
    p.roundRect(x, 12, 11, 31, c, 2);
    p.rect(x + 1, 12, 9, 4, cL);
  }
  // Front
  p.rect(12, 36, 72, 8, cD);
  p.hline(12, 36, 72, c);
  p.rect(6, 44, 3, 3, WOOD_DD).rect(87, 44, 3, 3, WOOD_DD);
  // Zierkissen
  p.roundRect(15, 13, 12, 10, '#f2c94c', 2);
  p.hline(16, 14, 8, '#f8dc80');
  p.roundRect(69, 13, 12, 10, '#7cc4a0', 2);
  p.hline(70, 14, 8, '#9ed6b8');
});

const tv = obj('tv', (p, _f, rand) => {
  // Lowboard
  p.rect(2, 26, 60, 4, WOOD_L);
  p.rect(2, 30, 60, 15, WOOD);
  p.hline(2, 30, 60, WOOD_D);
  p.rect(4, 32, 26, 11, WOOD_L).rect(34, 32, 26, 11, WOOD_L);
  p.rect(5, 33, 24, 9, WOOD).rect(35, 33, 24, 9, WOOD);
  p.rect(27, 36, 2, 3, METAL_L).rect(35, 36, 2, 3, METAL_L);
  p.rect(4, 45, 3, 2, WOOD_DD).rect(57, 45, 3, 2, WOOD_DD);
  grainH(p, 5, 33, 24, 9, WOOD_D, rand, 3);
  // Fernseher
  p.rect(29, 23, 6, 4, RUBBER);
  p.rect(22, 26, 20, 1, RUBBER_L);
  p.rect(6, 2, 52, 22, '#2b2433');
  p.rect(8, 4, 48, 18, '#33456a');
  p.rect(8, 4, 48, 6, '#3d5580');
  p.line(14, 20, 24, 5, 'rgba(255,255,255,0.18)');
  p.line(18, 20, 28, 5, 'rgba(255,255,255,0.12)');
  p.px(55, 22, PAL.green);
});

const rug = obj(
  'rug',
  (p) => {
    const outer = '#c9715a';
    const inner = '#f1e0c0';
    const mid = '#e8b07a';
    p.roundRect(1, 1, 94, 62, shadow(outer, 0.2), 3);
    p.roundRect(2, 2, 92, 60, outer, 3);
    p.roundRect(6, 6, 84, 52, mid, 2);
    p.roundRect(9, 9, 78, 46, inner, 2);
    // Rautenmuster
    for (let i = 0; i < 4; i++) {
      const cx = 22 + i * 17;
      for (let k = 0; k <= 6; k++) {
        p.hline(cx - k, 26 + k, k * 2 + 1, i % 2 ? '#7cc4a0' : outer);
        p.hline(cx - k, 38 - k, k * 2 + 1, i % 2 ? '#7cc4a0' : outer);
      }
      p.px(cx, 32, inner);
    }
    for (let x = 12; x < 86; x += 6) {
      p.px(x, 12, outer).px(x, 51, outer);
    }
    // Fransen
    for (let y = 6; y < 58; y += 3) {
      p.px(0, y, CREAM).px(95, y, CREAM);
    }
  },
  { outline: false },
);

const plantPot = obj('plant_pot', (p) => {
  // Topf
  p.rect(8, 30, 16, 4, '#d27a5c');
  p.hline(8, 30, 16, '#e39477');
  p.rect(10, 34, 12, 11, '#b9563f');
  p.vline(10, 34, 11, '#cc6c52').vline(21, 34, 11, '#97422f');
  p.hline(11, 45, 10, '#97422f');
  // Blätter
  const leaf = (cx: number, cy: number, rx: number, ry: number, c: string) => p.ellipse(cx, cy, rx, ry, c);
  leaf(16, 26, 7, 4, PAL.leafDark);
  leaf(10, 20, 5, 4, PAL.leaf);
  leaf(22, 19, 5, 4, PAL.leaf);
  leaf(16, 12, 5, 6, PAL.leafLight);
  leaf(9, 11, 3, 3, PAL.leaf);
  leaf(23, 10, 3, 4, PAL.leafDark);
  p.vline(16, 10, 18, PAL.leafDeep);
  p.line(16, 22, 10, 18, PAL.leafDeep);
  p.line(16, 20, 22, 17, PAL.leafDeep);
  p.px(14, 9, '#a3d488').px(8, 18, '#a3d488').px(20, 17, '#a3d488');
  p.rect(9, 30, 14, 2, '#6b4024');
});

const BOOK_COLORS = ['#c9715a', '#5c9bd6', '#f2c94c', '#6fbf73', '#9b7fc9', '#e98fb0', '#e8904a', '#4c6b8c', '#f1e6c8'];

function books(p: Px, x: number, y: number, w: number, rand: () => number): void {
  let cx = x;
  while (cx < x + w - 2) {
    const bw = 2 + Math.floor(rand() * 3);
    const bh = 8 + Math.floor(rand() * 4);
    if (cx + bw > x + w) break;
    const c = BOOK_COLORS[Math.floor(rand() * BOOK_COLORS.length)];
    if (rand() < 0.12 && cx + bh < x + w) {
      // liegender Stapel
      p.rect(cx, y - 3, 8, 3, c);
      p.hline(cx, y - 3, 8, shade(c, 0.2));
      cx += 9;
      continue;
    }
    p.rect(cx, y - bh, bw, bh, c);
    p.vline(cx, y - bh, bh, shade(c, 0.2));
    p.hline(cx, y - bh + 2, bw, shadow(c, 0.25));
    cx += bw;
  }
}

const bookshelf = obj('bookshelf', (p, _f, rand) => {
  p.rect(2, 2, 60, 4, WOOD_L);
  p.rect(2, 6, 60, 56, WOOD_D);
  p.rect(5, 8, 54, 50, WOOD_DD);
  for (const y of [22, 38, 54]) {
    p.rect(5, y, 54, 3, WOOD);
    p.hline(5, y, 54, WOOD_L);
  }
  books(p, 6, 22, 52, rand);
  books(p, 6, 38, 36, rand);
  // Pokal & Pflanze
  p.rect(47, 31, 6, 4, PAL.yellow).rect(49, 35, 2, 2, '#d39b2f').rect(47, 37, 6, 1, WOOD_D);
  p.px(48, 32, '#fbe7a1');
  books(p, 6, 54, 30, rand);
  p.rect(42, 48, 8, 6, '#c9715a');
  p.ellipse(46, 45, 4, 3, PAL.leaf);
  p.px(45, 43, PAL.leafLight);
  p.rect(2, 60, 60, 2, WOOD_DD);
});

const nightstand = obj('nightstand', (p) => {
  // Lampe
  p.rect(14, 8, 4, 4, '#e8e2d2');
  poly4(p, 10, 1, 22, 1, 24, 8, 8, 8, '#f2d79a');
  p.hline(9, 8, 15, '#d9b870');
  p.hline(11, 2, 10, '#f8e7bd');
  // Korpus
  p.rect(3, 11, 26, 5, WOOD_L);
  p.hline(3, 11, 26, shade(WOOD_L, 0.2));
  p.rect(3, 16, 26, 13, WOOD);
  p.rect(5, 18, 22, 8, WOOD_L);
  p.rect(14, 21, 4, 2, METAL_L);
  p.rect(4, 29, 3, 2, WOOD_DD).rect(25, 29, 3, 2, WOOD_DD);
});

/** Viereck (konvex) füllen. */
function poly4(p: Px, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: string): void {
  const top = Math.min(y0, y1);
  const bottom = Math.max(y2, y3);
  for (let y = top; y < bottom; y++) {
    const t = (y - top) / Math.max(1, bottom - top);
    const l = Math.round(x0 + (x3 - x0) * t);
    const r = Math.round(x1 + (x2 - x1) * t);
    p.hline(l, y, r - l, c);
  }
}

const windowObj = obj('window', (p) => {
  // Gardinenstange
  p.rect(1, 2, 62, 2, WOOD_D);
  p.px(0, 2, WOOD_D).px(63, 2, WOOD_D);
  // Rahmen
  p.rect(7, 5, 50, 36, WHITE);
  // Himmel
  for (let y = 0; y < 30; y++) p.hline(10, 8 + y, 44, mix('#8ec9ea', '#d6eef8', y / 30));
  p.rect(10, 30, 44, 8, '#a8d8a0');
  p.ellipse(20, 30, 8, 3, '#8cc47e');
  p.ellipse(44, 31, 10, 3, '#97cc88');
  p.rect(16, 12, 7, 2, WHITE).rect(14, 13, 11, 2, WHITE);
  p.rect(40, 16, 6, 2, WHITE).rect(38, 17, 10, 1, WHITE);
  // Sprossen
  p.rect(31, 8, 2, 30, WHITE);
  p.rect(10, 22, 44, 2, WHITE);
  p.line(12, 36, 22, 10, 'rgba(255,255,255,0.35)');
  // Fensterbank
  p.rect(4, 40, 56, 3, '#e8e2d2');
  p.hline(4, 43, 56, '#c9c0ad');
  // Vorhänge
  const cur = '#e98f8a';
  const curD = '#c9706b';
  for (const x of [2, 54]) {
    p.rect(x, 4, 8, 36, cur);
    p.vline(x + 2, 4, 36, curD).vline(x + 5, 4, 36, curD);
  }
  p.rect(2, 22, 8, 2, curD).rect(54, 22, 8, 2, curD);
});

const picture = obj('picture', (p) => {
  p.line(16, 2, 9, 7, '#6b5a4a').line(16, 2, 23, 7, '#6b5a4a');
  p.rect(5, 7, 22, 18, WOOD_D);
  p.rect(7, 9, 18, 14, '#a8d8f0');
  p.rect(7, 17, 18, 6, '#8cc47e');
  p.ellipse(11, 18, 5, 2, '#6fae68');
  p.ellipse(21, 19, 5, 2, '#79b870');
  p.circle(20, 12, 2, PAL.yellow);
  p.px(10, 11, WHITE).px(11, 11, WHITE).px(12, 12, WHITE);
});

const wallClock = obj('wall_clock', (p) => {
  p.circle(16, 15, 11, WOOD_D);
  p.circle(16, 15, 9, WHITE);
  p.circle(16, 15, 9, WHITE);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    p.px(Math.round(16 + Math.cos(a) * 7.5), Math.round(15 + Math.sin(a) * 7.5), i % 3 === 0 ? '#2b2433' : METAL);
  }
  p.vline(16, 9, 7, '#2b2433');
  p.line(16, 15, 20, 17, '#2b2433');
  p.px(16, 15, PAL.red);
  p.px(12, 9, '#ffffff').px(11, 10, '#ffffff');
});

const mirrorHome = obj('mirror_home', (p) => {
  p.roundRect(6, 3, 20, 42, WOOD, 5);
  p.roundRect(8, 5, 16, 38, '#c5dde8', 4);
  for (let y = 0; y < 36; y++) p.hline(9, 6 + y, 14, mix('#d6ecf4', '#a9c8d6', y / 36));
  p.line(11, 30, 19, 8, 'rgba(255,255,255,0.7)');
  p.line(13, 34, 21, 12, 'rgba(255,255,255,0.45)');
  p.px(16, 4, WOOD_L);
});

// ───────────────────────────── Fitnessstudio ─────────────────────────────

function plate(p: Px, x: number, y: number, w: number, h: number, c: string): void {
  p.roundRect(x, y, w, h, c, 1);
  p.vline(x, y + 1, h - 2, shade(c, 0.25));
  p.vline(x + w - 1, y + 1, h - 2, shadow(c, 0.25));
}

const benchPress = obj('bench_press', (p) => {
  // Bodenplatte
  p.rect(6, 54, 52, 6, '#55525f');
  p.hline(6, 54, 52, '#6c6876');
  // Ständer
  for (const x of [13, 48]) {
    p.rect(x, 5, 4, 50, METAL_D);
    p.vline(x, 5, 50, METAL);
    p.rect(x - 2, 10, 8, 2, METAL_D); // J-Haken
  }
  // Langhantel
  p.rect(2, 9, 60, 2, METAL_L);
  p.hline(2, 10, 60, METAL);
  plate(p, 3, 3, 5, 14, '#d0573f');
  plate(p, 8, 4, 4, 12, '#2b2433');
  plate(p, 56, 3, 5, 14, '#d0573f');
  plate(p, 52, 4, 4, 12, '#2b2433');
  p.rect(1, 8, 2, 4, METAL_L).rect(61, 8, 2, 4, METAL_L);
  // Bank: Standfuss vorne, schmales Polster mit runden Enden
  p.rect(24, 50, 16, 3, METAL_D);
  p.rect(30, 46, 4, 6, METAL_D);
  p.rect(25, 52, 3, 4, METAL_D).rect(36, 52, 3, 4, METAL_D);
  p.roundRect(25, 16, 14, 32, '#3f3d47', 3);
  p.roundRect(26, 17, 12, 29, '#d0573f', 3);
  p.vline(27, 19, 25, '#e8806a');
  p.vline(37, 19, 25, '#a8362a');
  p.hline(26, 27, 12, '#a8362a');
  // Handtuch
  p.rect(26, 36, 12, 6, '#e8e2d2');
  p.hline(26, 38, 12, '#5c9bd6');
  p.vline(37, 36, 6, '#cfc6b4');
});

const dumbbellRack = obj('dumbbell_rack', (p) => {
  // Gestell
  for (const x of [2, 47, 91]) {
    p.rect(x, 8, 3, 38, METAL_D);
    p.vline(x, 8, 38, METAL);
  }
  const rail = (y: number) => {
    p.rect(2, y, 92, 3, METAL);
    p.hline(2, y, 92, METAL_L);
    p.hline(2, y + 2, 92, METAL_D);
  };
  rail(20);
  rail(37);
  p.rect(1, 44, 94, 2, METAL_D);
  // Kurzhanteln: dunkle Gummiköpfe mit farbiger Gewichtsmarkierung, nach Grösse sortiert
  const colors = ['#5c9bd6', '#6fbf73', '#f2c94c', '#e8904a', '#d0573f', '#9b7fc9', '#5c9bd6', '#6fbf73', '#f2c94c', '#e8904a'];
  const tier = (railY: number, start: number, baseH: number) => {
    let x = 6;
    for (let i = 0; i < 5; i++) {
      const hh = baseH + Math.floor(i / 2);
      const hw = 4;
      const w = hw * 2 + 6;
      const top = railY - hh;
      const c = colors[start + i];
      for (const hx of [x, x + w - hw]) {
        p.rect(hx, top, hw, hh, RUBBER);
        p.vline(hx, top, hh, RUBBER_L);
        p.hline(hx, top, hw, RUBBER_L);
        p.hline(hx, top + Math.floor(hh / 2), hw, c);
      }
      p.rect(x + hw, railY - Math.ceil(hh / 2) - 1, 6, 2, METAL_L);
      p.hline(x + hw, railY - Math.ceil(hh / 2), 6, METAL);
      x += w + 3;
    }
  };
  tier(20, 0, 6);
  tier(37, 5, 8);
});

const latMachine = obj('lat_machine', (p) => {
  // Bodenrahmen
  p.rect(6, 72, 52, 5, METAL_D);
  p.hline(6, 72, 52, METAL);
  // Hauptpfosten & Querträger
  p.rect(29, 6, 6, 68, METAL_D);
  p.vline(29, 6, 68, METAL);
  p.rect(8, 3, 48, 5, METAL_D);
  p.hline(8, 3, 48, METAL_L);
  // Umlenkrollen
  p.circle(12, 9, 3, RUBBER).circle(52, 9, 3, RUBBER);
  p.px(12, 9, METAL_L).px(52, 9, METAL_L);
  // Gewichtsblock
  p.rect(22, 34, 20, 28, '#2b2433');
  for (let y = 36; y < 61; y += 3) p.hline(23, y, 18, RUBBER_L);
  p.rect(36, 44, 3, 2, PAL.red);
  p.vline(32, 10, 24, METAL_L);
  // Seil & Stange
  p.vline(12, 12, 12, '#2b2433');
  p.vline(52, 12, 12, '#2b2433');
  p.rect(4, 24, 56, 3, METAL_L);
  p.hline(4, 26, 56, METAL);
  p.rect(4, 23, 6, 5, RUBBER).rect(54, 23, 6, 5, RUBBER);
  // Kniepolster & Sitz
  p.rect(30, 48, 4, 16, METAL_D);
  p.roundRect(18, 46, 28, 5, '#d0573f', 2);
  p.hline(19, 46, 26, '#e8806a');
  p.roundRect(16, 58, 32, 8, '#3f3d47', 2);
  p.hline(17, 58, 30, '#6c6876');
  p.rect(30, 66, 4, 6, METAL_D);
});

const treadmill = obj('treadmill', (p, frame) => {
  // Deck
  p.rect(4, 14, 40, 46, '#55525f');
  p.vline(4, 14, 46, '#6c6876');
  p.vline(43, 14, 46, '#3f3d47');
  // Laufband (animiert)
  p.rect(9, 16, 30, 40, '#2b2433');
  for (let y = 16 + ((frame * 3) % 6); y < 56; y += 6) p.hline(9, y, 30, '#3f3d47');
  p.vline(9, 16, 40, '#3f3d47');
  // Motorabdeckung
  p.rect(6, 56, 36, 5, METAL);
  p.hline(6, 56, 36, METAL_L);
  // Handläufe
  p.rect(6, 8, 3, 22, METAL_L);
  p.rect(39, 8, 3, 22, METAL_L);
  p.vline(8, 8, 22, METAL_D).vline(41, 8, 22, METAL_D);
  // Konsole
  p.roundRect(6, 2, 36, 12, '#3f3d47', 2);
  p.rect(9, 4, 18, 7, '#1f3a32');
  p.hline(10, 7, 4, '#6fe39a').hline(15, 6, 3, '#6fe39a').hline(19, 8, 6, '#6fe39a');
  p.rect(29, 4, 3, 3, PAL.red).rect(34, 4, 3, 3, PAL.green);
  p.rect(29, 8, 8, 2, RUBBER_L);
});

const mirrorWall = obj('mirror_wall', (p) => {
  p.rect(1, 3, 94, 43, METAL);
  for (let y = 0; y < 39; y++) p.hline(3, 5 + y, 90, mix('#d9ecf2', '#a3c3cf', y / 39));
  for (const x of [10, 40, 70]) {
    p.line(x, 40, x + 14, 8, 'rgba(255,255,255,0.55)');
    p.line(x + 4, 42, x + 17, 13, 'rgba(255,255,255,0.3)');
  }
  p.vline(47, 5, 39, METAL_L);
  p.hline(1, 45, 94, METAL_D);
});

const receptionDesk = obj('reception_desk', (p) => {
  // Arbeitsplatte
  p.rect(1, 4, 94, 11, '#d7aa7b');
  p.hline(1, 4, 94, '#e8c39a');
  p.hline(1, 14, 94, '#b0835a');
  // Front
  p.rect(1, 15, 94, 31, GYM_TEAL);
  p.hline(1, 15, 94, GYM_TEAL_D);
  p.rect(1, 40, 94, 6, GYM_TEAL_D);
  p.hline(4, 24, 88, '#5aa8a4');
  drawTextCentered(p, 'FITTOWN GYM', 48, 28, '#f4ead2');
  // Monitor (Rückseite) & Klingel
  p.rect(62, 0, 18, 9, '#3f3d47');
  p.rect(64, 1, 14, 6, '#55525f');
  p.rect(69, 9, 4, 2, '#3f3d47');
  p.ellipse(20, 9, 3, 2, PAL.yellow);
  p.px(20, 6, '#d39b2f').px(19, 8, '#fbe7a1');
  // Pflänzchen & Flyer
  p.rect(85, 4, 6, 6, '#c9715a');
  p.ellipse(88, 2, 3, 2, PAL.leaf);
  p.rect(34, 6, 8, 6, WHITE).rect(43, 7, 8, 5, '#f2c94c');
});

const lockers = obj('lockers', (p) => {
  const c = '#6f8fae';
  const cL = '#88a6c2';
  const cD = '#58758f';
  p.rect(1, 2, 94, 4, '#9bb4cb');
  p.rect(1, 6, 94, 54, c);
  for (let i = 0; i < 4; i++) {
    const x = 1 + i * 23.5;
    const xi = Math.round(x);
    p.rect(xi + 1, 7, 21, 51, cL);
    p.rect(xi + 2, 8, 19, 49, c);
    for (let k = 0; k < 4; k++) p.hline(xi + 6, 11 + k * 2, 11, cD);
    p.rect(xi + 16, 30, 2, 7, METAL_L);
    p.rect(xi + 8, 44, 7, 4, CREAM);
    p.px(xi + 10, 45, '#2b2433').px(xi + 12, 46, '#2b2433');
    p.vline(Math.round(xi + 22.5), 6, 54, cD);
  }
  p.rect(1, 58, 94, 4, cD);
  p.hline(1, 58, 94, '#4a6379');
});

const stretchMat = obj(
  'stretch_mat',
  (p) => {
    const c = '#9b7fc9';
    const cL = '#b39ad8';
    const cD = '#7f64ad';
    p.rect(9, 7, 52, 20, cD);
    p.rect(9, 6, 52, 19, c);
    p.hline(10, 7, 50, cL);
    for (let x = 14; x < 60; x += 8) p.vline(x, 9, 14, cD);
    // Aufgerollter Anfang
    p.roundRect(2, 5, 9, 22, cD, 3);
    p.roundRect(3, 6, 7, 20, c, 3);
    p.vline(5, 8, 16, cL);
    p.ellipse(6, 16, 2, 9, cD);
  },
  { strength: 0.5 },
);

const waterDispenser = obj('water_dispenser', (p) => {
  // Flasche
  p.roundRect(9, 1, 14, 15, '#9fd8ee', 3);
  p.rect(10, 4, 12, 11, '#6fc0e0');
  p.vline(11, 3, 11, '#d0eef8');
  p.rect(13, 15, 6, 2, '#6fc0e0');
  // Gehäuse
  p.rect(6, 17, 20, 29, '#eef0f0');
  p.hline(6, 17, 20, WHITE);
  p.vline(25, 17, 29, '#c9d0d3');
  p.rect(9, 23, 14, 10, '#55525f');
  p.rect(11, 24, 3, 3, PAL.blue).rect(18, 24, 3, 3, PAL.red);
  p.rect(10, 31, 12, 2, METAL);
  p.rect(14, 28, 3, 3, 'rgba(255,255,255,0.8)');
  p.rect(7, 44, 18, 2, '#c9d0d3');
});

const statsBoard = obj('stats_board', (p) => {
  p.rect(2, 2, 60, 44, WOOD_D);
  p.rect(4, 4, 56, 40, '#2f5546');
  p.hline(4, 4, 56, '#3d6b58');
  drawTextCentered(p, 'REKORDE', 32, 7, '#f4ead2');
  // Balkendiagramm (Kreide)
  p.rect(9, 30, 5, 10, '#86c4de');
  p.rect(17, 25, 5, 15, '#9ad98f');
  p.rect(25, 20, 5, 20, '#f6c25b');
  p.hline(7, 40, 26, '#e8e2d2');
  p.vline(7, 18, 23, '#e8e2d2');
  // Pokal
  p.rect(41, 19, 12, 9, PAL.yellow);
  p.vline(42, 20, 7, '#fbe7a1');
  p.rect(39, 20, 2, 4, PAL.yellow).rect(53, 20, 2, 4, PAL.yellow);
  p.rect(45, 28, 4, 4, '#d39b2f');
  p.rect(42, 32, 10, 3, WOOD);
  p.px(46, 22, '#fbe7a1').px(47, 23, '#d39b2f');
  // Kreide-Ablage
  p.rect(10, 44, 30, 2, WOOD);
  p.rect(14, 43, 4, 1, WHITE).rect(22, 43, 3, 1, '#f6c25b');
});

const weightPlates = obj('weight_plates', (p) => {
  p.rect(14, 4, 4, 22, METAL_D);
  p.vline(14, 4, 22, METAL);
  const stack: [string, number][] = [
    ['#2b2433', 12],
    ['#d0573f', 11],
    ['#5c9bd6', 10],
    ['#f2c94c', 8],
  ];
  let y = 25;
  for (const [c, r] of stack) {
    p.ellipse(16, y, r, 3, shadow(c, 0.25));
    p.ellipse(16, y - 1, r, 3, c);
    p.hline(16 - r + 3, y - 3, 6, shade(c, 0.3));
    y -= 4;
  }
  p.ellipse(16, y + 3, 2, 1, METAL_L);
});

const kettlebells = obj('kettlebells', (p) => {
  const kb = (cx: number, cy: number, r: number, c: string) => {
    // Griff
    p.rect(cx - r + 1, cy - r - 5, 2, 5, RUBBER);
    p.rect(cx + r - 3, cy - r - 5, 2, 5, RUBBER);
    p.rect(cx - r + 1, cy - r - 6, r * 2 - 2, 2, RUBBER);
    p.hline(cx - r + 2, cy - r - 6, r * 2 - 4, RUBBER_L);
    p.circle(cx, cy, r, c);
    p.px(cx - r + 2, cy - r + 2, shade(c, 0.35)).px(cx - r + 3, cy - r + 2, shade(c, 0.35));
    p.hline(cx - 2, cy + 1, 4, shadow(c, 0.2));
  };
  kb(10, 21, 7, '#2b2433');
  kb(23, 23, 5, '#d0573f');
});

const benchWood = obj('bench_wood', (p, _f, rand) => {
  p.rect(5, 20, 4, 9, WOOD_DD).rect(55, 20, 4, 9, WOOD_DD);
  p.rect(2, 8, 60, 11, WOOD_L);
  p.hline(2, 8, 60, shade(WOOD_L, 0.2));
  p.hline(2, 13, 60, WOOD);
  grainH(p, 3, 9, 58, 9, WOOD, rand, 3);
  p.rect(2, 19, 60, 3, WOOD_D);
  // Handtuch
  p.rect(38, 9, 12, 8, '#e8e2d2');
  p.hline(38, 12, 12, PAL.red);
});

const gymPoster = obj('gym_poster', (p) => {
  p.rect(5, 3, 22, 27, '#e8904a');
  p.rect(5, 3, 22, 3, '#d0573f');
  p.px(16, 2, METAL_L);
  drawTextCentered(p, 'GO!', 16, 8, WHITE);
  // Hantel-Symbol
  p.rect(9, 21, 14, 2, WHITE);
  p.rect(8, 18, 3, 8, '#2b2433').rect(21, 18, 3, 8, '#2b2433');
  p.hline(7, 28, 18, '#f6b073');
});

// ───────────────────────────── Supermarkt ─────────────────────────────

/** Regalkorpus mit Böden; gibt die Bodenhöhen zurück. */
function shelfFrame(p: Px, w: number, h: number, frame: string, back: string): number[] {
  p.rect(1, 2, w - 2, 4, shade(frame, 0.2));
  p.rect(1, 6, w - 2, h - 8, frame);
  p.rect(4, 7, w - 8, h - 14, back);
  const levels = [20, 36, 52].filter((y) => y < h - 8);
  for (const y of levels) {
    p.rect(3, y, w - 6, 3, shade(frame, 0.1));
    p.hline(3, y, w - 6, shade(frame, 0.3));
    p.hline(3, y + 2, w - 6, shadow(frame, 0.2));
  }
  p.rect(1, h - 6, w - 2, 4, shadow(frame, 0.25));
  return levels;
}

function priceTag(p: Px, x: number, y: number): void {
  p.rect(x, y, 6, 3, '#fbf3c8');
  p.px(x + 1, y + 1, PAL.red).px(x + 3, y + 1, PAL.red);
}

const shelfDry = obj('shelf_dry', (p, _f, rand) => {
  const lv = shelfFrame(p, 96, 64, '#e8e2d2', '#cfc6b4');
  // Oberster Boden: Reissäcke
  for (let x = 6; x + 9 <= 90; x += 10) {
    const h = 11 + Math.floor(rand() * 2);
    p.roundRect(x, lv[0] - h, 9, h, '#efe6cf', 1);
    p.vline(x + 8, lv[0] - h + 1, h - 1, '#d6c8a6');
    p.rect(x + 2, lv[0] - h + 4, 5, 4, '#7fb3cf');
    p.hline(x + 1, lv[0] - h + 1, 7, '#d6c8a6');
  }
  // Mitte: Haferflocken-Packungen
  for (let x = 6; x + 8 <= 90; x += 9) {
    p.rect(x, lv[1] - 13, 8, 13, '#e5b85a');
    p.rect(x, lv[1] - 13, 8, 2, '#cf9a3c');
    p.ellipse(x + 4, lv[1] - 6, 2, 2, CREAM);
    p.vline(x + 7, lv[1] - 11, 11, '#c98f34');
  }
  // Unten: Brotlaibe
  for (let x = 6; x + 12 <= 90; x += 13) {
    p.roundRect(x, lv[2] - 9, 12, 9, '#c8843f', 3);
    p.roundRect(x + 1, lv[2] - 9, 10, 6, '#dc9d55', 2);
    p.px(x + 3, lv[2] - 7, '#b5722f').px(x + 6, lv[2] - 7, '#b5722f').px(x + 9, lv[2] - 7, '#b5722f');
  }
  for (const y of lv) for (let x = 10; x < 90; x += 28) priceTag(p, x, y + 1);
});

const fridgeShelf = obj('fridge_shelf', (p, _f, rand) => {
  const lv = shelfFrame(p, 96, 64, '#dfe6ea', '#8fb0c4');
  p.rect(4, 7, 88, 2, '#f7fbff'); // Lichtleiste
  // Milch
  for (let x = 6; x < 46; x += 8) {
    p.rect(x, lv[0] - 12, 7, 12, WHITE);
    p.rect(x, lv[0] - 12, 7, 3, '#5c9bd6');
    p.rect(x, lv[0] - 7, 7, 2, '#5c9bd6');
    p.vline(x + 6, lv[0] - 12, 12, '#ddd3c0');
  }
  // Joghurtbecher
  for (let x = 50; x < 90; x += 7) {
    const c = rand() < 0.5 ? '#e98fb0' : '#f2c94c';
    p.rect(x, lv[0] - 7, 6, 7, WHITE);
    p.rect(x, lv[0] - 8, 6, 2, c);
    p.rect(x + 1, lv[0] - 4, 4, 2, c);
  }
  // Eierkartons
  for (let x = 6; x < 46; x += 13) {
    p.rect(x, lv[1] - 7, 12, 7, '#c9b48a');
    for (let k = 0; k < 4; k++) p.ellipse(x + 2 + k * 3, lv[1] - 8, 1, 1, '#f6eedb');
    p.hline(x, lv[1] - 4, 12, '#b39e72');
  }
  // Tofu
  for (let x = 50; x < 90; x += 10) {
    p.rect(x, lv[1] - 8, 9, 8, '#f3ecd8');
    p.rect(x, lv[1] - 8, 9, 2, '#6fbf73');
  }
  // Poulet-Schalen
  for (let x = 6; x < 90; x += 14) {
    p.rect(x, lv[2] - 6, 13, 6, '#9ec9e0');
    p.ellipse(x + 6, lv[2] - 5, 5, 2, '#f2b6a4');
    p.hline(x, lv[2] - 6, 13, '#c3e0ee');
  }
  // Glastüren mit blauer Tönung
  for (let i = 0; i < 3; i++) {
    const x = 4 + i * 29.3;
    const xi = Math.round(x);
    p.rect(xi, 9, 29, 45, GLASS);
    p.vline(xi, 9, 45, '#b9c7cf');
    p.line(xi + 4, 50, xi + 16, 12, 'rgba(255,255,255,0.35)');
    p.line(xi + 8, 52, xi + 19, 18, 'rgba(255,255,255,0.2)');
    p.rect(xi + 25, 26, 2, 10, METAL);
  }
  p.vline(91, 9, 45, '#b9c7cf');
});

const produceStand = obj('produce_stand', (p, _f, rand) => {
  // Unterbau
  p.rect(2, 28, 92, 17, WOOD);
  p.hline(2, 28, 92, WOOD_D);
  for (let y = 32; y < 45; y += 4) p.hline(2, y, 92, WOOD_D);
  grainH(p, 3, 29, 90, 15, WOOD_L, rand, 4);
  p.rect(3, 45, 4, 2, WOOD_DD).rect(89, 45, 4, 2, WOOD_DD);
  // Kisten (schräg)
  const crate = (x: number, w: number, fill: (cx: number, cy: number) => void) => {
    p.rect(x, 6, w, 22, WOOD_L);
    p.rect(x + 2, 8, w - 4, 18, '#8a5a36');
    for (let yy = 10; yy < 26; yy += 4)
      for (let xx = x + 4 + ((yy / 2) % 4); xx < x + w - 4; xx += 5) fill(xx, yy);
    p.hline(x, 6, w, shade(WOOD_L, 0.2));
    p.hline(x, 27, w, WOOD_D);
  };
  // Äpfel
  crate(3, 30, (cx, cy) => {
    p.circle(cx, cy, 2, rand() < 0.3 ? '#6fbf73' : '#d84a3a');
    p.px(cx - 1, cy - 1, '#f6a89c');
  });
  // Bananen & Orangen
  crate(33, 30, (cx, cy) => {
    if (rand() < 0.5) {
      p.hline(cx - 2, cy, 5, '#f2d057').px(cx - 3, cy - 1, '#f2d057').px(cx + 3, cy - 1, '#a07a2a');
      p.hline(cx - 2, cy + 1, 5, '#d9b23d');
    } else {
      p.circle(cx, cy, 2, PAL.orange);
      p.px(cx - 1, cy - 1, '#f6b073');
    }
  });
  // Gemüse: Karotten, Brokkoli, Kartoffeln
  crate(63, 30, (cx, cy) => {
    const r = rand();
    if (r < 0.33) {
      p.hline(cx - 2, cy, 5, '#ec8a3c').px(cx + 3, cy, '#6fbf73');
    } else if (r < 0.66) {
      p.circle(cx, cy, 2, '#4f8f3e');
      p.px(cx, cy - 1, '#7db862');
    } else {
      p.ellipse(cx, cy, 2, 1, '#c89a5e');
      p.px(cx, cy, '#a77a45');
    }
  });
  // Preisschilder
  for (const x of [12, 42, 72]) {
    p.rect(x, 31, 12, 7, '#fbf3c8');
    p.hline(x + 2, 33, 8, '#4a3b32');
    p.hline(x + 3, 35, 5, PAL.red);
  }
});

const snackShelf = obj('snack_shelf', (p, _f, rand) => {
  const lv = shelfFrame(p, 64, 64, '#e8904a', '#f3dcc0');
  // Riegel
  for (let x = 6; x < 56; x += 6) {
    const c = ['#e8904a', '#9b7fc9', '#d0573f', '#6fbf73'][Math.floor(rand() * 4)];
    p.rect(x, lv[0] - 10, 5, 10, c);
    p.rect(x + 1, lv[0] - 7, 3, 3, '#f6c25b');
    p.vline(x + 4, lv[0] - 10, 10, shadow(c, 0.2));
  }
  // Iso-Drinks
  for (let x = 6; x < 56; x += 7) {
    p.rect(x + 2, lv[1] - 14, 2, 2, PAL.red);
    p.rect(x, lv[1] - 12, 6, 12, '#45a9d6');
    p.rect(x, lv[1] - 8, 6, 3, WHITE);
    p.vline(x + 1, lv[1] - 11, 10, '#9fd8ee');
  }
  // Tee-Schachteln
  for (let x = 6; x < 56; x += 10) {
    p.rect(x, lv[2] - 8, 9, 8, '#8cbf6a');
    p.rect(x + 2, lv[2] - 6, 5, 3, CREAM);
    p.hline(x, lv[2] - 8, 9, '#a6d488');
  }
  for (const y of lv) priceTag(p, 28, y + 1);
});

const checkout = obj('checkout', (p) => {
  // Kassentisch
  p.rect(1, 8, 62, 8, '#e8e2d2');
  p.hline(1, 8, 62, WHITE);
  // Förderband
  p.rect(3, 9, 34, 6, '#2b2433');
  for (let x = 5; x < 37; x += 4) p.vline(x, 9, 6, '#3f3d47');
  p.rect(9, 10, 4, 3, '#6fbf73').rect(20, 10, 5, 3, '#5c9bd6'); // Waren
  // Scanner
  p.rect(38, 10, 6, 5, '#55525f');
  p.rect(39, 11, 4, 2, 'rgba(240,80,80,0.8)');
  // Kasse
  p.rect(46, 0, 16, 13, '#55525f');
  p.rect(47, 1, 14, 5, '#1f3a32');
  p.hline(48, 3, 8, '#6fe39a');
  for (let y = 7; y < 12; y += 2) for (let x = 48; x < 60; x += 3) p.rect(x, y, 2, 1, METAL_L);
  // Front
  p.rect(1, 16, 62, 30, '#7cb38f');
  p.hline(1, 16, 62, '#5f9a73');
  p.rect(1, 26, 62, 4, '#f2c94c');
  p.rect(1, 42, 62, 4, '#5f9a73');
  p.rect(6, 33, 10, 6, '#f4ead2');
  p.rect(9, 35, 4, 2, PAL.red);
});

/** Winzige 3×5-Schrift für schmale Schilder. */
const MINI: Record<string, string[]> = {
  P: ['##.', '#.#', '##.', '#..', '#..'],
  E: ['###', '#..', '##.', '#..', '###'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  N: ['#.#', '###', '###', '#.#', '#.#'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
};

function miniText(p: Px, text: string, x: number, y: number, color: string): void {
  let cx = x;
  for (const ch of text) {
    const g = MINI[ch];
    if (g) g.forEach((row, j) => [...row].forEach((c, i) => c === '#' && p.px(cx + i, y + j, color)));
    cx += 4;
  }
}

const staffDoor = obj('staff_door', (p) => {
  // Schild
  p.rect(0, 2, 32, 9, '#4a3b32');
  p.rect(1, 3, 30, 7, '#f6ebcf');
  miniText(p, 'PERSONAL', 1, 4, '#4a3b32');
  // Türrahmen & Tür
  p.rect(3, 13, 26, 51, '#e8e2d2');
  p.rect(5, 15, 22, 49, '#8a99a8');
  p.vline(5, 15, 49, '#a3b1bf');
  p.vline(26, 15, 49, '#6f7d8b');
  p.rect(9, 20, 14, 10, '#b7c9d6');
  p.line(11, 28, 17, 21, 'rgba(255,255,255,0.6)');
  p.rect(21, 40, 4, 2, METAL_L);
  p.px(21, 42, METAL_D);
  p.rect(8, 50, 16, 2, '#6f7d8b');
});

const cart = obj('cart', (p) => {
  // Griff
  p.rect(5, 2, 22, 2, PAL.red);
  p.vline(6, 4, 4, METAL).vline(25, 4, 4, METAL);
  // Korb
  p.rect(5, 7, 22, 15, METAL);
  p.rect(7, 9, 18, 11, '#c9d0d6');
  for (let x = 9; x < 25; x += 3) p.vline(x, 9, 11, METAL);
  for (let y = 12; y < 20; y += 3) p.hline(7, y, 18, METAL);
  p.hline(5, 7, 22, METAL_L);
  // Gestell & Räder
  p.rect(6, 22, 20, 2, METAL_D);
  p.rect(6, 25, 3, 3, RUBBER).rect(23, 25, 3, 3, RUBBER);
  p.vline(8, 22, 3, METAL_D).vline(24, 22, 3, METAL_D);
});

const basketStack = obj('basket_stack', (p) => {
  const red = '#c9473a';
  const redL = '#e8665a';
  const redD = '#a8362a';
  // Gestapelte Körbe (Vorderseite) mit sichtbarer Öffnung oben
  p.rect(6, 14, 20, 14, red);
  for (let y = 18; y < 27; y += 4) for (let x = 8; x < 24; x += 4) p.rect(x, y, 2, 2, redD);
  p.hline(6, 17, 20, redL);
  p.hline(6, 21, 20, redL);
  p.hline(6, 25, 20, redL);
  p.rect(5, 10, 22, 5, redL);
  p.rect(7, 11, 18, 3, '#7a2a22');
  p.hline(7, 13, 18, '#5e1f19');
  // Griffe
  p.rect(5, 9, 2, 6, '#3f3d47').rect(25, 9, 2, 6, '#3f3d47');
  p.hline(3, 9, 4, '#3f3d47').hline(25, 9, 4, '#3f3d47');
  p.rect(6, 28, 20, 2, redD);
});

export const INTERIOR_DRAWERS: Record<string, ObjectDrawer> = {
  // Zuhause
  bed,
  wardrobe,
  fridge,
  stove,
  counter,
  counter_sink: counterSink,
  pantry,
  table_wood: tableWood,
  chair,
  sofa,
  tv,
  rug,
  plant_pot: plantPot,
  bookshelf,
  nightstand,
  window: windowObj,
  picture,
  wall_clock: wallClock,
  mirror_home: mirrorHome,
  // Fitnessstudio
  bench_press: benchPress,
  dumbbell_rack: dumbbellRack,
  lat_machine: latMachine,
  treadmill,
  mirror_wall: mirrorWall,
  reception_desk: receptionDesk,
  lockers,
  stretch_mat: stretchMat,
  water_dispenser: waterDispenser,
  stats_board: statsBoard,
  weight_plates: weightPlates,
  kettlebells,
  bench_wood: benchWood,
  gym_poster: gymPoster,
  // Supermarkt
  shelf_dry: shelfDry,
  fridge_shelf: fridgeShelf,
  produce_stand: produceStand,
  snack_shelf: snackShelf,
  checkout,
  staff_door: staffDoor,
  cart,
  basket_stack: basketStack,
};
