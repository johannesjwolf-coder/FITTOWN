/**
 * 2.0: Tiere, Fahrzeuge, Radfahrer und Umgebungseffekte (prozedurale Pixel-Art).
 *
 * Jeder Drawer zeichnet genau EINEN Frame (Grösse laut creatureSpec) an die Position des Pinsels.
 * Die Bedeutung eines Frame-Index ergibt sich aus `spec.anims`. Rechts-Animationen sind gespiegelte
 * Links-Animationen. Bodentiere und Fahrzeuge enthalten bereits einen weichen Bodenschatten.
 */
import type { ObjectDrawer } from './index';
import type { Appearance } from '../../types/game';
import { DEFAULT_APPEARANCE } from '../../data/appearance';
import { CREATURE_SHEETS, type CreatureSheetSpec } from './creatureSpec';
import { createCanvas, hexToRgb, PAL, Px, shade, shadow } from './pixel';
import { drawText, textWidth } from './font';
import { drawCharacterFrame } from './character';

// ───────────────────────────── Infrastruktur ─────────────────────────────

const INK = hexToRgb(PAL.outline);

/** Ermittelt Animationsname und Index innerhalb der Animation für einen Frame. */
function frameInfo(spec: CreatureSheetSpec, frame: number): { anim: string; i: number } {
  for (const [anim, frames] of Object.entries(spec.anims)) {
    const i = frames.indexOf(frame);
    if (i >= 0) return { anim, i };
  }
  const first = Object.keys(spec.anims)[0];
  return { anim: first, i: 0 };
}

/** Automatische 1-px-Kontur in abgedunkelter Nachbarfarbe (wie bei Charakteren). */
function outline(canvas: HTMLCanvasElement, strength = 0.74): void {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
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

function mirrorCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = createCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

interface SheetOpts {
  /** Kontur automatisch ergänzen (Standard: ja). */
  outline?: boolean;
  /** Rechts-Animationen nicht automatisch spiegeln (Drawer erledigt das selbst). */
  noMirror?: boolean;
  /** Bodenschatten (nach der Kontur, ohne Umriss). */
  shadow?: (p: Px, anim: string, i: number) => void;
}

/**
 * Baut einen Drawer: `draw` bekommt die (ggf. auf "_left" umgeschriebene) Animation und den Index.
 * Rechts-Varianten werden gespiegelt.
 */
function sheet(id: string, draw: (p: Px, anim: string, i: number) => void, opts: SheetOpts = {}): ObjectDrawer {
  return (target, frame) => {
    const spec = CREATURE_SHEETS.find((s) => s.id === id)!;
    const info = frameInfo(spec, frame);
    const mirror = !opts.noMirror && info.anim.endsWith('_right') && Object.keys(spec.anims).some((a) => a === info.anim.replace(/_right$/, '_left'));
    const anim = mirror ? info.anim.replace(/_right$/, '_left') : info.anim;
    const body = createCanvas(spec.w, spec.h);
    draw(new Px(body.getContext('2d')!), anim, info.i);
    if (opts.outline !== false) outline(body);
    const final = createCanvas(spec.w, spec.h);
    const fp = new Px(final.getContext('2d')!);
    if (opts.shadow) opts.shadow(fp, anim, info.i);
    fp.ctx.drawImage(mirror ? mirrorCanvas(body) : body, 0, 0);
    target.ctx.drawImage(final, Math.round(target.ox), Math.round(target.oy));
  };
}

const softShadow = (cx: number, cy: number, rx: number, ry: number, a = 0.22) => (p: Px) => p.groundShadow(cx, cy, rx, ry, a);

// ───────────────────────────── Hunde ─────────────────────────────

interface Coat {
  base: string;
  light: string;
  dark: string;
  deep: string;
  /** Schnauze, Brust, Pfoten */
  accent: string;
  /** Ohren */
  ear: string;
  /** Optionaler Fleck (Border Collie). */
  patch?: string;
}

const coat = (base: string, accent: string, ear?: string, patch?: string): Coat => ({
  base,
  light: shade(base, 0.18),
  dark: shadow(base, 0.22),
  deep: shadow(base, 0.4),
  accent,
  ear: ear ?? shadow(base, 0.28),
  patch,
});

const DOG_COATS: Record<string, Coat> = {
  dog_brown: coat('#a8703f', '#e6c8a0', '#7a4e2a'),
  dog_white: coat('#3e3843', '#f3efe6', '#2e2932', '#f3efe6'),
  dog_golden: coat('#e0a85a', '#f6dcae', '#c48a40'),
};

/** Laufbein-Versatz pro Walk-Frame: [nahVorn, fernVorn, fernHinten, nahHinten] (dx, lift). */
const DOG_STEP: [number, number][][] = [
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [-1, 1],
    [1, 0],
    [-1, 0],
    [1, 1],
  ],
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [1, 0],
    [-1, 1],
    [1, 1],
    [-1, 0],
  ],
];

function dogSide(p: Px, c: Coat, walk: number, i: number, idle: boolean) {
  const bob = !idle && (walk === 1 || walk === 3) ? -1 : 0;
  const steps = idle ? DOG_STEP[0] : DOG_STEP[walk];
  const legXs = [7, 9, 15, 17];
  // Ferne Beine zuerst
  [1, 2].forEach((k) => {
    const [dx, lift] = steps[k];
    p.rect(legXs[k] + dx, 17, 2, 5 - lift, c.dark);
    p.px(legXs[k] + dx, 21 - lift, c.patch ? c.accent : c.deep);
  });
  // Schwanz
  const wagUp = idle && i === 1 ? 1 : 0;
  p.line(19, 13, 21, 10 - wagUp, c.base).line(20, 13, 22, 10 - wagUp, c.base);
  p.px(22, 9 - wagUp, c.patch ? c.accent : c.light);
  // Körper
  p.ellipse(13, 15 + bob, 7, 4, c.base);
  p.hline(9, 11 + bob, 9, c.light);
  p.hline(8, 12 + bob, 3, c.light);
  p.hline(9, 18 + bob, 9, c.dark);
  if (c.patch) {
    p.roundRect(7, 13 + bob, 4, 5, c.accent, 1);
    p.rect(15, 12 + bob, 3, 2, c.dark);
  } else p.roundRect(7, 14 + bob, 4, 3, c.accent, 1);
  // Nahe Beine
  [0, 3].forEach((k) => {
    const [dx, lift] = steps[k];
    p.rect(legXs[k] + dx, 17 + bob, 2, 5 - lift - bob, c.base);
    p.vline(legXs[k] + dx + 1, 17 + bob, 4 - lift - bob, c.dark);
    p.hline(legXs[k] + dx, 21 - lift, 2, c.patch ? c.accent : c.light);
  });
  // Kopf
  const hy = 10 + bob + (idle && i === 1 ? 1 : 0);
  p.circle(6, hy, 4, c.base);
  p.px(4, hy - 3, c.light).px(5, hy - 3, c.light).px(3, hy - 2, c.light);
  p.rect(1, hy + 1, 4, 3, c.accent);
  p.hline(1, hy + 3, 4, shade(c.accent, -0.12));
  p.rect(0, hy + 1, 2, 2, PAL.outline);
  p.px(1, hy + 1, '#6a6070');
  p.px(4, hy - 1, PAL.outline);
  p.px(4, hy - 2, '#fbf7ee');
  // Schlappohr
  p.rect(7, hy - 3, 3, 5, c.ear);
  p.vline(9, hy - 2, 4, shade(c.ear, -0.2));
  p.px(7, hy + 2, c.ear);
  // Halsband
  p.rect(9, hy + 2, 2, 3, PAL.red);
  p.px(9, hy + 4, PAL.yellow);
}

function dogFront(p: Px, c: Coat, walk: number, i: number, idle: boolean) {
  const bob = !idle && (walk === 1 || walk === 3) ? -1 : 0;
  const breathe = idle && i === 1 ? 1 : 0;
  const liftL = !idle && walk === 1 ? 1 : 0;
  const liftR = !idle && walk === 3 ? 1 : 0;
  // Körper
  p.ellipse(12, 17 + bob, 5, 4, c.base);
  p.hline(9, 20 + bob, 7, c.dark);
  p.roundRect(10, 15 + bob, 5, 4, c.accent, 1);
  // Beine
  p.rect(8, 18 + bob, 3, 4 - liftL - bob, c.base);
  p.rect(14, 18 + bob, 3, 4 - liftR - bob, c.base);
  p.hline(8, 21 - liftL, 3, c.patch ? c.accent : c.light);
  p.hline(14, 21 - liftR, 3, c.patch ? c.accent : c.light);
  p.vline(10, 18 + bob, 3, c.dark);
  p.vline(16, 18 + bob, 3, c.dark);
  // Kopf
  const hy = 9 + bob + breathe;
  p.circle(12, hy, 5, c.base);
  p.hline(10, hy - 4, 4, c.light);
  if (c.patch) p.rect(11, hy - 5, 2, 5, c.accent);
  // Ohren
  p.rect(6, hy - 3, 2, 6, c.ear).rect(16, hy - 3, 2, 6, c.ear);
  p.px(7, hy + 3, c.ear).px(16, hy + 3, c.ear);
  // Gesicht
  p.roundRect(9, hy + 1, 7, 4, c.accent, 1);
  p.rect(11, hy + 1, 3, 2, PAL.outline);
  p.px(11, hy + 1, '#6a6070');
  p.px(12, hy + 3, shade(c.accent, -0.3)).px(11, hy + 4, shade(c.accent, -0.3)).px(13, hy + 4, shade(c.accent, -0.3));
  p.rect(9, hy - 1, 2, 2, PAL.outline).rect(14, hy - 1, 2, 2, PAL.outline);
  p.px(9, hy - 1, '#fbf7ee').px(14, hy - 1, '#fbf7ee');
  // Halsband
  p.hline(9, hy + 5, 7, PAL.red);
  p.px(12, hy + 6, PAL.yellow);
}

function dogBack(p: Px, c: Coat, walk: number, i: number, idle: boolean) {
  const bob = !idle && (walk === 1 || walk === 3) ? -1 : 0;
  const liftL = !idle && walk === 1 ? 1 : 0;
  const liftR = !idle && walk === 3 ? 1 : 0;
  p.rect(8, 18 + bob, 3, 4 - liftR - bob, c.dark);
  p.rect(14, 18 + bob, 3, 4 - liftL - bob, c.dark);
  p.ellipse(12, 15 + bob, 5, 5, c.base);
  p.vline(12, 11 + bob, 7, c.light);
  p.hline(9, 19 + bob, 7, c.dark);
  if (c.patch) p.ellipse(12, 14 + bob, 3, 2, c.accent);
  // Schwanz
  const wag = idle ? (i === 1 ? 1 : -1) : walk % 2 === 0 ? 1 : -1;
  p.line(12, 18 + bob, 12 + wag * 2, 21 + bob, c.base).line(13, 18 + bob, 13 + wag * 2, 21 + bob, c.base);
  p.px(12 + wag * 2, 22 + bob, c.patch ? c.accent : c.light);
  // Kopf (Hinterkopf)
  const hy = 8 + bob;
  p.circle(12, hy, 4, c.base);
  p.hline(10, hy - 3, 4, c.light);
  p.rect(7, hy - 2, 2, 5, c.ear).rect(16, hy - 2, 2, 5, c.ear);
  p.hline(9, hy + 4, 7, PAL.red);
}

function dogSit(p: Px, c: Coat, i: number, wag: boolean) {
  // Schwanz
  const tw = wag ? (i === 0 ? -1 : 1) : 0;
  if (wag) p.line(16, 20, 20 + tw, 16 - Math.abs(tw), c.base).line(16, 21, 21 + tw, 17 - Math.abs(tw), c.base);
  else p.rect(16, 20, 4, 2, c.base);
  // Körper aufrecht
  p.ellipse(12, 16, 5, 5, c.base);
  p.ellipse(12, 20, 6, 2, c.base);
  p.hline(7, 21, 11, c.dark);
  p.roundRect(10, 13, 5, 5, c.accent, 1);
  p.rect(9, 17, 2, 5, c.base).rect(14, 17, 2, 5, c.base);
  p.hline(9, 21, 2, c.patch ? c.accent : c.light).hline(14, 21, 2, c.patch ? c.accent : c.light);
  p.vline(10, 18, 3, c.dark).vline(15, 18, 3, c.dark);
  // Kopf
  const hy = 8 + (wag ? 0 : i);
  p.circle(12, hy, 5, c.base);
  p.hline(10, hy - 4, 4, c.light);
  if (c.patch) p.rect(11, hy - 5, 2, 5, c.accent);
  p.rect(6, hy - 3, 2, 6, c.ear).rect(16, hy - 3, 2, 6, c.ear);
  p.roundRect(9, hy + 1, 7, 4, c.accent, 1);
  p.rect(11, hy + 1, 3, 2, PAL.outline);
  p.px(11, hy + 1, '#6a6070');
  if (wag) {
    // fröhlich, Zunge raus
    p.px(9, hy, PAL.outline).px(10, hy - 1, PAL.outline).px(11, hy, PAL.outline);
    p.px(13, hy, PAL.outline).px(14, hy - 1, PAL.outline).px(15, hy, PAL.outline);
    p.rect(12, hy + 4, 2, 2, '#e98f9b');
    p.px(12, hy + 3, shade(c.accent, -0.3));
  } else {
    p.rect(9, hy - 1, 2, 2, PAL.outline).rect(14, hy - 1, 2, 2, PAL.outline);
    p.px(9, hy - 1, '#fbf7ee').px(14, hy - 1, '#fbf7ee');
    p.px(12, hy + 3, shade(c.accent, -0.3)).px(11, hy + 4, shade(c.accent, -0.3)).px(13, hy + 4, shade(c.accent, -0.3));
  }
  p.hline(9, hy + 5, 7, PAL.red);
  p.px(12, hy + 6, PAL.yellow);
}

function dogDrawer(id: string): ObjectDrawer {
  const c = DOG_COATS[id];
  return sheet(
    id,
    (p, anim, i) => {
      if (anim === 'sit') return dogSit(p, c, i, false);
      if (anim === 'wag') return dogSit(p, c, i, true);
      const [kind, dir] = anim.split('_');
      const idle = kind === 'idle';
      const walk = idle ? 0 : i;
      if (dir === 'left') dogSide(p, c, walk, i, idle);
      else if (dir === 'up') dogBack(p, c, walk, i, idle);
      else dogFront(p, c, walk, i, idle);
    },
    { shadow: (p, anim) => (anim.includes('left') ? softShadow(12, 22, 9, 2)(p) : softShadow(12, 22, 6, 2)(p)) },
  );
}

// ───────────────────────────── Katzen ─────────────────────────────

interface CatCoat extends Coat {
  stripe?: string;
  eye: string;
}

const CAT_COATS: Record<string, CatCoat> = {
  cat_orange: { ...coat('#e8904a', '#f6e3c8', '#c96f2e'), stripe: '#c0652e', eye: '#7cc46a' },
  cat_black: { ...coat('#3e3843', '#f3efe6', '#2b2632'), eye: '#e8d45a' },
};

function catSide(p: Px, c: CatCoat, walk: number, i: number, idle: boolean) {
  const bob = !idle && walk % 2 === 1 ? -1 : 0;
  const s = idle ? 0 : [0, 1, 0, -1][walk];
  // Ferne Beine
  p.rect(7 - s, 14, 1, 4, c.dark).rect(13 + s, 14, 1, 4, c.dark);
  // Schwanz (hochgestellt, Spitze schwingt)
  const tip = idle && i === 1 ? 1 : 0;
  p.line(15, 12 + bob, 17, 9, c.base).line(17, 9, 17 + tip, 5, c.base).line(16, 12 + bob, 18, 9, c.base);
  p.px(17 + tip, 4, c.stripe ?? c.dark);
  // Körper
  p.ellipse(10, 13 + bob, 6, 3, c.base);
  p.hline(6, 10 + bob, 8, c.light);
  p.hline(6, 15 + bob, 9, c.dark);
  if (c.stripe) p.vline(9, 10 + bob, 3, c.stripe).vline(12, 10 + bob, 3, c.stripe).vline(14, 11 + bob, 2, c.stripe);
  // Nahe Beine
  p.rect(6 + s, 14 + bob, 2, 4 - bob, c.base).rect(12 - s, 14 + bob, 2, 4 - bob, c.base);
  if (!c.stripe) p.hline(6 + s, 17, 2, c.accent).hline(12 - s, 17, 2, c.accent);
  // Kopf
  const hy = 9 + bob;
  p.circle(4, hy, 3, c.base);
  p.rect(2, hy - 5, 2, 2, c.base).px(2, hy - 6, c.base);
  p.rect(5, hy - 5, 2, 2, c.base).px(6, hy - 6, c.base);
  p.px(3, hy - 4, '#e9a3a8').px(5, hy - 4, '#e9a3a8');
  p.px(3, hy, c.eye).px(2, hy, PAL.outline);
  p.px(1, hy + 1, '#e98f9b');
  p.hline(2, hy + 2, 2, c.accent);
  if (c.stripe) p.px(4, hy - 2, c.stripe).px(5, hy - 2, c.stripe);
}

function catFront(p: Px, c: CatCoat, walk: number, i: number, idle: boolean) {
  const bob = !idle && walk % 2 === 1 ? -1 : 0;
  const liftL = !idle && walk === 1 ? 1 : 0;
  const liftR = !idle && walk === 3 ? 1 : 0;
  // Schwanz seitlich
  const tw = idle && i === 1 ? 1 : 0;
  p.line(14, 15, 16, 12, c.base).line(16, 12, 16 + tw, 8, c.base);
  p.px(16 + tw, 7, c.stripe ?? c.dark);
  p.ellipse(10, 13 + bob, 4, 4, c.base);
  p.ellipse(10, 13 + bob, 2, 3, c.accent);
  p.rect(7, 15 + bob, 2, 3 - liftL - bob, c.base).rect(11, 15 + bob, 2, 3 - liftR - bob, c.base);
  p.hline(7, 17 - liftL, 2, c.accent).hline(11, 17 - liftR, 2, c.accent);
  const hy = 8 + bob;
  p.circle(10, hy, 4, c.base);
  p.rect(6, hy - 5, 2, 3, c.base).px(6, hy - 6, c.base);
  p.rect(12, hy - 5, 2, 3, c.base).px(13, hy - 6, c.base);
  p.px(7, hy - 4, '#e9a3a8').px(12, hy - 4, '#e9a3a8');
  if (c.stripe) p.hline(9, hy - 4, 2, c.stripe).px(8, hy - 3, c.stripe).px(11, hy - 3, c.stripe);
  p.ellipse(10, hy + 2, 2, 1, c.accent);
  p.rect(8, hy, 1, 2, c.eye).rect(12, hy, 1, 2, c.eye);
  p.px(8, hy + 1, PAL.outline).px(12, hy + 1, PAL.outline);
  p.px(10, hy + 2, '#e98f9b');
}

function catBack(p: Px, c: CatCoat, walk: number, i: number, idle: boolean) {
  const bob = !idle && walk % 2 === 1 ? -1 : 0;
  p.rect(7, 15 + bob, 2, 3 - bob, c.dark).rect(11, 15 + bob, 2, 3 - bob, c.dark);
  p.ellipse(10, 13 + bob, 4, 4, c.base);
  if (c.stripe) p.hline(8, 11 + bob, 5, c.stripe).hline(8, 13 + bob, 5, c.stripe).hline(8, 15 + bob, 5, c.stripe);
  const sway = idle ? i : walk % 2;
  p.line(10, 16 + bob, 12 + sway, 12, c.base).line(12 + sway, 12, 11 + sway, 8, c.base);
  p.px(11 + sway, 7, c.stripe ?? c.dark);
  const hy = 8 + bob;
  p.circle(10, hy, 4, c.base);
  p.rect(6, hy - 5, 2, 3, c.base).px(6, hy - 6, c.base);
  p.rect(12, hy - 5, 2, 3, c.base).px(13, hy - 6, c.base);
  if (c.stripe) p.hline(9, hy - 3, 2, c.stripe).hline(8, hy - 1, 4, c.stripe);
}

function catSit(p: Px, c: CatCoat, i: number, groom: boolean) {
  // Schwanz um die Pfoten
  p.hline(5, 17, 10, c.base).px(15, 16, c.base).px(16, 15, c.stripe ?? c.dark);
  p.ellipse(10, 13, 4, 5, c.base);
  p.ellipse(10, 14, 2, 3, c.accent);
  p.rect(8, 15, 1, 3, c.accent).rect(11, 15, 1, 3, c.accent);
  if (c.stripe) p.px(7, 11, c.stripe).px(13, 11, c.stripe).px(7, 14, c.stripe).px(13, 14, c.stripe);
  const hy = 6 + (groom && i === 1 ? 1 : 0);
  const hx = groom ? 9 : 10;
  p.circle(hx, hy, 4, c.base);
  p.rect(hx - 4, hy - 5, 2, 3, c.base).px(hx - 4, hy - 6, c.base);
  p.rect(hx + 2, hy - 5, 2, 3, c.base).px(hx + 3, hy - 6, c.base);
  p.px(hx - 3, hy - 4, '#e9a3a8').px(hx + 2, hy - 4, '#e9a3a8');
  if (c.stripe) p.hline(hx - 1, hy - 4, 2, c.stripe);
  p.ellipse(hx, hy + 2, 2, 1, c.accent);
  if (groom) {
    // Augen zu, Pfote am Mund
    p.hline(hx - 3, hy, 2, PAL.outline).hline(hx + 1, hy, 2, PAL.outline);
    p.rect(hx + 2, hy + 1 + i, 2, 4, c.base);
    p.hline(hx + 2, hy + 1 + i, 2, c.accent);
    p.px(hx + 1, hy + 3, '#e98f9b');
  } else {
    p.rect(hx - 2, hy, 1, 2, c.eye).rect(hx + 2, hy, 1, 2, c.eye);
    p.px(hx - 2, hy + 1, PAL.outline).px(hx + 2, hy + 1, PAL.outline);
    if (i === 1) p.hline(hx - 2, hy, 1, c.base).hline(hx + 2, hy, 1, c.base);
    p.px(hx, hy + 2, '#e98f9b');
  }
}

function catDrawer(id: string): ObjectDrawer {
  const c = CAT_COATS[id];
  return sheet(
    id,
    (p, anim, i) => {
      if (anim === 'sit') return catSit(p, c, i, false);
      if (anim === 'groom') return catSit(p, c, i, true);
      const [kind, dir] = anim.split('_');
      const idle = kind === 'idle';
      const walk = idle ? 0 : i;
      if (dir === 'left') catSide(p, c, walk, i, idle);
      else if (dir === 'up') catBack(p, c, walk, i, idle);
      else catFront(p, c, walk, i, idle);
    },
    { shadow: (p, anim) => (anim.includes('left') ? softShadow(10, 18, 7, 1)(p) : softShadow(10, 18, 5, 1)(p)) },
  );
}

// ───────────────────────────── Vögel ─────────────────────────────

interface BirdColors {
  body: string;
  light: string;
  dark: string;
  belly: string;
  beak: string;
  legs: string;
  neck?: string;
}

const SPARROW: BirdColors = { body: '#a47a52', light: '#c79d70', dark: '#6e5034', belly: '#eadbc2', beak: '#e8a23c', legs: '#8a6a50' };
const PIGEON: BirdColors = { body: '#a3abb5', light: '#c9d0d8', dark: '#6c7480', belly: '#bcc3cc', beak: '#e6dcc8', legs: '#d98a8a', neck: '#7cc4a0' };

function birdDraw(p: Px, b: BirdColors, anim: string, i: number, big: boolean) {
  const s = big ? 1 : 0;
  if (anim.startsWith('fly')) {
    // Seitenansicht im Flug (nach links), Flügel oben/unten
    p.ellipse(6 + s, 6, 3 + s, 2, b.body);
    p.hline(4, 7, 5 + s, b.belly);
    p.circle(3, 5, 2, b.body);
    if (b.neck) p.px(4, 6, b.neck).px(5, 6, b.neck);
    p.px(0, 5, b.beak).px(1, 5, b.beak);
    p.px(2, 4, PAL.outline);
    p.hline(9 + s, 5, 2, b.dark).hline(10 + s, 6, 2, b.dark);
    if (i === 0) {
      // Flügel oben
      p.line(5, 4, 8 + s, 0, b.dark).line(6, 4, 9 + s, 1, b.light).line(7, 4, 9 + s, 2, b.dark);
    } else {
      p.line(5, 8, 8 + s, 11, b.dark).line(6, 8, 9 + s, 10, b.light).line(7, 7, 9 + s, 9, b.dark);
    }
    return;
  }
  const peck = anim === 'peck';
  const hx = peck ? 3 : 3;
  const hy = peck ? 7 + i : 5 - (i === 1 && !peck ? 0 : 0);
  // Schwanz
  p.hline(9 + s, 7, 2, b.dark).hline(10 + s, 8, 2, b.dark);
  if (anim === 'perch' && i === 1) p.px(11 + s, 6, b.dark);
  // Körper
  p.ellipse(6 + s, 7, 3 + s, 2 + (big ? 1 : 0), b.body);
  p.hline(4, 9, 4 + s, b.belly);
  p.line(6, 6, 9 + s, 6, b.dark);
  p.px(7, 5, b.light);
  // Beine
  p.px(5, 10, b.legs).px(7 + s, 10, b.legs).px(5, 11, b.legs).px(7 + s, 11, b.legs);
  // Kopf
  p.circle(hx, hy, 2, b.body);
  if (b.neck) p.px(hx + 1, hy + 2, b.neck).px(hx + 2, hy + 1, b.neck);
  p.px(hx - 2, hy, b.beak).px(hx - 3, hy, b.beak);
  const eyeX = anim === 'perch' && i === 1 ? hx : hx - 1;
  p.px(eyeX, hy - 1, PAL.outline);
  p.px(hx, hy + 1, b.belly);
}

// ───────────────────────────── Ente, Eichhörnchen, Kaninchen ─────────────────────────────

function duckSwim(p: Px, anim: string, i: number) {
  const W = PAL.white;
  if (anim === 'dive') {
    // Kopf unter Wasser, Bürzel nach oben
    if (i === 0) {
      p.ellipse(11, 9, 5, 3, W);
      p.rect(14, 4, 3, 5, W);
      p.px(16, 3, '#dcd6c8');
      p.hline(7, 11, 10, '#dcd6c8');
      p.rect(5, 10, 3, 2, PAL.orange);
    } else {
      p.rect(9, 8, 4, 3, W);
      p.px(11, 7, W).px(10, 6, W);
      p.hline(9, 10, 4, '#dcd6c8');
    }
    return;
  }
  const bob = i;
  const y = 3 + bob;
  // Körper über Wasser
  p.ellipse(11, y + 6, 7, 3, W);
  p.rect(15, y + 3, 3, 2, W).px(18, y + 2, W);
  p.ellipse(11, y + 6, 4, 1, '#e3ddd0');
  p.hline(7, y + 7, 9, '#dcd6c8');
  // Kopf
  p.circle(5, y + 1, 3, W);
  p.rect(5, y + 3, 3, 3, W);
  p.px(4, y, PAL.outline);
  p.rect(0, y + 1, 3, 2, PAL.orange).px(0, y + 2, shade(PAL.orange, -0.3));
}

function duckWater(p: Px, anim: string, i: number) {
  // Wasserlinie & Ringe (ohne Kontur)
  const y = anim === 'dive' ? 11 : 10 + i;
  p.ellipse(10, y + 1, 9, 2, 'rgba(217,240,247,0.55)');
  p.hline(3, y, 15, 'rgba(255,255,255,0.75)');
  p.hline(4, y + 1, 13, 'rgba(74,141,176,0.5)');
  if (anim === 'dive' && i === 1) p.ellipse(10, y, 5, 1, 'rgba(255,255,255,0.6)');
}

function squirrelDraw(p: Px, anim: string, i: number) {
  const base = '#b65a26';
  const light = '#d98a52';
  const dark = '#7f3d1a';
  const belly = '#f2d8b8';
  const tail = '#e09858';
  const tailL = '#f6c08a';
  const tailD = '#b8692e';
  const tailBlob = (pts: [number, number][]) => {
    for (const [x, y] of pts) p.circle(x, y, 2, tail);
    for (const [x, y] of pts) p.px(x + 1, y + 1, tailD);
    for (const [x, y] of pts.slice(0, -1)) p.px(x - 1, y - 1, tailL);
  };
  if (anim.startsWith('run')) {
    // Schwanz buschig nach oben gebogen
    tailBlob(i === 0 ? [[10, 8], [11, 6], [11, 3], [9, 2]] : [[10, 7], [11, 5], [10, 2], [8, 2]]);
    p.ellipse(6, 9, 4, 2, base);
    p.vline(9, 8, 3, dark);
    p.hline(3, 11, 6, belly);
    p.hline(4, 7, 4, light);
    if (i === 0) {
      p.px(1, 11, dark).px(0, 12, dark).px(10, 11, dark).px(11, 12, dark);
    } else {
      p.px(4, 12, dark).px(5, 12, dark).px(7, 12, dark).px(8, 12, dark);
    }
    p.circle(3, 7, 2, base);
    p.px(3, 4, dark).px(3, 5, base).px(4, 5, base);
    p.px(2, 6, PAL.outline);
    p.px(0, 7, dark);
    p.px(3, 8, belly);
    return;
  }
  // Sitzend: grosser S-Schwanz hinter dem Körper
  tailBlob(i === 0 ? [[10, 11], [11, 9], [11, 6], [10, 3], [8, 2]] : [[10, 11], [11, 9], [11, 6], [11, 3], [9, 1]]);
  p.ellipse(6, 9, 3, 3, base);
  p.vline(9, 7, 5, dark);
  p.rect(4, 8, 2, 4, belly);
  p.circle(5, 5, 2, base);
  p.rect(4, 3, 3, 2, base);
  p.px(6, 2, dark).px(6, 1, dark);
  p.px(4, 4, PAL.outline);
  p.px(2, 6, dark);
  p.px(4, 6, belly);
  // Pfötchen mit Nuss
  p.px(3, 8, base).px(2, 8, '#a86f43').px(2, 9, '#87542f');
  p.hline(4, 12, 5, dark);
}

function rabbitDraw(p: Px, anim: string, i: number) {
  const base = '#a89480';
  const light = '#c8b8a4';
  const dark = '#7a6a58';
  const belly = '#ece2d2';
  const pink = '#e9b2b2';
  const head = (hx: number, hy: number, earsBack: boolean, twitch: number) => {
    if (earsBack) {
      p.line(hx + 1, hy - 2, hx + 5, hy - 4, base).line(hx + 1, hy - 3, hx + 5, hy - 5, light);
    } else {
      p.rect(hx, hy - 7 + twitch, 2, 5 - twitch, base);
      p.rect(hx + 2, hy - 7, 2, 5, light);
      p.vline(hx + 3, hy - 6, 3, pink);
    }
    p.circle(hx, hy, 3, base);
    p.px(hx - 2, hy - 2, light).px(hx - 1, hy - 2, light);
    p.px(hx - 1, hy - 1, PAL.outline);
    p.px(hx - 3, hy, pink);
    p.px(hx - 1, hy + 1, belly);
  };
  if (anim.startsWith('hop') && i === 1) {
    // gestreckt in der Luft
    p.ellipse(7, 8, 5, 2, base);
    p.hline(4, 10, 6, belly);
    p.hline(5, 6, 5, light);
    p.line(10, 9, 13, 11, dark);
    p.circle(12, 7, 1, '#fbf7ee');
    head(3, 6, true, 0);
    p.px(1, 10, dark).px(0, 11, dark);
    return;
  }
  const crouch = anim.startsWith('hop');
  p.ellipse(8, 10, 4, 3, base);
  p.hline(5, 8, 5, light);
  p.rect(5, 10, 3, 3, belly);
  p.hline(5, 13, 7, dark);
  p.circle(12, 10, 1, '#fbf7ee');
  head(4, 7 + (crouch ? 1 : 0), crouch, i);
}

// ───────────────────────────── Schmetterlinge ─────────────────────────────

const BUTTERFLY_COLORS: Record<string, [string, string]> = {
  yellow: ['#f7d774', '#d8a83c'],
  white: ['#f6f1e4', '#c9c3b4'],
  blue: ['#8fb8e8', '#4a7fc0'],
  orange: ['#f0a05a', '#b85f26'],
};

function butterflyDraw(p: Px, anim: string, i: number) {
  const [c, d] = BUTTERFLY_COLORS[anim] ?? BUTTERFLY_COLORS.yellow;
  if (i === 0) {
    p.rect(1, 1, 3, 3, c).rect(4, 1, 0, 0, c);
    p.rect(5, 1, 2, 3, c).rect(4, 1, 0, 0, c);
    p.px(0, 1, c).px(7, 1, c);
    p.rect(1, 4, 2, 2, d).rect(5, 4, 2, 2, d);
    p.px(1, 2, d).px(6, 2, d);
    p.px(2, 2, '#fbf7ee');
  } else {
    p.rect(2, 1, 1, 4, c).rect(5, 1, 1, 4, c);
    p.px(2, 5, d).px(5, 5, d);
  }
  p.vline(4, 2, 4, PAL.outline);
  p.vline(3, 2, 0, PAL.outline);
  p.px(3, 1, PAL.outline).px(5, 0, PAL.outline).px(3, 0, PAL.outline);
}

// ───────────────────────────── Fahrzeuge ─────────────────────────────

function wheel(p: Px, cx: number, cy: number, r: number, frame: number) {
  p.circle(cx, cy, r, '#2e2a33');
  p.circle(cx, cy, r - 2, '#9aa3ad');
  p.circle(cx, cy, r - 3, '#6c7480');
  const a = frame === 0 ? 0 : Math.PI / 4;
  for (let k = 0; k < 4; k++) {
    const ang = a + (k * Math.PI) / 2;
    p.px(Math.round(cx + Math.cos(ang) * (r - 2)), Math.round(cy + Math.sin(ang) * (r - 2)), '#c4cbd3');
  }
  p.px(cx, cy, '#e6e9ed');
}

function carDraw(base: string) {
  const light = shade(base, 0.2);
  const dark = shadow(base, 0.22);
  const deep = shadow(base, 0.4);
  return (p: Px, _anim: string, i: number) => {
    // Unterbau (fährt nach links: Front links)
    p.roundRect(3, 17, 58, 12, base, 3);
    p.hline(4, 17, 56, light);
    p.hline(3, 27, 58, dark);
    p.hline(4, 28, 56, deep);
    // Motorhaube & Kofferraum von oben
    p.roundRect(4, 13, 14, 5, light, 2);
    p.roundRect(48, 13, 12, 5, light, 2);
    // Kabine
    p.roundRect(15, 5, 34, 13, base, 4);
    p.roundRect(18, 4, 28, 6, light, 3);
    p.hline(20, 4, 24, shade(base, 0.35));
    // Fenster
    p.roundRect(17, 10, 13, 6, '#a9d4ea', 1);
    p.roundRect(32, 10, 14, 6, '#a9d4ea', 1);
    p.hline(18, 10, 11, '#d8eef7').hline(33, 10, 12, '#d8eef7');
    p.vline(31, 10, 6, dark);
    // Türlinie & Griff
    p.vline(31, 18, 8, dark);
    p.hline(25, 20, 3, dark).hline(36, 20, 3, dark);
    // Lichter
    p.rect(3, 19, 3, 3, '#f7e8a0').px(3, 19, '#fffbe0');
    p.rect(59, 19, 2, 3, '#e0504a');
    // Stossstangen
    p.rect(2, 24, 4, 2, '#c4cbd3').rect(58, 24, 4, 2, '#c4cbd3');
    wheel(p, 15, 28, 6, i);
    wheel(p, 49, 28, 6, i);
  };
}

/** Lieferwagen: Karosserie wird für "rechts" gespiegelt, die Schrift bleibt lesbar. */
function vanDraw(p: Px, anim: string, i: number) {
  const right = anim === 'drive_right';
  const body = createCanvas(80, 44);
  vanBody(new Px(body.getContext('2d')!), i);
  p.ctx.drawImage(right ? mirrorCanvas(body) : body, Math.round(p.ox), Math.round(p.oy));
  const G = '#4f9a5e';
  const label = 'FRISCH';
  const tx = (right ? 3 : 20) + Math.round((57 - textWidth(label)) / 2);
  drawText(p, label, tx, 14, G);
  p.px(tx - 4, 17, '#e0504a').px(tx - 3, 16, '#7cc46a');
}

function vanBody(p: Px, i: number) {
  const W = '#f3ede0';
  const WL = '#fbf8f1';
  const WD = '#d6cfbf';
  const G = '#4f9a5e';
  // Kasten
  p.roundRect(20, 6, 57, 29, W, 2);
  p.rect(21, 5, 55, 3, WL);
  p.hline(20, 33, 57, WD);
  // Fahrerhaus (vorne links)
  p.roundRect(3, 16, 20, 19, W, 3);
  p.roundRect(7, 12, 15, 6, WL, 2);
  p.roundRect(6, 18, 13, 7, '#a9d4ea', 1);
  p.hline(7, 18, 11, '#d8eef7');
  p.hline(3, 33, 20, WD);
  // Grüner Streifen und Schrift
  p.rect(20, 25, 57, 3, G);
  p.hline(20, 25, 57, shade(G, 0.2));
  // Lichter
  p.rect(3, 26, 3, 3, '#f7e8a0');
  p.rect(75, 26, 2, 4, '#e0504a');
  p.rect(2, 31, 5, 2, '#c4cbd3');
  wheel(p, 15, 36, 6, i);
  wheel(p, 63, 36, 6, i);
}

// ───────────────────────────── Radfahrer ─────────────────────────────

interface CyclistLook {
  appearance: Appearance;
  helmet: string;
  bike: string;
}

const CYCLISTS: Record<string, CyclistLook> = {
  cyclist_a: {
    appearance: { ...DEFAULT_APPEARANCE, skinTone: 'skin2', hairStyle: 'short', hairColor: 'brown', top: 'tshirt', topColor: 'sky', bottom: 'joggers', bottomColor: 'navy', accessory: 'none' },
    helmet: '#d0573f',
    bike: '#3f7a52',
  },
  cyclist_b: {
    appearance: { ...DEFAULT_APPEARANCE, bodyType: 'slim', skinTone: 'skin4', hairStyle: 'ponytail', hairColor: 'black', top: 'tank', topColor: 'coral', bottom: 'shorts', bottomColor: 'charcoal', accessory: 'none' },
    helmet: '#7cc4a0',
    bike: '#e2b14a',
  },
  cyclist_c: {
    appearance: { ...DEFAULT_APPEARANCE, bodyType: 'strong', skinTone: 'skin5', hairStyle: 'buzz', hairColor: 'darkbrown', top: 'longsleeve', topColor: 'forest', bottom: 'leggings', bottomColor: 'charcoal', accessory: 'none' },
    helmet: '#e2b14a',
    bike: '#5c9bd6',
  },
};

const CLOTH: Record<string, string> = { navy: '#34497a', charcoal: '#45434e' };

/** Oberkörper des Charakters (ohne Beine) aus dem Layer-Generator. */
function upperBody(look: CyclistLook, dir: 'down' | 'left' | 'up'): HTMLCanvasElement {
  const c = createCanvas(32, 48);
  drawCharacterFrame(new Px(c.getContext('2d')!), look.appearance, 'idle', dir, 0);
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 32, 32, 16);
  return c;
}

function cyclistDraw(id: string) {
  const look = CYCLISTS[id];
  const pants = CLOTH[look.appearance.bottomColor] ?? '#45434e';
  const pantsD = shadow(pants, 0.25);
  const shorts = look.appearance.bottom === 'shorts';
  const skin = look.appearance.skinTone === 'skin2' ? '#eec09a' : look.appearance.skinTone === 'skin4' ? '#b9805a' : '#8f5a3c';
  const leg = (near: boolean) => (shorts ? (near ? skin : shadow(skin, 0.15)) : near ? pants : pantsD);
  const frameC = look.bike;
  const frameL = shade(frameC, 0.25);
  return (p: Px, anim: string, i: number) => {
    const dir = anim.replace('ride_', '') as 'left' | 'down' | 'up';
    const pedal = i;
    if (dir === 'left') {
      // Ferner Pedal-Fuss
      const farFoot = pedal === 0 ? [19, 30] : [13, 35];
      const nearFoot = pedal === 0 ? [13, 35] : [19, 30];
      p.line(17, 27, farFoot[0], farFoot[1], leg(false)).line(18, 27, farFoot[0] + 1, farFoot[1], leg(false));
      p.rect(farFoot[0] - 1, farFoot[1] + 1, 3, 1, '#2e2a33');
      // Räder (Reifen als Ring, Speichen drehen sich)
      for (const cx of [7, 25]) {
        for (let y = -6; y <= 6; y++)
          for (let x = -6; x <= 6; x++) {
            const d = Math.hypot(x, y);
            if (d <= 6.4 && d >= 4.8) p.px(cx + x, 32 + y, '#2e2a33');
          }
        p.px(cx, 32, '#c4cbd3');
        p.line(cx - 3, 32 + (pedal ? 1 : -1), cx + 3, 32 + (pedal ? -1 : 1), '#9aa3ad');
      }
      // Rahmen
      p.line(25, 32, 16, 32, frameC).line(16, 32, 18, 26, frameC).line(18, 26, 10, 25, frameC).line(10, 25, 7, 32, frameC).line(16, 32, 10, 25, frameC);
      p.line(18, 26, 25, 32, frameL);
      p.rect(16, 24, 5, 2, '#2e2a33');
      p.rect(8, 21, 2, 4, '#4a4552').rect(7, 21, 3, 1, '#2e2a33');
      p.px(16, 32, '#c4cbd3');
      // Oberkörper (Blick nach links)
      p.ctx.drawImage(upperBody(look, 'left'), Math.round(p.ox) + 1, Math.round(p.oy) - 6);
      // Nahes Bein
      p.line(15, 26, nearFoot[0], nearFoot[1], leg(true)).line(16, 26, nearFoot[0] + 1, nearFoot[1], leg(true));
      p.rect(nearFoot[0] - 1, nearFoot[1] + 1, 3, 1, '#2e2a33');
      // Arm zum Lenker
      p.line(14, 17, 9, 21, skin).line(15, 17, 10, 21, skin);
      // Helm
      p.roundRect(10, 1, 13, 5, look.helmet, 2);
      p.hline(12, 1, 6, shade(look.helmet, 0.3));
      p.px(14, 3, shadow(look.helmet, 0.3)).px(18, 3, shadow(look.helmet, 0.3));
      p.rect(9, 5, 3, 1, shadow(look.helmet, 0.3));
      return;
    }
    const front = dir === 'down';
    // Beine (alternierend hoch/tief)
    const lY = pedal === 0 ? 31 : 35;
    const rY = pedal === 0 ? 35 : 31;
    if (!front) {
      // Rückansicht: Rad zuerst, dann Fahrer
      p.rect(15, 28, 3, 11, '#2e2a33');
      p.vline(16, 29, 9, '#5a5560');
      p.rect(14, 26, 5, 2, '#2e2a33');
      p.px(16, 30, '#e0504a').px(16, 31, '#e0504a');
    }
    p.line(13, 27, 12, lY, leg(true)).line(14, 27, 13, lY, leg(true));
    p.line(19, 27, 20, rY, leg(true)).line(18, 27, 19, rY, leg(true));
    p.rect(11, lY + 1, 3, 2, '#2e2a33').rect(19, rY + 1, 3, 2, '#2e2a33');
    p.ctx.drawImage(upperBody(look, front ? 'down' : 'up'), Math.round(p.ox), Math.round(p.oy) - 6);
    if (front) {
      // Vorderrad + Lenker vor dem Fahrer
      p.rect(15, 28, 3, 11, '#2e2a33');
      p.vline(16, 29, 9, '#5a5560');
      p.rect(15, 27, 3, 2, frameC);
      p.hline(8, 25, 17, '#4a4552').hline(8, 24, 17, '#2e2a33');
      p.rect(7, 23, 2, 3, '#2e2a33').rect(24, 23, 2, 3, '#2e2a33');
      p.rect(8, 22, 3, 3, skin).rect(22, 22, 3, 3, skin);
      p.px(16, 28, '#f7e8a0').px(17, 28, '#f7e8a0');
    } else {
      p.hline(8, 23, 17, '#2e2a33');
      p.rect(7, 22, 2, 3, '#2e2a33').rect(24, 22, 2, 3, '#2e2a33');
    }
    // Helm
    p.roundRect(8, 1, 16, 6, look.helmet, 3);
    p.hline(11, 1, 6, shade(look.helmet, 0.3));
    p.px(12, 3, shadow(look.helmet, 0.3)).px(16, 2, shadow(look.helmet, 0.3)).px(20, 3, shadow(look.helmet, 0.3));
  };
}

// ───────────────────────────── Effekte ─────────────────────────────

const LEAF_COLORS: Record<string, [string, string, string]> = {
  green: ['#7db862', '#5f9c4a', '#467a37'],
  yellow: ['#f2d06a', '#e2b14a', '#b88a2c'],
  orange: ['#f0a05a', '#d8763a', '#a85424'],
};

function leafDraw(p: Px, anim: string) {
  const [l, b, d] = LEAF_COLORS[anim] ?? LEAF_COLORS.green;
  p.sprite(0, 0, ['..lb.', '.lbbd', 'lbbd.', '.bd..', 's....'], { l, b, d, s: d });
}

function sparkleDraw(p: Px, _anim: string, i: number) {
  const W = 'rgba(255,255,255,0.95)';
  const S = 'rgba(217,240,247,0.7)';
  if (i === 0) {
    p.px(3, 3, W);
    p.px(3, 2, S).px(3, 4, S).px(2, 3, S).px(4, 3, S);
  } else if (i === 1) {
    p.vline(3, 1, 5, S).hline(1, 3, 5, S);
    p.px(3, 3, W).px(3, 2, W).px(2, 3, W);
  } else {
    p.vline(3, 0, 7, S).hline(0, 3, 7, S);
    p.vline(3, 2, 3, W).hline(2, 3, 3, W);
    p.px(1, 1, 'rgba(217,240,247,0.4)').px(5, 1, 'rgba(217,240,247,0.4)').px(1, 5, 'rgba(217,240,247,0.4)').px(5, 5, 'rgba(217,240,247,0.4)');
  }
}

function smokeDraw(p: Px, _anim: string, i: number) {
  const a = [0.75, 0.55, 0.32][i];
  const r = [2, 3, 3][i];
  const cy = [5, 4, 3][i];
  p.circle(4, cy, r, `rgba(214,208,214,${a})`);
  p.circle(3, cy - 1, Math.max(1, r - 1), `rgba(240,236,240,${a})`);
}

function fireflyDraw(p: Px, _anim: string, i: number) {
  if (i === 0) {
    p.circle(2, 2, 2, 'rgba(220,255,140,0.35)');
    p.rect(1, 1, 3, 3, 'rgba(230,255,150,0.6)');
    p.px(2, 2, '#fbffd0');
  } else {
    p.rect(1, 1, 3, 3, 'rgba(200,240,120,0.3)');
    p.px(2, 2, '#d8f08a');
  }
}

function noteDraw(p: Px, _anim: string, i: number) {
  const c = '#5c9bd6';
  if (i === 0) {
    p.vline(5, 0, 6, c).px(6, 1, c).px(7, 2, c);
    p.ellipse(3, 6, 2, 1, c);
  } else {
    p.vline(2, 1, 5, c).vline(6, 0, 5, c).hline(2, 0, 5, c).hline(2, 1, 5, c);
    p.ellipse(1, 6, 1, 1, c).ellipse(5, 5, 1, 1, c);
  }
}

function heartDraw(p: Px, _anim: string, i: number) {
  const c = '#e98fb0';
  const l = '#f8c6d8';
  if (i === 0) {
    p.sprite(0, 0, ['.##.##..', '#l######', '#l######', '########', '.######.', '..####..', '...##...'], { '#': c, l });
  } else {
    p.sprite(1, 1, ['.#.#..', '#l####', '######', '.####.', '..##..'], { '#': c, l });
  }
}

function balloonDraw(p: Px, _anim: string, i: number) {
  const stripes = ['#d0573f', '#f4ead2', '#e2b14a', '#f4ead2', '#7cc4a0', '#f4ead2', '#d0573f'];
  // Hülle
  for (let y = 1; y <= 30; y++) {
    const t = (y - 15) / 14.5;
    let half = 13 * Math.sqrt(Math.max(0, 1 - t * t));
    if (y > 22) half = Math.min(half, 13 - (y - 22) * 1.1);
    const hw = Math.max(2, Math.round(half));
    for (let x = -hw; x <= hw; x++) {
      const band = Math.floor(((x + hw) / (hw * 2 + 1)) * stripes.length);
      let col = stripes[Math.min(stripes.length - 1, band)];
      if (x < -hw + 2) col = shade(col, 0.15);
      if (x > hw - 3) col = shadow(col, 0.18);
      if (y < 4) col = shade(col, 0.12);
      p.px(16 + x, y, col);
    }
  }
  p.hline(13, 31, 7, '#a86f43');
  // Seile
  p.line(12, 31, 13, 38, '#6b4024').line(20, 31, 19, 38, '#6b4024');
  // Brenner
  if (i === 0) {
    p.rect(15, 32, 3, 3, '#f2a03c');
    p.px(16, 31, '#fbe7a1').px(16, 32, '#fbe7a1');
  } else p.px(16, 34, '#f2a03c');
  // Korb
  p.rect(12, 38, 9, 7, '#a86f43');
  p.hline(12, 38, 9, '#c08557');
  p.hline(12, 41, 9, '#87542f');
  p.vline(14, 39, 6, '#87542f').vline(18, 39, 6, '#87542f');
  // FitTown-Herz
  p.sprite(14, 12, ['#.#', '###', '.#.'], { '#': '#d0573f' });
}

function ballDraw(p: Px, _anim: string, i: number) {
  // Wasserball mit rotierenden Farbsegmenten
  const cols = ['#d0573f', '#fbf7ee', '#5c9bd6', '#fbf7ee', '#f2c94c', '#fbf7ee'];
  const rot = (i * Math.PI) / 6;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const dx = x + 0.5 - 4;
      const dy = y + 0.5 - 4;
      if (Math.hypot(dx, dy) > 3.6) continue;
      const a = Math.atan2(dy, dx) + Math.PI + rot;
      const k = Math.floor((a / (Math.PI * 2)) * 6) % 6;
      let c = cols[k];
      if (dy > 1.5) c = shadow(c, 0.18);
      p.px(x, y, c);
    }
  p.px(4, 4, '#fbf7ee').px(3, 4, '#fbf7ee');
  p.px(2, 2, '#ffffff');
}

function bubbleDraw(p: Px) {
  p.roundRect(1, 1, 20, 16, '#fbf7ee', 4);
  p.hline(4, 16, 14, '#e8e0cf');
  p.hline(3, 15, 16, '#f2ecdf');
  p.rect(9, 17, 4, 1, '#fbf7ee');
  p.rect(10, 18, 2, 1, '#fbf7ee');
  p.px(10, 19, '#fbf7ee');
  p.px(3, 2, '#ffffff').px(4, 2, '#ffffff');
}

// ───────────────────────────── Registrierung ─────────────────────────────

const birdDrawer = (id: string, colors: BirdColors, big: boolean): ObjectDrawer =>
  sheet(id, (p, anim, i) => birdDraw(p, colors, anim, i, big), {
    shadow: (p, anim) => {
      if (!anim.startsWith('fly')) softShadow(6, 11, 3, 1, 0.18)(p);
    },
  });

export const CREATURE_DRAWERS: Record<string, ObjectDrawer> = {
  dog_brown: dogDrawer('dog_brown'),
  dog_white: dogDrawer('dog_white'),
  dog_golden: dogDrawer('dog_golden'),
  cat_orange: catDrawer('cat_orange'),
  cat_black: catDrawer('cat_black'),
  bird: birdDrawer('bird', SPARROW, false),
  pigeon: birdDrawer('pigeon', PIGEON, true),
  duck_swim: sheet('duck_swim', duckSwim, { shadow: duckWater }),
  squirrel: sheet('squirrel', squirrelDraw, { shadow: softShadow(7, 13, 4, 1, 0.18) }),
  rabbit: sheet('rabbit', rabbitDraw, { shadow: softShadow(7, 13, 5, 1, 0.18) }),
  butterfly: sheet('butterfly', butterflyDraw, { outline: false }),
  car_red: sheet('car_red', carDraw('#d0573f'), { shadow: softShadow(32, 33, 30, 3, 0.25) }),
  car_blue: sheet('car_blue', carDraw('#5c9bd6'), { shadow: softShadow(32, 33, 30, 3, 0.25) }),
  van_delivery: sheet('van_delivery', vanDraw, { noMirror: true, shadow: softShadow(40, 41, 38, 3, 0.25) }),
  cyclist_a: sheet('cyclist_a', cyclistDraw('cyclist_a'), { shadow: softShadow(16, 38, 11, 2, 0.22) }),
  cyclist_b: sheet('cyclist_b', cyclistDraw('cyclist_b'), { shadow: softShadow(16, 38, 11, 2, 0.22) }),
  cyclist_c: sheet('cyclist_c', cyclistDraw('cyclist_c'), { shadow: softShadow(16, 38, 11, 2, 0.22) }),
  fx_leaf: sheet('fx_leaf', leafDraw, { outline: false }),
  fx_sparkle: sheet('fx_sparkle', sparkleDraw, { outline: false }),
  fx_smoke: sheet('fx_smoke', smokeDraw, { outline: false }),
  fx_firefly: sheet('fx_firefly', fireflyDraw, { outline: false }),
  fx_note: sheet('fx_note', noteDraw),
  fx_heart: sheet('fx_heart', heartDraw),
  balloon: sheet('balloon', balloonDraw),
  ball: sheet('ball', ballDraw),
  emote_bubble: sheet('emote_bubble', bubbleDraw),
};
