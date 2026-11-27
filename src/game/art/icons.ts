/**
 * 16×16-Pixel-Icons für Items und Benutzeroberfläche.
 * Jedes Icon wird ohne Kontur gezeichnet; eine automatische, farbangepasste Kontur sorgt für Lesbarkeit auf
 * hellen und dunklen Hintergründen.
 */
import type { IconDrawer } from './index';
import { createCanvas, hexToRgb, PAL, Px, shade, shadow } from './pixel';
import { ICON_SIZE } from './iconSpec';

// ───────────────────────────── Helfer ─────────────────────────────

const INK = hexToRgb('#2b2433');

function outline(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const out = new Uint8ClampedArray(d);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 60;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] > 60) continue;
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
      const t = 0.82;
      out[i] = d[n] + (INK[0] - d[n]) * t;
      out[i + 1] = d[n + 1] + (INK[1] - d[n + 1]) * t;
      out[i + 2] = d[n + 2] + (INK[2] - d[n + 2]) * t;
      out[i + 3] = 255;
    }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
}

/** Baut einen IconDrawer: zeichnet auf ein temporäres Canvas, ergänzt die Kontur und überträgt das Ergebnis. */
function icon(draw: (p: Px) => void, overlay?: (p: Px) => void): IconDrawer {
  return (target) => {
    const c = createCanvas(ICON_SIZE, ICON_SIZE);
    draw(new Px(c.getContext('2d')!));
    outline(c);
    if (overlay) overlay(new Px(c.getContext('2d')!));
    target.ctx.drawImage(c, Math.round(target.ox), Math.round(target.oy));
  };
}

/** Füllt alle Pixel, deren Mittelpunkt im Polygon liegt. */
function poly(p: Px, pts: [number, number][], color: string): void {
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) p.px(x, y, color);
    }
}

/** Füllt Pixel, für die `fn(x, y)` (Pixelmitte) wahr ist. */
function shape(p: Px, fn: (x: number, y: number) => boolean, color: string, x0 = 0, y0 = 0, x1 = 16, y1 = 16): void {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (fn(x + 0.5, y + 0.5)) p.px(x, y, color);
}

function heartFn(cx: number, cy: number, s: number) {
  return (x: number, y: number) => {
    const nx = (x - cx) / s;
    const ny = -(y - cy) / s;
    const a = nx * nx + ny * ny - 1;
    return a * a * a - nx * nx * ny * ny * ny <= 0;
  };
}

function star(cx: number, cy: number, ro: number, ri: number, points = 5, rot = -Math.PI / 2): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? ro : ri;
    const a = rot + (i * Math.PI) / points;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/** Schale/Teller-Grundform für Mahlzeiten. */
function bowl(p: Px, color: string): void {
  const lt = shade(color, 0.25);
  const dk = shadow(color, 0.25);
  p.rect(2, 9, 12, 2, color);
  p.rect(3, 11, 10, 1, color);
  p.rect(4, 12, 8, 1, dk);
  p.rect(5, 13, 6, 1, dk);
  p.hline(3, 9, 3, lt);
  p.px(11, 11, dk).px(12, 10, dk);
}

function steam(p: Px, x: number): void {
  const c = 'rgba(255,255,255,0.7)';
  p.px(x, 1, c).px(x + 1, 2, c).px(x, 3, c);
  p.px(x + 4, 2, c).px(x + 5, 3, c).px(x + 4, 4, c);
}

const GOLD = '#f2c94c';
const GOLD_L = '#fbe7a1';
const GOLD_D = '#d39b2f';
const SILVER = '#c4cbd3';
const SILVER_D = '#8b94a0';
const WHITE = '#fbf7ee';
const CREAM = '#f1e6c8';

// ───────────────────────────── Lebensmittel ─────────────────────────────

const rice = icon((p) => {
  // Reissack mit Kordel
  p.roundRect(3, 5, 10, 10, '#efe6cf', 2);
  p.vline(11, 6, 8, '#d6c8a6').hline(4, 14, 8, '#d6c8a6');
  p.rect(5, 3, 6, 2, '#efe6cf');
  p.rect(6, 2, 4, 1, '#e3d7b8');
  p.hline(5, 5, 6, PAL.woodDark);
  p.rect(5, 8, 6, 4, '#7fb3cf');
  p.px(6, 9, WHITE).px(8, 10, WHITE).px(9, 9, WHITE).px(7, 10, WHITE);
  p.px(4, 6, WHITE);
});

const oats = icon((p) => {
  // Haferflocken-Packung
  p.rect(3, 3, 10, 12, '#e5b85a');
  p.rect(3, 3, 10, 2, '#cf9a3c');
  p.vline(12, 5, 10, '#c98f34');
  p.hline(3, 2, 10, '#efc970');
  p.ellipse(8, 10, 3, 2, CREAM);
  p.px(7, 9, '#d8c28e').px(9, 11, '#d8c28e').px(8, 10, '#e9dcb5');
  p.px(4, 6, '#f3d58a').px(4, 7, '#f3d58a');
});

const potatoes = icon((p) => {
  const b = '#c89a5e';
  const d = '#a77a45';
  p.ellipse(10, 10, 4, 3, d);
  p.ellipse(10, 9, 4, 3, b);
  p.ellipse(6, 9, 4, 3, '#d2a86c');
  p.px(4, 8, '#e3c08a').px(5, 7, '#e3c08a');
  p.px(7, 9, d).px(5, 10, d).px(11, 8, '#8b6236').px(12, 10, '#8b6236');
  p.hline(4, 12, 4, d);
});

const eggs = icon((p) => {
  p.ellipse(6, 9, 3, 4, '#f6eedb');
  p.ellipse(10, 10, 3, 4, '#efdcb8');
  p.px(5, 7, WHITE).px(4, 8, WHITE).px(9, 8, '#f8eed6');
  p.vline(12, 10, 3, '#d9c29a').hline(9, 13, 3, '#d9c29a');
});

const chicken = icon((p) => {
  // Schale mit rohem Filet
  p.rect(1, 10, 14, 3, '#9ec9e0');
  p.hline(1, 10, 14, '#c3e0ee');
  p.hline(2, 13, 12, '#7fb0cb');
  p.ellipse(8, 8, 5, 3, '#f2b6a4');
  p.ellipse(7, 7, 3, 2, '#f8cdbd');
  p.px(11, 9, '#d9917e').px(12, 8, '#d9917e').hline(5, 10, 6, '#e19f8b');
});

const tofu = icon((p) => {
  // Würfel
  p.rect(3, 6, 8, 8, '#f3ecd8');
  p.rect(11, 5, 2, 8, '#d9ceb2');
  p.px(11, 13, '#d9ceb2');
  poly(
    p,
    [
      [3, 6],
      [5, 3],
      [13, 3],
      [11, 6],
    ],
    '#fbf6e8',
  );
  poly(
    p,
    [
      [11, 6],
      [13, 3],
      [13, 11],
      [11, 14],
    ],
    '#ddd2b6',
  );
  p.px(5, 8, '#e6dcc2').px(8, 11, '#e6dcc2').px(9, 8, '#e6dcc2');
});

const vegetables = icon((p) => {
  // Karotte
  poly(
    p,
    [
      [3, 13],
      [9, 5],
      [11, 7],
    ],
    '#ec8a3c',
  );
  p.px(6, 9, '#c96b26').px(8, 8, '#c96b26').px(5, 11, '#c96b26');
  p.rect(9, 3, 2, 2, '#5f9c4a').px(11, 4, '#7db862').px(10, 2, '#7db862').px(12, 3, '#5f9c4a');
  // Brokkoli
  p.rect(11, 11, 2, 4, '#8cbf6a');
  p.circle(12, 9, 2, '#4f8f3e');
  p.circle(10, 10, 2, '#5f9c4a');
  p.circle(14, 10, 1, '#4f8f3e');
  p.px(10, 9, '#7db862').px(12, 8, '#7db862');
});

const fruit = icon((p) => {
  // Banane hinten
  poly(
    p,
    [
      [8, 4],
      [14, 6],
      [15, 11],
      [13, 9],
      [9, 6],
    ],
    '#f2d057',
  );
  p.px(14, 11, '#a07a2a').px(8, 4, '#7a5134');
  // Apfel
  p.circle(6, 10, 4, '#d84a3a');
  p.circle(5, 9, 2, '#e8685a');
  p.px(4, 8, '#f6a89c');
  p.px(8, 12, '#a8362a').px(7, 13, '#a8362a');
  p.vline(6, 4, 3, '#7a5134');
  p.rect(7, 4, 2, 1, '#6faa4d').px(8, 3, '#6faa4d');
});

const bread = icon((p) => {
  p.roundRect(1, 6, 14, 8, '#c8843f', 3);
  p.roundRect(2, 5, 12, 6, '#dc9d55', 3);
  p.hline(3, 6, 8, '#e9b877');
  p.px(5, 7, '#b5722f').px(6, 8, '#b5722f').px(8, 7, '#b5722f').px(9, 8, '#b5722f').px(11, 7, '#b5722f').px(12, 8, '#b5722f');
  p.hline(2, 13, 12, '#a86a30');
});

const yogurt = icon((p) => {
  poly(
    p,
    [
      [3, 5],
      [13, 5],
      [12, 14],
      [4, 14],
    ],
    '#f6f0e2',
  );
  p.rect(2, 3, 12, 2, '#e98fb0');
  p.hline(3, 3, 5, '#f4b6cc');
  p.rect(5, 8, 6, 3, '#e98fb0');
  p.px(7, 9, WHITE).px(8, 9, WHITE);
  p.vline(11, 6, 7, '#ddd3c0');
});

const milk = icon((p) => {
  p.rect(4, 6, 8, 9, '#f6f0e2');
  poly(
    p,
    [
      [4, 6],
      [6, 2],
      [10, 2],
      [12, 6],
    ],
    '#5c9bd6',
  );
  p.rect(6, 1, 4, 2, '#4a86c0');
  p.rect(4, 9, 8, 3, '#5c9bd6');
  p.px(6, 10, WHITE).px(7, 10, WHITE).px(9, 10, WHITE);
  p.vline(11, 6, 9, '#ddd3c0');
});

const energyBar = icon((p) => {
  poly(
    p,
    [
      [1, 10],
      [10, 3],
      [15, 7],
      [6, 14],
    ],
    '#e8904a',
  );
  poly(
    p,
    [
      [4, 9],
      [10, 5],
      [12, 7],
      [6, 11],
    ],
    '#f6c25b',
  );
  p.px(7, 8, '#b5651f').px(9, 7, '#b5651f');
  p.line(1, 10, 3, 12, '#c96f2c');
  p.line(13, 5, 15, 7, '#c96f2c');
});

const sportsDrink = icon((p) => {
  p.rect(6, 1, 4, 2, PAL.red);
  p.rect(7, 3, 2, 1, '#e6e6e6');
  p.roundRect(4, 4, 8, 11, '#9fd8ee', 1);
  p.rect(4, 7, 8, 7, '#45a9d6');
  p.rect(4, 8, 8, 3, WHITE);
  p.rect(6, 9, 4, 1, '#45a9d6');
  p.vline(5, 5, 9, '#c9ecf7');
  p.vline(11, 7, 7, '#2f86b5');
});

const herbalTea = icon((p) => {
  p.rect(3, 6, 9, 8, WHITE);
  p.rect(4, 6, 7, 1, '#8cbf6a');
  p.vline(11, 7, 7, '#ddd3c0');
  p.hline(4, 14, 7, '#ddd3c0');
  p.rect(12, 8, 2, 1, WHITE).px(13, 9, WHITE).px(13, 10, WHITE).rect(12, 11, 2, 1, WHITE);
  p.vline(9, 6, 4, '#c8b07a');
  p.rect(8, 10, 3, 2, '#8cbf6a');
}, (p) => steam(p, 5));

const porridge = icon(
  (p) => {
    p.ellipse(8, 9, 5, 2, '#e9d6a6');
    p.px(6, 8, '#f6e9c7').px(9, 8, '#f6e9c7');
    bowl(p, '#7fa7c9');
  },
  (p) => steam(p, 5),
);

const oatmealFruit = icon((p) => {
  p.ellipse(8, 8, 5, 2, '#e9d6a6');
  p.px(5, 7, '#d84a3a').px(6, 8, '#d84a3a').px(9, 7, '#6c5fb0').px(10, 8, '#6c5fb0').px(12, 8, '#d84a3a');
  p.px(7, 7, '#f2d057').px(8, 7, '#f2d057').px(11, 7, '#f2d057');
  bowl(p, '#e98f6c');
});

const riceBowl = icon((p) => {
  p.ellipse(8, 7, 5, 3, WHITE);
  p.px(5, 6, '#e8e2d2').px(10, 5, '#e8e2d2');
  p.rect(9, 6, 3, 2, '#c8843f');
  p.px(10, 6, '#dc9d55');
  p.rect(5, 7, 2, 2, '#6fbf73').px(4, 8, '#4f8f3e');
  p.px(7, 8, '#ec8a3c');
  bowl(p, '#5c7fb0');
});

const omelette = icon((p) => {
  p.ellipse(8, 10, 7, 3, WHITE);
  p.hline(3, 13, 10, '#ddd3c0');
  poly(
    p,
    [
      [3, 10],
      [6, 5],
      [12, 5],
      [13, 10],
    ],
    '#f2c94c',
  );
  p.hline(4, 10, 9, '#d9a93a');
  p.px(6, 7, '#6fbf73').px(9, 6, PAL.red).px(10, 8, '#6fbf73').px(7, 6, '#fbe7a1').px(8, 6, '#fbe7a1');
});

const veggiePan = icon((p) => {
  p.rect(11, 9, 5, 2, PAL.woodDark);
  p.ellipse(7, 9, 6, 4, '#4a4651');
  p.ellipse(7, 8, 5, 3, '#6c6876');
  p.px(4, 8, '#ec8a3c').px(5, 7, '#6fbf73').px(7, 8, '#f2c94c').px(8, 7, PAL.red).px(9, 9, '#6fbf73').px(6, 9, '#dcb06b');
  p.px(10, 7, '#dcb06b').px(7, 10, '#ec8a3c');
});

const yogurtFruit = icon((p) => {
  // Glas mit Joghurt & Beeren
  p.rect(4, 4, 8, 10, '#dcebf2');
  p.rect(5, 6, 6, 7, WHITE);
  p.hline(5, 9, 6, '#e98fb0');
  p.px(6, 5, PAL.red).px(8, 4, '#6c5fb0').px(9, 5, PAL.red).px(7, 4, '#f2d057');
  p.vline(11, 4, 10, '#b7cfdc');
  p.hline(4, 14, 8, '#b7cfdc');
});

// ───────────────────────────── Kleidung & Ausrüstung ─────────────────────────────

const clothHoodie = icon((p) => {
  const b = '#3f7a52';
  const d = '#2f5e3e';
  const l = '#5b9a6c';
  p.rect(4, 4, 8, 10, b);
  p.rect(1, 5, 3, 8, b);
  p.rect(12, 5, 3, 8, b);
  p.rect(5, 2, 6, 3, d);
  p.rect(6, 3, 4, 2, '#24482f');
  p.vline(1, 5, 8, l).vline(4, 5, 8, l);
  p.hline(1, 12, 3, d).hline(12, 12, 3, d);
  p.hline(5, 11, 6, d);
  p.px(7, 7, WHITE).px(8, 7, WHITE).px(7, 5, CREAM).px(8, 6, CREAM);
});

const clothRunners = icon((p) => {
  const b = '#ec8a6c';
  p.rect(2, 8, 12, 4, b);
  p.rect(3, 6, 6, 2, b);
  p.rect(9, 7, 4, 1, b);
  p.hline(1, 12, 14, WHITE);
  p.hline(1, 13, 14, '#d9d2c4');
  p.line(5, 10, 11, 8, WHITE);
  p.px(4, 7, '#f6b39c').px(5, 6, '#f6b39c');
  p.rect(13, 9, 2, 3, '#d06b50');
});

const clothWristband = icon((p) => {
  shape(p, (x, y) => {
    const d = Math.hypot(x - 8, (y - 8) * 1.25);
    return d <= 6.5 && d >= 3.5;
  }, '#d0573f');
  shape(p, (x, y) => {
    const d = Math.hypot(x - 8, (y - 8) * 1.25);
    return d <= 6.5 && d >= 3.5 && Math.abs(y - 8) < 1;
  }, WHITE);
  p.px(4, 5, '#e8806a').px(5, 4, '#e8806a');
});

const gymGloves = icon((p) => {
  const b = '#4a4651';
  p.rect(4, 6, 8, 8, b);
  for (let i = 0; i < 4; i++) p.rect(4 + i * 2, 3, 2, 3, i % 2 ? '#5c5866' : b);
  p.rect(1, 7, 3, 3, b);
  p.rect(4, 11, 8, 3, PAL.red);
  p.hline(4, 11, 8, '#e8806a');
  p.rect(6, 7, 4, 3, '#6c6876');
});

const fitnessTracker = icon((p) => {
  p.rect(6, 1, 4, 14, '#3f3d47');
  p.vline(6, 1, 14, '#55525f');
  p.rect(4, 4, 8, 8, '#2b2433');
  p.rect(5, 5, 6, 6, '#1f3a32');
  p.px(5, 8, '#6fe39a').px(6, 8, '#6fe39a').px(7, 6, '#6fe39a').px(8, 9, '#6fe39a').px(9, 7, '#6fe39a').px(10, 8, '#6fe39a');
});

// ───────────────────────────── UI-Icons ─────────────────────────────

const coin = icon((p) => {
  p.circle(8, 8, 6, GOLD_D);
  p.circle(7, 7, 6, GOLD);
  p.circle(7, 7, 4, '#f6d872');
  p.rect(6, 4, 2, 7, GOLD_D);
  p.px(6, 4, '#c08a26');
  p.px(4, 4, GOLD_L).px(3, 5, GOLD_L).px(4, 5, GOLD_L);
});

const energy = icon((p) => {
  poly(
    p,
    [
      [11, 1],
      [2.5, 9.5],
      [7.5, 9.5],
      [5, 15],
      [13.5, 6.5],
      [8.5, 6.5],
    ],
    '#f2c94c',
  );
  poly(
    p,
    [
      [11, 1],
      [3.5, 8.5],
      [6, 8.5],
      [10, 3],
    ],
    '#fff1a8',
  );
  p.px(7, 13, '#d99a2b').px(8, 12, '#d99a2b').px(9, 11, '#d99a2b').px(11, 8, '#d99a2b').px(12, 7, '#d99a2b');
});

const satiety = icon((p) => {
  // Keule
  p.ellipse(9, 6, 5, 4, '#cf7a3c');
  p.ellipse(8, 5, 3, 2, '#e8984f');
  p.px(7, 4, '#f6c08a');
  p.line(5, 9, 3, 12, '#cf7a3c');
  p.line(6, 10, 4, 12, '#cf7a3c');
  p.px(12, 8, '#a85d27').px(13, 7, '#a85d27').px(11, 9, '#a85d27');
  p.rect(2, 12, 2, 2, WHITE).px(1, 13, WHITE).px(2, 14, WHITE).px(4, 13, CREAM);
});

const regeneration = icon((p) => {
  // Blatt mit Pluszeichen
  shape(p, (x, y) => {
    const u = (x - 8) * 0.7 + (y - 8) * 0.7;
    const v = (x - 8) * 0.7 - (y - 8) * 0.7;
    return (u * u) / 49 + (v * v) / 14 <= 1;
  }, '#6fbf73');
  shape(p, (x, y) => {
    const u = (x - 7) * 0.7 + (y - 7) * 0.7;
    const v = (x - 7) * 0.7 - (y - 7) * 0.7;
    return (u * u) / 20 + (v * v) / 5 <= 1 && x < 8;
  }, '#9ad98f');
  p.line(3, 13, 12, 4, '#3f8a4f');
  p.rect(10, 10, 5, 1, WHITE).rect(12, 8, 1, 5, WHITE);
});

const wellbeing = icon((p) => {
  shape(p, heartFn(8, 8, 6.3), '#e98fb0');
  shape(p, heartFn(6.5, 6.5, 2.5), '#f6bfd2');
  p.px(6, 8, '#7a2f4a').px(10, 8, '#7a2f4a');
  p.px(6, 10, '#7a2f4a').hline(7, 11, 3, '#7a2f4a').px(10, 10, '#7a2f4a');
});

const xp = icon((p) => {
  poly(p, star(8, 8, 7.5, 2.6, 4, -Math.PI / 2), '#a08ac8');
  poly(p, star(8, 8, 4.5, 1.6, 4, -Math.PI / 2), '#d8ccf2');
  p.px(8, 8, WHITE).px(7, 7, WHITE);
  p.px(13, 2, '#d8ccf2').px(2, 13, '#d8ccf2');
});

const starIcon = icon((p) => {
  poly(p, star(8, 8.6, 7.4, 3, 5), GOLD);
  poly(p, star(7.4, 7.6, 3.6, 1.5, 5), GOLD_L);
  p.px(11, 11, GOLD_D).px(10, 12, GOLD_D).px(12, 10, GOLD_D);
});

const heart = icon((p) => {
  shape(p, heartFn(8, 8, 6.3), '#d84a5a');
  shape(p, heartFn(6.5, 6.5, 2.5), '#f08a96');
  p.px(5, 6, WHITE);
  p.px(11, 10, '#a8363f').px(10, 11, '#a8363f');
});

const clock = icon((p) => {
  p.circle(8, 8, 6, SILVER_D);
  p.circle(8, 8, 5, WHITE);
  p.vline(8, 4, 5, '#2b2433');
  p.hline(8, 8, 3, '#2b2433');
  p.px(8, 3, PAL.red).px(13, 8, SILVER_D).px(3, 8, SILVER_D).px(8, 13, SILVER_D);
  p.px(5, 4, '#e8e2d2');
});

const calendar = icon((p) => {
  p.rect(2, 3, 12, 11, WHITE);
  p.rect(2, 3, 12, 3, PAL.red);
  p.rect(4, 1, 2, 3, SILVER_D).rect(10, 1, 2, 3, SILVER_D);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) p.rect(4 + x * 2 + (x > 1 ? 1 : 0), 8 + y * 3, 1, 1, '#9aa3ad');
  p.rect(9, 10, 2, 2, PAL.red);
  p.hline(2, 13, 12, '#ddd3c0');
});

const bag = icon((p) => {
  const b = '#a86f43';
  p.rect(5, 1, 6, 3, PAL.woodDark);
  p.clear(6, 2, 4, 2);
  p.roundRect(2, 4, 12, 11, b, 2);
  p.rect(3, 4, 10, 4, '#c08557');
  p.hline(3, 8, 10, PAL.woodDark);
  p.rect(7, 7, 2, 3, GOLD);
  p.rect(4, 10, 8, 4, '#98623a');
  p.hline(4, 10, 8, '#87542f');
  p.vline(2, 6, 8, '#c08557');
});

const quest = icon((p) => {
  // Schriftrolle mit Ausrufezeichen
  p.rect(3, 2, 10, 12, '#f1e0b6');
  p.rect(2, 1, 12, 2, '#d9c18c');
  p.rect(2, 13, 12, 2, '#d9c18c');
  p.hline(3, 1, 10, '#e8d4a2');
  p.rect(7, 4, 2, 5, PAL.red);
  p.rect(7, 10, 2, 2, PAL.red);
  p.vline(12, 3, 10, '#d9c18c');
});

const stats = icon((p) => {
  p.rect(2, 9, 3, 5, '#5c9bd6');
  p.rect(6, 6, 3, 8, '#6fbf73');
  p.rect(10, 3, 3, 11, '#e8904a');
  p.vline(2, 9, 5, '#86b8e6').vline(6, 6, 8, '#9ad98f').vline(10, 3, 11, '#f3b073');
  p.hline(1, 14, 14, '#9aa3ad');
});

const skills = icon((p) => {
  // Kleiner Fähigkeitsbaum
  p.line(8, 12, 8, 7, '#a86f43');
  p.line(8, 8, 4, 5, '#a86f43');
  p.line(8, 8, 12, 5, '#a86f43');
  p.circle(8, 12, 2, '#6fbf73');
  p.circle(4, 4, 2, '#5c9bd6');
  p.circle(12, 4, 2, '#e98fb0');
  p.circle(8, 7, 2, GOLD);
  p.px(7, 6, GOLD_L).px(3, 3, '#a6cdf0').px(11, 3, '#f6bfd2').px(7, 11, '#9ad98f');
});

const profile = icon((p) => {
  p.circle(8, 5, 3, '#eec09a');
  p.rect(5, 2, 6, 2, '#7a4b2f');
  p.px(5, 4, '#7a4b2f').px(10, 4, '#7a4b2f');
  p.roundRect(3, 9, 10, 6, '#5c9bd6', 2);
  p.hline(4, 9, 8, '#86b8e6');
  p.rect(7, 9, 2, 2, '#eec09a');
});

const settings = icon((p) => {
  const g = '#9aa3ad';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const x = Math.round(8 + Math.cos(a) * 5.5 - 1);
    const y = Math.round(8 + Math.sin(a) * 5.5 - 1);
    p.rect(x, y, 2, 2, g);
  }
  p.circle(8, 8, 5, g);
  p.circle(8, 8, 2, '#4a4651');
  p.px(5, 5, '#c4cbd3').px(6, 4, '#c4cbd3').px(4, 6, '#c4cbd3');
});

const pause = icon((p) => {
  p.circle(8, 8, 6, '#5c9bd6');
  p.rect(5, 5, 2, 6, WHITE);
  p.rect(9, 5, 2, 6, WHITE);
  p.px(4, 4, '#86b8e6');
});

const strength = icon((p) => {
  // Angespannter Oberarm
  const s = '#eec09a';
  const d = '#d9a07a';
  p.rect(2, 9, 8, 4, s);
  p.ellipse(7, 8, 4, 3, s);
  p.rect(9, 3, 3, 8, s);
  p.rect(10, 1, 4, 4, s);
  p.hline(10, 1, 4, d);
  p.px(13, 2, d).px(13, 3, d);
  p.hline(3, 12, 8, d);
  p.vline(11, 4, 7, d);
  p.px(5, 7, '#f8dcc2').px(6, 6, '#f8dcc2');
  p.rect(1, 9, 2, 4, PAL.red);
});

const endurance = icon((p) => {
  // Laufende Figur
  const c = '#3f8d8a';
  p.circle(10, 3, 2, c);
  p.line(9, 5, 7, 10, c);
  p.line(8, 5, 6, 10, c);
  p.line(8, 6, 12, 8, c);
  p.line(8, 6, 4, 6, c);
  p.line(4, 6, 3, 8, c);
  p.line(7, 10, 10, 12, c);
  p.line(10, 12, 9, 15, c);
  p.line(6, 10, 4, 13, c);
  p.line(4, 13, 1, 13, c);
  p.px(9, 2, '#6fc2be');
});

const mobility = icon((p) => {
  // Figur im Sternsprung
  const c = '#9b7fc9';
  p.circle(8, 3, 2, c);
  p.rect(7, 5, 3, 5, c);
  p.line(7, 6, 2, 2, c);
  p.line(9, 6, 14, 2, c);
  p.line(7, 9, 3, 14, c);
  p.line(9, 9, 13, 14, c);
  p.px(7, 2, '#c9b6ea').px(8, 6, '#c9b6ea');
});

const cooking = icon((p) => {
  // Kochmütze
  p.circle(5, 6, 3, WHITE);
  p.circle(11, 6, 3, WHITE);
  p.circle(8, 4, 3, WHITE);
  p.rect(4, 7, 8, 5, WHITE);
  p.rect(4, 11, 8, 3, '#e8e2d2');
  p.hline(4, 11, 8, '#d6cdb8');
  p.px(9, 3, '#e8e2d2').px(12, 6, '#e8e2d2').px(6, 9, '#e8e2d2');
});

const check = icon((p) => {
  poly(
    p,
    [
      [2, 8],
      [5, 5],
      [7, 8],
      [12, 2],
      [15, 5],
      [7, 14],
    ],
    '#6fbf73',
  );
  p.px(5, 6, '#9ad98f').px(12, 3, '#9ad98f').px(13, 4, '#9ad98f');
});

const lock = icon((p) => {
  shape(p, (x, y) => {
    const d = Math.hypot(x - 8, y - 6);
    return y < 8 && d <= 4.6 && d >= 2.6;
  }, SILVER_D);
  p.roundRect(3, 7, 10, 8, GOLD, 1);
  p.hline(4, 7, 8, GOLD_L);
  p.rect(7, 9, 2, 3, '#7a5a1e');
  p.hline(3, 14, 10, GOLD_D);
});

const music = icon((p) => {
  p.rect(5, 3, 2, 9, '#5c9bd6');
  p.rect(11, 2, 2, 9, '#5c9bd6');
  p.rect(5, 2, 8, 2, '#4a86c0');
  p.ellipse(4, 12, 2, 2, '#5c9bd6');
  p.ellipse(10, 11, 2, 2, '#5c9bd6');
  p.px(3, 11, '#a6cdf0').px(9, 10, '#a6cdf0');
});

const sound = icon((p) => {
  p.rect(2, 6, 3, 4, '#9aa3ad');
  poly(
    p,
    [
      [4, 6],
      [9, 2],
      [9, 14],
      [4, 10],
    ],
    '#c4cbd3',
  );
  p.vline(11, 6, 4, '#5c9bd6');
  p.px(12, 5, '#5c9bd6').px(12, 10, '#5c9bd6');
  p.vline(13, 5, 6, '#5c9bd6');
  p.px(14, 4, '#5c9bd6').px(14, 11, '#5c9bd6');
});

const save = icon((p) => {
  p.rect(2, 2, 12, 12, '#4c6b8c');
  p.rect(4, 2, 7, 4, '#c4cbd3');
  p.rect(8, 3, 2, 2, '#4c6b8c');
  p.rect(4, 8, 8, 6, WHITE);
  p.hline(5, 10, 6, '#c4cbd3').hline(5, 12, 6, '#c4cbd3');
  p.vline(2, 2, 12, '#5f80a3');
});

const home = icon((p) => {
  poly(
    p,
    [
      [1, 8],
      [8, 1],
      [15, 8],
    ],
    PAL.roofRed,
  );
  p.rect(3, 8, 10, 7, PAL.wallPeach);
  p.rect(7, 10, 3, 5, PAL.door);
  p.rect(4, 9, 2, 2, PAL.windowGlass);
  p.rect(11, 9, 1, 2, PAL.windowGlass);
  p.hline(2, 8, 12, PAL.roofRedDark);
  p.px(6, 4, PAL.roofRedLight).px(5, 5, PAL.roofRedLight);
});

const sun = icon((p) => {
  const r = '#f2c94c';
  p.rect(7, 0, 2, 2, r).rect(7, 14, 2, 2, r).rect(0, 7, 2, 2, r).rect(14, 7, 2, 2, r);
  p.rect(2, 2, 2, 2, r).rect(12, 2, 2, 2, r).rect(2, 12, 2, 2, r).rect(12, 12, 2, 2, r);
  p.circle(8, 8, 4, '#f6a93b');
  p.circle(7, 7, 3, '#f8c95c');
  p.px(6, 6, '#fde9a8');
});

const moon = icon((p) => {
  shape(p, (x, y) => Math.hypot(x - 8, y - 8) <= 6.2 && Math.hypot(x - 11, y - 6) > 5, '#f3e3a5');
  shape(p, (x, y) => Math.hypot(x - 8, y - 8) <= 6.2 && Math.hypot(x - 11, y - 6) > 5 && x < 5, '#fbf1c9');
  p.px(12, 11, '#fbf1c9').px(13, 3, '#fbf1c9');
});

const trophy = icon((p) => {
  p.rect(4, 2, 8, 6, GOLD);
  p.rect(5, 8, 6, 1, GOLD);
  p.rect(6, 9, 4, 1, GOLD_D);
  p.rect(7, 10, 2, 2, GOLD_D);
  p.rect(4, 12, 8, 2, PAL.woodDark);
  p.hline(4, 12, 8, PAL.wood);
  p.rect(1, 3, 3, 1, GOLD).px(1, 4, GOLD).px(2, 5, GOLD).px(3, 6, GOLD);
  p.rect(12, 3, 3, 1, GOLD).px(14, 4, GOLD).px(13, 5, GOLD).px(12, 6, GOLD);
  p.vline(5, 3, 4, GOLD_L);
  p.vline(11, 3, 5, GOLD_D);
});

const dumbbell = icon((p) => {
  p.rect(4, 7, 8, 2, SILVER);
  p.rect(1, 4, 3, 8, '#4a4651');
  p.rect(12, 4, 3, 8, '#4a4651');
  p.vline(1, 4, 8, '#6c6876').vline(12, 4, 8, '#6c6876');
  p.hline(4, 7, 8, WHITE);
});

const shoe = icon((p) => {
  const b = '#5c9bd6';
  p.rect(2, 8, 11, 4, b);
  p.rect(3, 5, 5, 3, b);
  p.rect(8, 7, 4, 1, b);
  p.hline(1, 12, 14, WHITE);
  p.hline(1, 13, 14, '#d9d2c4');
  p.hline(4, 6, 3, '#a6cdf0');
  p.px(9, 8, WHITE).px(10, 9, WHITE);
  p.rect(13, 9, 2, 3, '#4a86c0');
});

const pan = icon((p) => {
  p.rect(10, 9, 6, 2, PAL.woodDark);
  p.hline(10, 9, 6, PAL.wood);
  p.ellipse(6, 9, 5, 4, '#3f3d47');
  p.ellipse(6, 8, 4, 3, '#5c5866');
  p.ellipse(6, 8, 2, 1, '#f6eedb');
  p.px(6, 8, '#f2c94c');
  p.px(3, 6, '#7a7686');
});

const cart = icon((p) => {
  const m = '#9aa3ad';
  p.hline(1, 2, 3, m);
  p.line(3, 2, 5, 10, m);
  poly(
    p,
    [
      [4, 4],
      [15, 4],
      [13, 10],
      [5, 10],
    ],
    m,
  );
  poly(
    p,
    [
      [5, 5],
      [14, 5],
      [12.6, 9],
      [6, 9],
    ],
    '#c4cbd3',
  );
  p.vline(8, 5, 4, m).vline(11, 5, 4, m);
  p.hline(5, 11, 9, m);
  p.rect(5, 13, 2, 2, '#4a4651');
  p.rect(11, 13, 2, 2, '#4a4651');
});

export const ICON_DRAWERS: Record<string, IconDrawer> = {
  // Lebensmittel & Mahlzeiten
  rice,
  oats,
  potatoes,
  eggs,
  chicken,
  tofu,
  vegetables,
  fruit,
  bread,
  yogurt,
  milk,
  energy_bar: energyBar,
  sports_drink: sportsDrink,
  herbal_tea: herbalTea,
  porridge,
  oatmeal_fruit: oatmealFruit,
  rice_bowl: riceBowl,
  omelette,
  veggie_pan: veggiePan,
  yogurt_fruit: yogurtFruit,
  // Kleidung & Ausrüstung
  cloth_hoodie: clothHoodie,
  cloth_runners: clothRunners,
  cloth_wristband: clothWristband,
  gym_gloves: gymGloves,
  fitness_tracker: fitnessTracker,
  // UI
  coin,
  energy,
  satiety,
  regeneration,
  wellbeing,
  xp,
  clock,
  calendar,
  bag,
  quest,
  stats,
  skills,
  profile,
  settings,
  pause,
  strength,
  endurance,
  mobility,
  cooking,
  check,
  lock,
  star: starIcon,
  heart,
  music,
  sound,
  save,
  home,
  sun,
  moon,
  trophy,
  dumbbell,
  shoe,
  pan,
  cart,
};
