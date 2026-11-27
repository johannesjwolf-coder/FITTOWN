/**
 * Aussenobjekte: Gebäude, Natur und Stadtmöblierung (prozedurale Pixel-Art).
 * Jede Funktion zeichnet auf eine Fläche der Grösse w×h aus src/data/objects.ts.
 */
import type { ObjectDrawer } from './index';
import { PAL, Px, hashString, mix, mulberry32, shade } from './pixel';
import { FONT_HEIGHT, drawText, textWidth } from './font';

// ───────────────────────────── Helfer ─────────────────────────────

interface Tones {
  light: string;
  base: string;
  dark: string;
  outline: string;
}

const tones = (base: string, outline?: string): Tones => ({
  light: shade(base, 0.18),
  base,
  dark: shade(base, -0.18),
  outline: outline ?? shade(base, -0.55),
});

const LEAF: Tones = { light: PAL.leafLight, base: PAL.leaf, dark: PAL.leafDark, outline: PAL.leafDeep };
const PINE: Tones = { light: '#6aa060', base: '#4f8650', dark: '#3d6c42', outline: '#2c4f33' };
const BLOSSOM: Tones = { light: PAL.blossomLight, base: PAL.blossom, dark: '#d88ea4', outline: '#a35f75' };
const HEDGE: Tones = { light: '#62a04b', base: '#4d8540', dark: '#3d6b33', outline: '#2a4a22' };
const STONE_GREY: Tones = { light: '#cdc7bd', base: '#b2aba0', dark: '#948d83', outline: '#5f5952' };

/**
 * Pixelpuffer für organische Formen (Baumkronen, Büsche): Kleckse werden schattiert eingetragen,
 * zum Schluss bekommt die Gesamtform einen Umriss.
 */
class Shape {
  private readonly data: (string | null)[];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Array(w * h).fill(null);
  }

  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.data[y * this.w + x];
  }

  set(x: number, y: number, c: string) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = c;
  }

  /** Schattierter Klecks: Licht oben links, Schatten unten, Rand unten dunkel. */
  blob(cx: number, cy: number, rx: number, ry: number, t: Tones, rand?: () => number, speck = 0.05) {
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) {
        const nx = x / (rx + 0.5);
        const ny = y / (ry + 0.5);
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        let c = t.base;
        const lit = -(nx * 0.55 + ny * 0.85);
        if (lit > 0.42 && d < 0.88) c = t.light;
        else if (ny > 0.5 || (d > 0.78 && ny > 0.05)) c = t.dark;
        if (rand && rand() < speck) c = c === t.dark ? t.base : c === t.light ? t.base : rand() < 0.5 ? t.light : t.dark;
        this.set(cx + x, cy + y, c);
      }
  }

  render(p: Px, outline: string) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (c) p.px(x, y, c);
        else if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) p.px(x, y, outline);
      }
  }
}

const rng = (id: string, frame = 0) => mulberry32(hashString(`${id}#${frame}`));

/** Gefüllte Fläche mit 1-px-Umriss. */
function box(p: Px, x: number, y: number, w: number, h: number, fill: string, outline: string) {
  p.rect(x, y, w, h, outline);
  p.rect(x + 1, y + 1, w - 2, h - 2, fill);
}

/** Trapez-Dach (Walmdach von vorn) mit Ziegelreihen, First und Traufe. */
function roof(p: Px, x: number, y: number, w: number, h: number, slant: number, t: Tones, rowH = 6) {
  for (let j = 0; j < h; j++) {
    const inset = Math.round(slant * (1 - j / (h - 1)));
    const lx = x + inset;
    const rw = w - inset * 2;
    const inRow = j % rowH;
    let c = t.base;
    if (inRow === 0) c = shade(t.base, -0.14);
    else if (inRow === 1) c = shade(t.base, 0.08);
    p.hline(lx, y + j, rw, c);
    // Ziegelstösse versetzt
    if (inRow > 1) {
      const off = Math.floor(j / rowH) % 2 === 0 ? 0 : 7;
      for (let sx = x + off; sx < x + w; sx += 14) if (sx > lx + 1 && sx < lx + rw - 2) p.px(sx, y + j, shade(t.base, -0.1));
    }
    // Grate: links Lichtkante, rechts Schattenkante
    p.hline(lx + 1, y + j, 2, mix(c, t.light, 0.7));
    p.hline(lx + rw - 3, y + j, 2, mix(c, t.dark, 0.7));
    p.px(lx, y + j, t.outline).px(lx + rw - 1, y + j, t.outline);
  }
  // First
  p.hline(x + slant, y, w - slant * 2, t.outline);
  p.hline(x + slant + 1, y + 1, w - slant * 2 - 2, shade(t.base, -0.25));
  // Traufe
  p.hline(x, y + h - 3, w, t.dark);
  p.hline(x, y + h - 2, w, shade(t.base, -0.3));
  p.hline(x, y + h - 1, w, t.outline);
}

/** Gerahmtes Fenster mit Glanz, Sprossen und Fensterbank. */
function windowPane(
  p: Px,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { frame?: string; mullion?: 'cross' | 'vertical' | 'none' | 'grid3'; sill?: boolean; interior?: (p: Px) => void } = {},
) {
  const frame = opts.frame ?? PAL.windowFrame;
  const outline = shade(frame, -0.6);
  p.rect(x, y, w, h, outline);
  p.rect(x + 1, y + 1, w - 2, h - 2, frame);
  const gx = x + 3;
  const gy = y + 3;
  const gw = w - 6;
  const gh = h - 6;
  p.rect(gx, gy, gw, gh, PAL.windowGlass);
  p.hline(gx, gy, gw, shade(PAL.windowGlass, -0.25));
  opts.interior?.(p.at(gx, gy));
  // diagonaler Glanz
  for (let i = 0; i < Math.min(gw, gh); i++) {
    const px = gx + 2 + i;
    const py = gy + gh - 3 - i;
    if (px < gx + gw - 1 && py > gy) {
      p.px(px, py, PAL.windowGlassLight);
      if (px + 1 < gx + gw - 1) p.px(px + 1, py, PAL.windowGlassLight);
    }
  }
  p.hline(gx, gy + gh - 1, gw, shade(PAL.windowGlass, -0.15));
  const m = opts.mullion ?? 'cross';
  if (m === 'cross' || m === 'vertical') p.rect(x + Math.floor(w / 2) - 1, y + 1, 2, h - 2, frame);
  if (m === 'cross') p.rect(x + 1, y + Math.floor(h / 2) - 1, w - 2, 2, frame);
  if (m === 'grid3') {
    p.rect(x + Math.floor(w / 3) - 1, y + 1, 2, h - 2, frame);
    p.rect(x + Math.floor((2 * w) / 3) - 1, y + 1, 2, h - 2, frame);
  }
  if (opts.sill !== false) {
    p.rect(x - 2, y + h, w + 4, 3, outline);
    p.rect(x - 1, y + h, w + 2, 2, shade(frame, -0.08));
  }
}

/** Holztür mit Rahmen, Füllungen und Knauf. Zeichnet exakt in (x, y, w, h). */
function door(p: Px, x: number, y: number, w: number, h: number, color: string = PAL.door, knobLeft = false) {
  const dark = shade(color, -0.35);
  p.rect(x, y, w, h, PAL.outline);
  p.rect(x + 2, y + 2, w - 4, h - 2, color);
  p.vline(x + 2, y + 2, h - 2, shade(color, 0.12));
  // Füllungen
  const pw = w - 10;
  p.outline(x + 5, y + 5, pw, Math.floor(h / 2) - 6, dark);
  p.outline(x + 5, y + Math.floor(h / 2) + 1, pw, Math.floor(h / 2) - 4, dark);
  p.hline(x + 6, y + 6, pw - 2, shade(color, 0.1));
  const kx = knobLeft ? x + 4 : x + w - 6;
  p.rect(kx, y + Math.floor(h / 2) + 2, 2, 2, PAL.yellow).px(kx, y + Math.floor(h / 2) + 2, '#fff0b0');
}

/** Cremefarbenes Schild mit Pixelschrift. */
function signBoard(p: Px, cx: number, y: number, text: string, scale = 1, pad = 4) {
  const tw = textWidth(text) * scale;
  const w = tw + pad * 2 + 2;
  const h = FONT_HEIGHT * scale + pad + 4;
  const x = Math.round(cx - w / 2);
  p.rect(x + 1, y + 2, w, h, 'rgba(40,30,50,0.25)');
  p.roundRect(x, y, w, h, PAL.outline, 1);
  p.rect(x + 1, y + 1, w - 2, h - 2, PAL.signBg);
  p.hline(x + 1, y + h - 2, w - 2, shade(PAL.signBg, -0.12));
  p.hline(x + 2, y + 1, w - 4, shade(PAL.signBg, 0.4));
  drawText(p, text, x + pad + 1, y + Math.floor((h - FONT_HEIGHT * scale) / 2), PAL.signText, scale);
  return { x, w, h };
}

/** Hauswand mit Sockel, Umriss und dezenter Verschalung. */
function wall(p: Px, x: number, y: number, w: number, h: number, base: string, siding = true) {
  const outline = shade(base, -0.55);
  p.rect(x, y, w, h, outline);
  p.rect(x + 1, y, w - 2, h - 1, base);
  if (siding) for (let yy = y + 6; yy < y + h - 6; yy += 7) p.hline(x + 1, yy, w - 2, shade(base, -0.05));
  p.vline(x + 1, y, h - 1, shade(base, 0.12));
  p.vline(x + w - 2, y, h - 1, shade(base, -0.1));
  // Sockel
  p.rect(x + 1, y + h - 5, w - 2, 4, PAL.stoneDark);
  p.hline(x + 1, y + h - 5, w - 2, PAL.stone);
  for (let sx = x + 6; sx < x + w - 2; sx += 12) p.vline(sx, y + h - 4, 3, PAL.stoneDeep);
}

/** Blumenkasten unter einem Fenster. */
function flowerBox(p: Px, x: number, y: number, w: number, rand: () => number) {
  for (let i = 1; i < w - 1; i += 3) {
    const c = [PAL.flowerPink, PAL.red, PAL.flowerWhite, PAL.flowerYellow][Math.floor(rand() * 4)];
    p.px(x + i, y - 2, PAL.leafDark).px(x + i + 1, y - 1, PAL.leaf);
    p.px(x + i, y - 3, c).px(x + i + 1, y - 3, c);
  }
  p.rect(x, y, w, 5, PAL.woodDark);
  p.rect(x + 1, y, w - 2, 4, PAL.wood);
  p.hline(x + 1, y, w - 2, PAL.woodLight);
}

/** Schornstein. */
function chimney(p: Px, x: number, y: number, w: number, h: number) {
  const c = '#a8574a';
  p.rect(x + w, y + 5, 3, h - 5, 'rgba(40,20,30,0.22)');
  p.rect(x, y, w, h, PAL.outline);
  p.rect(x + 1, y + 1, w - 2, h - 1, c);
  for (let yy = y + 4; yy < y + h; yy += 4) p.hline(x + 1, yy, w - 2, shade(c, -0.15));
  p.rect(x - 1, y, w + 2, 3, PAL.outline);
  p.hline(x, y + 1, w, '#7d4136');
}

// ───────────────────────────── Gebäude ─────────────────────────────

const houseHome: ObjectDrawer = (p) => {
  const rand = rng('house_home');
  p.groundShadow(112, 189, 108, 4, 0.2);
  wall(p, 8, 98, 208, 94, PAL.wallPeach);
  // Traufschatten
  p.rect(9, 104, 206, 3, PAL.wallPeachDark);
  roof(p, 0, 16, 224, 90, 34, tones(PAL.roofRed, PAL.roofRedDark));
  chimney(p, 156, 4, 16, 32);
  p.hline(0, 105, 224, shade(PAL.roofRedDark, -0.3));
  // Dachfenster
  windowPane(p, 98, 46, 28, 22, { mullion: 'cross', sill: false });
  // Fenster mit Blumenkästen
  windowPane(p, 30, 118, 44, 32, { mullion: 'cross' });
  windowPane(p, 150, 118, 44, 32, { mullion: 'cross' });
  flowerBox(p, 32, 154, 40, rand);
  flowerBox(p, 152, 154, 40, rand);
  // Türvordach
  p.rect(90, 152, 44, 6, PAL.roofRedDark);
  p.rect(91, 152, 42, 4, PAL.roofRed);
  p.hline(91, 152, 42, PAL.roofRedLight);
  p.rect(92, 158, 40, 2, 'rgba(60,30,30,0.25)');
  door(p, 96, 160, 32, 32, PAL.door);
  // Wandlampe
  p.rect(136, 164, 4, 6, PAL.outline).rect(137, 165, 2, 4, PAL.yellow);
  // Fussmatte-Kante & Klingel
  p.rect(86, 170, 4, 5, PAL.outline).px(87, 172, PAL.yellow);
  signBoard(p, 112, 92, 'ZUHAUSE');
};

function neighbourHouse(p: Px, id: string, roofBase: string, roofOutline: string, wallBase: string, doorColor: string, variant: number) {
  const rand = rng(id);
  p.groundShadow(80, 157, 78, 4, 0.2);
  wall(p, 6, 76, 148, 84, wallBase);
  p.rect(7, 82, 146, 3, shade(wallBase, -0.15));
  roof(p, 0, 12, 160, 72, 26, tones(roofBase, roofOutline));
  if (variant === 0) chimney(p, 108, 2, 12, 26);
  if (variant === 0) {
    windowPane(p, 66, 34, 28, 22, { mullion: 'cross', sill: false });
  } else {
    // rundes Giebelfenster
    p.circle(80, 44, 10, shade(PAL.windowFrame, -0.6));
    p.circle(80, 44, 9, PAL.windowFrame);
    p.circle(80, 44, 7, PAL.windowGlass);
    p.rect(79, 37, 2, 15, PAL.windowFrame).rect(73, 43, 15, 2, PAL.windowFrame);
    p.px(76, 41, PAL.windowGlassLight).px(77, 40, PAL.windowGlassLight);
  }
  const shutter = shade(doorColor, 0.1);
  for (const wx of [18, 112]) {
    windowPane(p, wx, 94, 30, 28, { mullion: 'cross' });
    if (variant === 0) {
      p.rect(wx - 6, 94, 5, 28, shade(shutter, -0.4)).rect(wx - 5, 95, 3, 26, shutter);
      p.rect(wx + 31, 94, 5, 28, shade(shutter, -0.4)).rect(wx + 32, 95, 3, 26, shutter);
      for (let yy = 98; yy < 120; yy += 3) {
        p.hline(wx - 5, yy, 3, shade(shutter, -0.2));
        p.hline(wx + 32, yy, 3, shade(shutter, -0.2));
      }
    } else flowerBox(p, wx + 1, 126, 28, rand);
  }
  // kleines Vordach
  p.rect(58, 120, 44, 5, shade(roofBase, -0.3));
  p.rect(59, 120, 42, 3, roofBase);
  door(p, 64, 128, 32, 32, doorColor, variant === 1);
  // Stufe
  p.rect(60, 158, 40, 2, PAL.stoneDark);
}

const houseBlue: ObjectDrawer = (p) => neighbourHouse(p, 'house_blue', PAL.roofBlue, PAL.roofBlueDark, PAL.wallWhite, '#4f6f93', 0);
const houseGreen: ObjectDrawer = (p) => neighbourHouse(p, 'house_green', PAL.roofGreen, PAL.roofGreenDark, PAL.wallCream, '#8a5a3a', 1);

function dumbbellIcon(p: Px, x: number, y: number, c: string) {
  p.rect(x, y + 1, 2, 5, c).rect(x + 2, y, 2, 7, c).rect(x + 4, y + 3, 6, 1, c).rect(x + 10, y, 2, 7, c).rect(x + 12, y + 1, 2, 5, c);
}

const gymBuilding: ObjectDrawer = (p) => {
  p.groundShadow(160, 221, 156, 4, 0.2);
  wall(p, 8, 104, 304, 120, PAL.wallGrey, false);
  // Paneele
  for (let x = 40; x < 300; x += 40) p.vline(x, 106, 112, PAL.wallGreyDark);
  p.rect(9, 110, 302, 3, shade(PAL.wallGrey, -0.18));
  // Akzentstreifen
  p.rect(9, 124, 302, 4, PAL.orange);
  p.hline(9, 124, 302, shade(PAL.orange, 0.25));
  p.hline(9, 127, 302, shade(PAL.orange, -0.3));
  roof(p, 0, 14, 320, 98, 48, tones(PAL.roofBlue, PAL.roofBlueDark), 7);
  // Oberlichter
  for (const sx of [86, 146, 206]) {
    p.rect(sx, 44, 28, 14, PAL.roofBlueDark);
    p.rect(sx + 1, 45, 26, 12, PAL.windowGlass);
    p.rect(sx + 1, 45, 26, 3, PAL.windowGlassLight);
    p.vline(sx + 13, 45, 12, PAL.metalLight);
  }
  // Grosse Fenster mit Geräten dahinter
  const interior = (q: Px) => {
    q.rect(0, 22, 80, 16, shade(PAL.windowGlass, -0.2));
    q.rect(8, 14, 2, 12, PAL.metalDark).rect(4, 12, 10, 3, PAL.rubber);
    q.rect(28, 18, 18, 4, PAL.rubber).rect(30, 22, 2, 8, PAL.metalDark).rect(42, 22, 2, 8, PAL.metalDark);
    q.rect(58, 16, 14, 10, PAL.rubberLight).rect(56, 26, 18, 3, PAL.rubber);
  };
  windowPane(p, 22, 136, 88, 46, { mullion: 'grid3', frame: PAL.metalLight, interior });
  windowPane(p, 210, 136, 88, 46, { mullion: 'grid3', frame: PAL.metalLight, interior });
  // Eingangsvordach
  p.rect(116, 180, 88, 8, PAL.roofBlueDark);
  p.rect(117, 180, 86, 6, PAL.roofBlue);
  p.hline(117, 180, 86, PAL.roofBlueLight);
  p.rect(118, 188, 84, 3, 'rgba(40,40,70,0.25)');
  // Glastüren
  p.rect(128, 192, 64, 32, PAL.metalDark);
  for (const dx of [130, 161]) {
    p.rect(dx, 194, 29, 30, PAL.metalLight);
    p.rect(dx + 2, 196, 25, 28, PAL.windowGlass);
    p.line(dx + 4, 220, dx + 18, 198, PAL.windowGlassLight);
    p.line(dx + 6, 221, dx + 20, 200, PAL.windowGlassLight);
  }
  p.rect(156, 202, 2, 12, PAL.metalDark).rect(162, 202, 2, 12, PAL.metalDark);
  // Schild
  const s = signBoard(p, 160, 96, 'GYM', 2, 18);
  dumbbellIcon(p, s.x + 3, 96 + Math.floor(s.h / 2) - 3, PAL.roofBlue);
  dumbbellIcon(p, s.x + s.w - 17, 96 + Math.floor(s.h / 2) - 3, PAL.roofBlue);
};

const marketBuilding: ObjectDrawer = (p) => {
  const rand = rng('market_building');
  p.groundShadow(144, 189, 140, 4, 0.2);
  wall(p, 8, 96, 272, 96, PAL.wallCream);
  roof(p, 0, 16, 288, 86, 36, tones(PAL.roofGreen, PAL.roofGreenDark));
  // Markise
  const ay = 108;
  for (let x = 12; x < 276; x++) {
    const stripe = Math.floor((x - 12) / 8) % 2 === 0;
    const c = stripe ? PAL.roofGreen : PAL.white;
    p.vline(x, ay, 12, c);
    p.px(x, ay, stripe ? PAL.roofGreenLight : PAL.cream);
    // gewellte Unterkante
    const k = (x - 12) % 8;
    const drop = k === 0 || k === 7 ? 0 : k === 1 || k === 6 ? 1 : 2;
    p.vline(x, ay + 12, drop + 1, c);
    p.px(x, ay + 13 + drop, shade(stripe ? PAL.roofGreen : PAL.cream, -0.45));
  }
  p.hline(12, ay - 1, 264, PAL.roofGreenDark);
  p.rect(13, ay + 16, 262, 2, 'rgba(70,60,30,0.2)');
  // Schaufenster mit Auslage
  const display = (q: Px) => {
    const r2 = mulberry32(7);
    q.rect(0, 24, 90, 2, PAL.woodDark).rect(0, 26, 90, 14, shade(PAL.windowGlass, -0.2));
    for (let i = 2; i < 88; i += 4) {
      const c = [PAL.red, PAL.orange, PAL.green, PAL.yellow][Math.floor(r2() * 4)];
      q.rect(i, 20 + Math.floor(r2() * 2), 3, 3, c).px(i, 20, shade(c, 0.4));
    }
    q.rect(4, 6, 20, 10, PAL.cream).rect(6, 8, 16, 2, PAL.red).rect(6, 12, 10, 1, PAL.signText);
  };
  windowPane(p, 20, 130, 96, 46, { mullion: 'none', frame: PAL.roofGreenLight, interior: display });
  windowPane(p, 172, 130, 96, 46, { mullion: 'none', frame: PAL.roofGreenLight, interior: display });
  // Glastür
  p.rect(128, 160, 32, 32, PAL.roofGreenDark);
  p.rect(130, 162, 28, 30, PAL.roofGreenLight);
  p.rect(132, 164, 24, 28, PAL.windowGlass);
  p.line(134, 188, 148, 168, PAL.windowGlassLight);
  p.rect(152, 174, 2, 8, PAL.metalDark);
  // Öffnungszeiten-Schildchen
  p.rect(120, 166, 6, 8, PAL.outline).rect(121, 167, 4, 6, PAL.white).hline(122, 169, 2, PAL.red);
  void rand;
  signBoard(p, 144, 88, 'MARKT', 2, 6);
};

const parkGate: ObjectDrawer = (p) => {
  const rand = rng('park_gate');
  p.groundShadow(16, 126, 16, 3, 0.25);
  p.groundShadow(144, 126, 16, 3, 0.25);
  const pillar = (x: number) => {
    box(p, x, 30, 28, 98, STONE_GREY.base, STONE_GREY.outline);
    for (let yy = 34; yy < 126; yy += 8) {
      p.hline(x + 1, yy, 26, STONE_GREY.dark);
      const off = ((yy - 34) / 8) % 2 === 0 ? 9 : 17;
      p.vline(x + off, yy + 1, 7, STONE_GREY.dark);
      p.hline(x + 1, yy + 1, 26, STONE_GREY.light);
    }
    p.vline(x + 1, 31, 96, STONE_GREY.light);
    p.vline(x + 26, 31, 96, STONE_GREY.dark);
    // Kappe
    box(p, x - 2, 24, 32, 8, '#c9c2b6', STONE_GREY.outline);
    p.hline(x - 1, 25, 30, '#ddd7cc');
    // Pflanzschale mit Busch
    const s = new Shape(32, 20);
    s.blob(16, 10, 11, 8, LEAF, rand);
    s.blob(9, 12, 6, 5, LEAF, rand);
    s.blob(23, 12, 6, 5, LEAF, rand);
    s.render(p.at(x - 2, 4), LEAF.outline);
    p.px(x + 8, 10, PAL.flowerPink).px(x + 18, 8, PAL.flowerWhite).px(x + 13, 13, PAL.flowerYellow);
  };
  pillar(2);
  pillar(130);
  // Bogenbalken
  const beam = (y: number, h: number) => {
    p.rect(26, y, 108, h, PAL.woodDeep);
    p.rect(26, y + 1, 108, h - 2, PAL.wood);
    p.hline(26, y + 1, 108, PAL.woodLight);
  };
  beam(36, 7);
  beam(48, 4);
  for (let x = 40; x < 130; x += 16) p.rect(x, 43, 3, 5, PAL.woodDark);
  // Efeu
  for (let x = 30; x < 132; x += 3) {
    const len = 1 + Math.floor(rand() * 5);
    for (let k = 0; k < len; k++) p.px(x + (k % 2), 43 + k, k % 2 ? PAL.leafDark : PAL.leaf);
    if (rand() < 0.3) p.px(x, 42 + len, PAL.flowerPink);
  }
  // Schild
  // Ketten
  p.vline(58, 14, 6, PAL.metalDark).vline(101, 14, 6, PAL.metalDark);
  signBoard(p, 80, 18, 'PARK', 2, 6);
};

// ───────────────────────────── Bäume & Pflanzen ─────────────────────────────

function trunk(p: Px, cx: number, top: number, bottom: number, w = 10) {
  const x = cx - Math.floor(w / 2);
  p.rect(x, top, w, bottom - top, PAL.outline);
  p.rect(x + 1, top, w - 2, bottom - top - 1, PAL.trunk);
  p.vline(x + 2, top, bottom - top - 2, shade(PAL.trunk, 0.2));
  p.vline(x + w - 3, top, bottom - top - 2, shade(PAL.trunk, -0.25));
  // Wurzeln
  p.rect(x - 2, bottom - 3, 3, 3, PAL.outline).rect(x - 1, bottom - 3, 2, 2, PAL.trunk);
  p.rect(x + w - 1, bottom - 3, 3, 3, PAL.outline).rect(x + w - 1, bottom - 3, 2, 2, PAL.trunk);
}

function roundCanopy(p: Px, id: string, t: Tones, dots?: string[]) {
  const rand = rng(id);
  p.groundShadow(32, 73, 24, 5, 0.22);
  trunk(p, 32, 52, 76, 10);
  const s = new Shape(64, 66);
  s.blob(17, 38, 14, 12, t, rand);
  s.blob(47, 38, 14, 12, t, rand);
  s.blob(32, 21, 18, 14, t, rand);
  s.blob(20, 26, 11, 10, t, rand);
  s.blob(44, 26, 11, 10, t, rand);
  s.blob(32, 42, 20, 15, t, rand);
  s.render(p, t.outline);
  if (dots) for (let i = 0; i < 12; i++) {
    const x = 10 + Math.floor(rand() * 44);
    const y = 10 + Math.floor(rand() * 44);
    if (s.get(x, y) && s.get(x + 1, y)) p.px(x, y, dots[i % dots.length]).px(x + 1, y, dots[i % dots.length]);
  }
}

const treeRound: ObjectDrawer = (p) => roundCanopy(p, 'tree_round', LEAF, [shade(PAL.leafLight, 0.15)]);
const treeBlossom: ObjectDrawer = (p) => roundCanopy(p, 'tree_blossom', BLOSSOM, [PAL.white, PAL.blossomLight]);

const treePine: ObjectDrawer = (p) => {
  const rand = rng('tree_pine');
  p.groundShadow(32, 90, 20, 5, 0.22);
  trunk(p, 32, 74, 92, 8);
  const s = new Shape(64, 82);
  const tiers = [
    { top: 2, bottom: 30, half: 14 },
    { top: 16, bottom: 48, half: 21 },
    { top: 32, bottom: 66, half: 27 },
    { top: 48, bottom: 80, half: 30 },
  ];
  for (const t of tiers) {
    for (let y = t.top; y <= t.bottom; y++) {
      const f = (y - t.top) / (t.bottom - t.top);
      const half = Math.round(t.half * Math.pow(f, 0.85));
      // gezackter Rand
      const jag = y > t.bottom - 3 ? ((y + Math.floor(rand() * 2)) % 3) : 0;
      for (let x = -half + jag; x <= half - jag; x++) {
        let c = PINE.base;
        if (x < -half * 0.35) c = PINE.light;
        if (x > half * 0.4) c = PINE.dark;
        if (y > t.bottom - 4) c = x < -half * 0.35 ? PINE.base : PINE.dark;
        if (rand() < 0.04) c = PINE.dark;
        s.set(32 + x, y, c);
      }
    }
  }
  s.render(p, PINE.outline);
};

function bushShape(p: Px, id: string, flowers: boolean) {
  const rand = rng(id);
  p.groundShadow(16, 28, 14, 3, 0.22);
  const s = new Shape(32, 32);
  s.blob(10, 18, 8, 7, LEAF, rand);
  s.blob(22, 18, 8, 7, LEAF, rand);
  s.blob(16, 13, 10, 8, LEAF, rand);
  s.blob(16, 20, 12, 8, LEAF, rand);
  s.render(p, LEAF.outline);
  if (flowers) {
    const cols = [PAL.flowerPink, PAL.flowerWhite, PAL.flowerPink, PAL.flowerYellow];
    for (let i = 0; i < 8; i++) {
      const x = 6 + Math.floor(rand() * 20);
      const y = 7 + Math.floor(rand() * 18);
      if (s.get(x, y) && s.get(x + 1, y + 1)) {
        const c = cols[i % cols.length];
        p.px(x, y, c).px(x + 1, y, c).px(x, y + 1, c).px(x + 1, y + 1, shade(c, -0.2));
      }
    }
  }
}

const bush: ObjectDrawer = (p) => bushShape(p, 'bush', false);
const bushFlower: ObjectDrawer = (p) => bushShape(p, 'bush_flower', true);

const hedge: ObjectDrawer = (p) => {
  const rand = rng('hedge');
  p.rect(0, 28, 32, 3, 'rgba(40,30,50,0.22)');
  const s = new Shape(32, 32);
  for (let y = 9; y < 30; y++)
    for (let x = 0; x < 32; x++) {
      let c = y < 14 ? HEDGE.light : y > 23 ? HEDGE.dark : HEDGE.base;
      if (rand() < 0.08) c = y < 14 ? HEDGE.base : y > 23 ? HEDGE.outline : rand() < 0.5 ? HEDGE.dark : HEDGE.light;
      s.set(x, y, c);
    }
  // weiche Blattbuckel oben (Periode 8 → nahtlos kachelbar)
  for (const bx of [4, 12, 20, 28])
    for (let y = -3; y <= 3; y++)
      for (let x = -5; x <= 5; x++) {
        if ((x * x) / 30 + (y * y) / 10 > 1) continue;
        const c = y < -1 && x < 1 ? shade(HEDGE.light, 0.18) : HEDGE.light;
        s.set(bx + x, 9 + y, c);
      }
  s.render(p, HEDGE.outline);
  p.hline(0, 30, 32, HEDGE.outline);
};

const flowerBed: ObjectDrawer = (p) => {
  const rand = rng('flower_bed');
  p.rect(1, 28, 62, 3, 'rgba(40,30,50,0.2)');
  box(p, 1, 10, 62, 20, PAL.woodLight, PAL.woodDeep);
  p.rect(3, 12, 58, 12, PAL.dirtDark);
  p.speckle(3, 12, 58, 12, [shade(PAL.dirtDark, -0.2)], 0.15, rand);
  p.rect(2, 25, 60, 4, PAL.wood);
  p.hline(2, 25, 60, PAL.woodLight);
  for (let x = 6; x < 60; x += 6) p.vline(x, 26, 3, PAL.woodDark);
  const cols = [PAL.red, PAL.flowerYellow, PAL.flowerPink, PAL.flowerWhite, PAL.purple, PAL.orange];
  for (let i = 0; i < 11; i++) {
    const x = 6 + i * 5 + Math.floor(rand() * 2);
    const y = 6 + Math.floor(rand() * 8);
    p.vline(x, y + 2, 22 - y - 2 < 1 ? 1 : 22 - y - 2, PAL.leafDark);
    p.px(x - 1, y + 6, PAL.leaf).px(x + 1, y + 8, PAL.leaf);
    const c = cols[i % cols.length];
    p.rect(x - 1, y - 1, 3, 3, c).px(x, y, PAL.flowerYellow === c ? PAL.orange : PAL.flowerYellow);
    p.px(x + 1, y + 1, shade(c, -0.3));
  }
};

const rock: ObjectDrawer = (p) => {
  p.groundShadow(16, 27, 13, 3, 0.25);
  const s = new Shape(32, 32);
  s.blob(15, 20, 11, 8, STONE_GREY);
  s.blob(21, 22, 7, 5, STONE_GREY);
  s.render(p, STONE_GREY.outline);
  p.hline(10, 15, 6, '#ddd8cf').px(9, 16, '#ddd8cf');
  p.px(18, 22, STONE_GREY.dark).px(19, 23, STONE_GREY.dark).px(20, 23, STONE_GREY.dark);
  // Moos
  p.px(12, 13, PAL.leaf).px(13, 13, PAL.leafLight).px(14, 13, PAL.leaf).px(13, 12, PAL.leaf);
};

const reeds: ObjectDrawer = (p) => {
  const rand = rng('reeds');
  p.ellipse(16, 29, 13, 2, 'rgba(40,60,80,0.22)');
  const stalks = [4, 8, 11, 15, 18, 22, 25, 28];
  for (const sx of stalks) {
    const top = 4 + Math.floor(rand() * 12);
    const lean = Math.round((rand() - 0.5) * 4);
    p.line(sx, 30, sx + lean, top, rand() < 0.5 ? PAL.leafDark : PAL.leafDeep);
    p.line(sx + 1, 30, sx + 1, top + 10, PAL.leaf);
    if (rand() < 0.55) {
      const cx = sx + lean;
      p.vline(cx, top - 3, 3, PAL.leafDark);
      p.rect(cx - 1, top, 3, 6, PAL.woodDeep).vline(cx, top + 1, 4, PAL.woodDark).px(cx - 1, top, PAL.woodDark);
    }
  }
};

// ───────────────────────────── Stadtmöbel ─────────────────────────────

const fenceH: ObjectDrawer = (p) => {
  p.rect(0, 27, 32, 2, 'rgba(40,30,50,0.18)');
  const rail = (y: number) => {
    p.rect(0, y, 32, 4, PAL.woodDeep);
    p.rect(0, y + 1, 32, 2, PAL.woodLight);
    p.hline(0, y + 1, 32, shade(PAL.woodLight, 0.15));
  };
  rail(14);
  rail(21);
  for (const x of [3, 19]) {
    p.rect(x, 8, 7, 20, PAL.woodDeep);
    p.rect(x + 1, 9, 5, 18, PAL.wood);
    p.vline(x + 1, 9, 18, PAL.woodLight);
    p.rect(x + 1, 8, 5, 1, PAL.woodLight);
    p.px(x + 3, 7, PAL.woodDeep);
  }
};

const fenceV: ObjectDrawer = (p) => {
  p.rect(13, 0, 8, 32, 'rgba(40,30,50,0.15)');
  p.rect(13, 0, 6, 32, PAL.woodDeep);
  p.rect(14, 0, 4, 32, PAL.wood);
  p.vline(14, 0, 32, PAL.woodLight);
  for (const y of [4, 20]) {
    p.rect(11, y, 10, 9, PAL.woodDeep);
    p.rect(12, y + 1, 8, 7, PAL.woodLight);
    p.rect(13, y + 2, 6, 3, shade(PAL.woodLight, 0.15));
    p.hline(12, y + 7, 8, PAL.wood);
  }
};

const lampPost: ObjectDrawer = (p) => {
  const metal = '#4a4552';
  const metalLight = '#6b6575';
  p.groundShadow(16, 61, 9, 2, 0.3);
  // Sockel
  p.rect(11, 52, 10, 10, PAL.outline);
  p.rect(12, 53, 8, 8, metal);
  p.vline(12, 53, 8, metalLight);
  // Mast
  p.rect(14, 18, 4, 36, PAL.outline);
  p.rect(15, 18, 2, 35, metal);
  p.vline(15, 18, 35, metalLight);
  p.rect(13, 30, 6, 2, PAL.outline);
  // Laternenkopf
  p.rect(8, 4, 16, 3, PAL.outline);
  p.rect(10, 2, 12, 3, PAL.outline);
  p.rect(14, 0, 4, 2, PAL.outline);
  p.rect(9, 7, 14, 10, PAL.outline);
  p.rect(10, 7, 12, 9, '#ffe7a3');
  p.rect(11, 8, 4, 6, '#fff6d6');
  p.vline(15, 7, 9, PAL.outline).vline(16, 7, 9, metal);
  p.rect(10, 15, 12, 1, '#f2c26a');
  p.rect(9, 16, 14, 2, PAL.outline);
  p.rect(12, 18, 8, 1, metal);
};

const parkBench: ObjectDrawer = (p) => {
  p.rect(4, 27, 56, 3, 'rgba(40,30,50,0.22)');
  const metal = '#4a4552';
  // Beine & Armlehnen
  for (const x of [5, 55]) {
    p.rect(x, 6, 4, 24, PAL.outline);
    p.rect(x + 1, 7, 2, 22, metal);
  }
  p.rect(3, 15, 8, 3, PAL.outline).rect(53, 15, 8, 3, PAL.outline);
  // Rückenlehne
  for (const y of [4, 10]) {
    p.rect(2, y, 60, 5, PAL.woodDeep);
    p.rect(3, y + 1, 58, 3, PAL.wood);
    p.hline(3, y + 1, 58, PAL.woodLight);
  }
  // Sitzfläche (leicht von oben)
  p.rect(2, 17, 60, 8, PAL.woodDeep);
  p.rect(3, 18, 58, 3, PAL.woodLight);
  p.rect(3, 21, 58, 3, PAL.wood);
  p.hline(3, 18, 58, shade(PAL.woodLight, 0.15));
  p.hline(3, 21, 58, PAL.woodDark);
};

const mailbox: ObjectDrawer = (p) => {
  p.groundShadow(16, 29, 8, 2, 0.25);
  p.rect(14, 15, 5, 15, PAL.woodDeep).rect(15, 15, 3, 14, PAL.wood);
  p.roundRect(7, 5, 18, 12, PAL.outline, 2);
  p.roundRect(8, 6, 16, 10, PAL.red, 2);
  p.hline(9, 6, 14, shade(PAL.red, 0.25)).hline(9, 7, 14, shade(PAL.red, 0.12));
  p.hline(9, 14, 14, shade(PAL.red, -0.25));
  p.rect(10, 10, 6, 1, shade(PAL.red, -0.45));
  // Fähnchen
  p.rect(24, 3, 2, 9, PAL.outline).rect(24, 3, 5, 4, PAL.outline).rect(25, 4, 3, 2, PAL.yellow);
};

const fountain: ObjectDrawer = (p, frame) => {
  const f = frame % 3;
  p.groundShadow(48, 89, 46, 5, 0.22);
  // Beckenkörper (Vorderwand)
  p.ellipse(48, 66, 45, 23, STONE_GREY.outline);
  p.ellipse(48, 66, 44, 22, STONE_GREY.dark);
  for (let x = 10; x < 88; x += 10) p.vline(x, 70, 14, shade(STONE_GREY.dark, -0.15));
  // Rand oben
  p.ellipse(48, 58, 45, 22, STONE_GREY.outline);
  p.ellipse(48, 58, 44, 21, STONE_GREY.light);
  p.ellipse(48, 57, 44, 20, '#d8d2c8');
  // Wasser
  p.ellipse(48, 58, 38, 16, PAL.waterDark);
  p.ellipse(48, 59, 37, 14, PAL.water);
  // Wellenringe (animiert)
  const rings = [8 + f * 6, 26 + f * 4];
  for (const r of rings) {
    const ry = Math.round(r * 0.42);
    for (let a = 0; a < 360; a += 6) {
      const rad = (a * Math.PI) / 180;
      const x = Math.round(48 + Math.cos(rad) * r);
      const y = Math.round(60 + Math.sin(rad) * ry);
      if (Math.abs(x - 48) < 36 && Math.abs(y - 59) < 13) p.px(x, y, PAL.waterLight);
    }
  }
  // Säule
  p.rect(43, 32, 10, 28, STONE_GREY.outline);
  p.rect(44, 32, 8, 27, STONE_GREY.base);
  p.vline(45, 32, 27, STONE_GREY.light);
  p.vline(51, 32, 27, STONE_GREY.dark);
  // obere Schale
  p.ellipse(48, 32, 14, 5, STONE_GREY.outline);
  p.ellipse(48, 32, 13, 4, STONE_GREY.light);
  p.ellipse(48, 31, 10, 2, PAL.water);
  // Fontäne
  const jetTop = 8 - f;
  p.rect(47, jetTop, 2, 24 - jetTop, PAL.waterLight);
  p.px(47, jetTop - 1, PAL.waterFoam).px(48, jetTop - 1, PAL.waterFoam);
  for (let i = 0; i < 6; i++) {
    const t = (i / 6 + f / 3) % 1;
    const dx = Math.round(4 + t * 14);
    const dy = Math.round(jetTop + 2 + t * t * 28);
    p.rect(48 - dx - 1, dy, 2, 2, PAL.waterLight).rect(48 + dx, dy, 2, 2, PAL.waterLight);
    if (i % 2 === 0) p.px(48 - dx - 1, dy, PAL.waterFoam).px(48 + dx + 1, dy, PAL.waterFoam);
  }
  // Spritzer am Schalenrand
  p.px(35 + f, 34, PAL.waterFoam).px(60 - f, 34, PAL.waterFoam);
};

const signPost: ObjectDrawer = (p) => {
  p.groundShadow(16, 46, 7, 2, 0.25);
  p.rect(14, 10, 5, 37, PAL.woodDeep).rect(15, 10, 3, 36, PAL.wood).vline(15, 10, 36, PAL.woodLight);
  const arrow = (y: number, right: boolean) => {
    const x = right ? 6 : 2;
    p.rect(x, y, 22, 9, PAL.outline);
    p.rect(x + 1, y + 1, 20, 7, PAL.signBg);
    if (right) {
      p.px(x + 22, y + 1, PAL.outline).rect(x + 22, y + 2, 2, 5, PAL.outline).px(x + 24, y + 4, PAL.outline);
      p.rect(x + 21, y + 2, 1, 5, PAL.signBg).rect(x + 22, y + 3, 1, 3, PAL.signBg);
    } else {
      p.px(x - 1, y + 1, PAL.outline).rect(x - 2, y + 2, 2, 5, PAL.outline).px(x - 3, y + 4, PAL.outline);
      p.rect(x, y + 2, 1, 5, PAL.signBg).rect(x - 1, y + 3, 1, 3, PAL.signBg);
    }
    p.hline(x + 4, y + 3, 12, PAL.signText).hline(x + 4, y + 5, 8, PAL.signText);
  };
  arrow(4, true);
  arrow(15, false);
};

const trashBin: ObjectDrawer = (p) => {
  const c = PAL.roofGreen;
  p.groundShadow(16, 29, 9, 2, 0.25);
  p.rect(8, 10, 16, 20, PAL.outline);
  p.rect(9, 11, 14, 18, c);
  for (const x of [11, 15, 19]) p.vline(x, 12, 16, shade(c, -0.2));
  p.vline(9, 11, 18, shade(c, 0.2));
  p.ellipse(16, 10, 9, 3, PAL.outline);
  p.ellipse(16, 9, 8, 2, shade(c, 0.15));
  p.rect(14, 5, 4, 3, PAL.outline).hline(15, 6, 2, shade(c, 0.2));
};

const bikeRack: ObjectDrawer = (p) => {
  const metal = PAL.metalDark;
  p.rect(2, 26, 60, 3, 'rgba(40,30,50,0.2)');
  // Bügel
  for (const x of [6, 26, 46]) {
    p.rect(x, 12, 2, 16, PAL.outline).rect(x + 10, 12, 2, 16, PAL.outline).rect(x, 11, 12, 2, PAL.outline);
    p.vline(x + 1, 13, 14, PAL.metalLight).vline(x + 11, 13, 14, metal).hline(x + 1, 12, 10, PAL.metalLight);
  }
  p.rect(2, 26, 60, 2, metal);
  // Velo
  const wheel = (cx: number) => {
    for (let y = -7; y <= 7; y++)
      for (let x = -7; x <= 7; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (d >= 4.6 && d <= 6.4) p.px(cx + x, 22 + y, PAL.outline);
        else if (d > 4 && d < 4.6) p.px(cx + x, 22 + y, '#5a5560');
      }
    p.px(cx, 22, PAL.metalLight);
  };
  wheel(30);
  wheel(46);
  p.line(30, 22, 37, 14, PAL.red).line(37, 14, 46, 22, PAL.red).line(34, 14, 42, 14, PAL.red).line(37, 14, 38, 22, PAL.red);
  p.rect(33, 11, 5, 2, PAL.outline).rect(43, 11, 2, 4, PAL.outline);
};

const crateProduce: ObjectDrawer = (p) => {
  p.rect(2, 28, 28, 3, 'rgba(40,30,50,0.2)');
  // Früchte oben
  const fruits: [number, number, string][] = [
    [6, 9, PAL.red],
    [11, 8, PAL.red],
    [16, 9, PAL.orange],
    [21, 8, PAL.red],
    [26, 9, PAL.orange],
    [9, 12, PAL.orange],
    [14, 12, PAL.red],
    [19, 12, PAL.green],
    [24, 12, PAL.red],
  ];
  for (const [x, y, c] of fruits) {
    p.circle(x, y, 2, shade(c, -0.35));
    p.rect(x - 1, y - 1, 3, 3, c);
    p.px(x - 1, y - 1, shade(c, 0.45));
  }
  p.px(11, 5, PAL.leafDark).px(21, 5, PAL.leafDark);
  // Kiste
  p.rect(2, 13, 28, 17, PAL.woodDeep);
  for (const y of [14, 19, 24]) {
    p.rect(3, y, 26, 4, PAL.woodLight);
    p.hline(3, y, 26, shade(PAL.woodLight, 0.15));
    p.hline(3, y + 3, 26, PAL.wood);
  }
  p.rect(3, 14, 3, 15, PAL.wood).rect(26, 14, 3, 15, PAL.wood);
};

const barrier: ObjectDrawer = (p) => {
  p.rect(2, 28, 60, 3, 'rgba(40,30,50,0.2)');
  // Beine
  for (const x of [6, 54]) {
    p.rect(x, 14, 4, 16, PAL.outline).rect(x + 1, 15, 2, 14, PAL.white);
    p.rect(x - 3, 27, 10, 3, PAL.outline).rect(x - 2, 28, 8, 1, '#5a5560');
  }
  // gestreiftes Brett
  p.rect(1, 8, 62, 11, PAL.outline);
  for (let x = 2; x < 62; x++)
    for (let y = 9; y < 18; y++) {
      const stripe = Math.floor((x + y) / 6) % 2 === 0;
      p.px(x, y, stripe ? PAL.red : PAL.white);
    }
  p.hline(2, 9, 60, 'rgba(255,255,255,0.35)');
  // Warnlampe
  p.rect(29, 2, 6, 7, PAL.outline).rect(30, 3, 4, 5, PAL.orange).px(30, 3, '#ffe0a0');
};

const picnicTable: ObjectDrawer = (p) => {
  p.groundShadow(32, 44, 30, 4, 0.22);
  // Beine
  for (const x of [8, 52]) p.rect(x, 24, 4, 14, PAL.woodDeep);
  // Tischplatte
  p.rect(2, 8, 60, 20, PAL.woodDeep);
  for (const y of [9, 15, 21]) {
    p.rect(3, y, 58, 5, PAL.woodLight);
    p.hline(3, y, 58, shade(PAL.woodLight, 0.15));
    p.hline(3, y + 4, 58, PAL.wood);
  }
  p.rect(2, 26, 60, 3, PAL.wood);
  p.hline(2, 28, 60, PAL.woodDeep);
  // Sitzbank vorn
  p.rect(0, 34, 64, 7, PAL.woodDeep);
  p.rect(1, 35, 62, 3, PAL.woodLight);
  p.rect(1, 38, 62, 2, PAL.wood);
  for (const x of [6, 54]) p.rect(x, 41, 4, 5, PAL.woodDeep);
  // Picknickdecke-Detail
  p.rect(36, 12, 14, 10, PAL.red);
  for (let x = 36; x < 50; x += 2) p.vline(x, 12, 10, shade(PAL.red, 0.35));
  p.rect(14, 13, 5, 4, PAL.yellow).px(14, 13, shade(PAL.yellow, 0.4));
};

const jogSign: ObjectDrawer = (p) => {
  p.groundShadow(16, 46, 7, 2, 0.25);
  p.rect(14, 22, 5, 25, PAL.outline).rect(15, 22, 3, 24, PAL.metalDark).vline(15, 22, 24, PAL.metalLight);
  const board = PAL.roofGreen;
  p.roundRect(2, 1, 28, 24, PAL.outline, 2);
  p.roundRect(3, 2, 26, 22, board, 2);
  p.hline(4, 2, 24, shade(board, 0.25));
  p.hline(4, 22, 24, shade(board, -0.25));
  // Stoppuhr
  p.circle(16, 14, 7, PAL.white);
  p.circle(16, 14, 5, '#e9f2e6');
  p.rect(15, 4, 3, 3, PAL.white).rect(14, 4, 5, 1, PAL.white);
  p.px(22, 8, PAL.white).px(23, 7, PAL.white);
  p.vline(16, 10, 4, PAL.outline).line(16, 14, 19, 16, PAL.red);
  p.px(16, 14, PAL.outline);
};

const stretchSpot: ObjectDrawer = (p) => {
  const mat = '#7cc4a0';
  const dark = shade(mat, -0.35);
  p.rect(5, 9, 54, 20, 'rgba(40,60,40,0.18)');
  p.roundRect(4, 6, 52, 20, dark, 2);
  p.roundRect(5, 7, 50, 18, mat, 1);
  p.hline(6, 7, 48, shade(mat, 0.25));
  p.rect(6, 15, 48, 2, shade(mat, 0.12));
  for (let x = 9; x < 52; x += 6) p.px(x, 11, shade(mat, -0.1)).px(x + 3, 20, shade(mat, -0.1));
  // gerolltes Ende
  p.roundRect(54, 5, 8, 22, dark, 2);
  p.rect(55, 6, 6, 20, shade(mat, 0.1));
  p.vline(56, 7, 18, shade(mat, 0.35));
  p.vline(60, 7, 18, shade(mat, -0.2));
};

const duck: ObjectDrawer = (p, frame) => {
  const bob = frame % 2;
  // Wasserringe
  p.ellipse(16, 24, 11, 3, 'rgba(217,240,247,0.55)');
  p.ellipse(16, 24, 9, 2, PAL.water);
  const y = 12 + bob;
  // Körper
  p.ellipse(16, y + 8, 9, 5, PAL.outline);
  p.ellipse(16, y + 8, 8, 4, PAL.white);
  p.hline(10, y + 11, 13, '#dcd6c8');
  p.rect(20, y + 5, 4, 2, PAL.white).px(24, y + 4, PAL.outline).px(23, y + 5, PAL.white);
  // Flügel
  p.ellipse(15, y + 8, 4, 2, '#e3ddd0').hline(13, y + 9, 5, '#cfc8b8');
  // Kopf
  p.circle(9, y + 2, 4, PAL.outline);
  p.circle(9, y + 2, 3, PAL.white);
  p.rect(9, y + 5, 3, 3, PAL.white);
  p.px(8, y + 1, PAL.outline);
  // Schnabel
  p.rect(3, y + 2, 3, 2, PAL.orange).px(3, y + 3, shade(PAL.orange, -0.3));
  if (bob) p.px(27, 24, PAL.waterFoam).px(5, 25, PAL.waterFoam);
  else p.px(26, 23, PAL.waterFoam);
};


// ───────────────────────────── 2.0: Eiswagen, Fahrrad, Bushaltestelle ─────────────────────────────

const iceCreamCart: ObjectDrawer = (p) => {
  p.groundShadow(32, 45, 28, 3, 0.25);
  const body = '#f6d8e2';
  const bodyD = '#e3b4c4';
  const mint = '#9ad9c0';
  // Sonnenschirm-Stange
  p.rect(31, 6, 2, 18, PAL.outline).vline(31, 7, 16, '#c4cbd3');
  // Schirm (gestreift) mit durchgehendem Umriss
  let prevHalf = 3;
  for (let y = 0; y < 9; y++) {
    const half = Math.round(4 + y * 2.6);
    for (let x = -half; x <= half; x++) {
      const band = Math.floor((x + 40) / 6) % 2;
      let c = band ? '#f4ead2' : '#e98fb0';
      if (y === 8) c = band ? '#d9cdb0' : '#c86a8e';
      p.px(32 + x, 1 + y, c);
    }
    p.hline(32 - half - 1, 1 + y, Math.max(1, half - prevHalf), PAL.outline);
    p.hline(32 + prevHalf + 1, 1 + y, Math.max(1, half - prevHalf), PAL.outline);
    prevHalf = half;
  }
  p.hline(32 - prevHalf - 1, 10, prevHalf * 2 + 3, PAL.outline);
  p.hline(28, 0, 9, PAL.outline);
  p.px(32, 0, '#f2c94c');
  // Wagenkasten
  box(p, 6, 22, 52, 18, body, '#a86a80');
  p.hline(7, 23, 50, '#fbe9ef');
  p.rect(7, 34, 50, 5, bodyD);
  p.hline(7, 31, 50, mint);
  p.hline(7, 32, 50, shade(mint, -0.15));
  // Theke mit Eisbehältern
  p.rect(8, 19, 48, 4, '#c4cbd3');
  p.hline(8, 19, 48, '#e6e9ed');
  for (const [x, c] of [
    [11, '#f2a7b8'],
    [19, '#f7d774'],
    [27, '#9ad98f'],
    [35, '#8b5a3c'],
    [43, '#fbf7ee'],
  ] as [number, string][]) {
    p.ellipse(x + 3, 19, 3, 2, c);
    p.px(x + 2, 18, shade(c, 0.3));
  }
  // Waffel-Schild
  p.roundRect(16, 24, 32, 9, '#fbf7ee', 1);
  p.sprite(19, 25, ['.##.', '#yy#', '.##.', '.yy.', '..y.', '..y.'], { '#': '#f2a7b8', y: '#d9a05a' });
  drawText(p, 'EIS', 25, 25, '#a8507a');
  // Räder
  for (const cx of [15, 49]) {
    p.circle(cx, 41, 4, PAL.outline);
    p.circle(cx, 41, 2, '#9aa3ad');
    p.px(cx, 41, '#e6e9ed');
  }
  // Griff
  p.rect(57, 26, 5, 2, PAL.outline).rect(61, 24, 2, 4, PAL.outline);
};

const bikeParked: ObjectDrawer = (p) => {
  p.groundShadow(16, 29, 13, 2, 0.22);
  const frame = '#5c9bd6';
  const ring = (cx: number) => {
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) {
        const d = Math.hypot(x, y);
        if (d >= 4.6 && d <= 6.3) p.px(cx + x, 22 + y, PAL.outline);
        else if (d > 4 && d < 4.6) p.px(cx + x, 22 + y, '#5a5560');
      }
    p.px(cx, 22, PAL.metalLight);
    p.line(cx - 3, 21, cx + 3, 23, '#9aa3ad');
  };
  ring(8);
  ring(24);
  p.line(8, 22, 14, 14, frame).line(14, 14, 24, 22, frame).line(14, 14, 22, 14, frame).line(22, 14, 24, 22, frame).line(14, 14, 16, 22, frame);
  p.line(9, 22, 15, 14, shade(frame, 0.25));
  p.rect(12, 11, 5, 2, PAL.outline).rect(21, 10, 2, 5, PAL.outline).rect(20, 10, 4, 1, PAL.outline);
  p.rect(5, 15, 6, 2, '#a86f43');
  p.hline(5, 15, 6, '#c08557');
  p.px(16, 22, PAL.metalLight);
  // Klingel und Ständer
  p.px(22, 9, PAL.yellow);
  p.line(16, 22, 18, 27, PAL.outline);
};

const busStop: ObjectDrawer = (p) => {
  p.groundShadow(32, 60, 30, 3, 0.22);
  const metal = '#4a4552';
  // Rückwand aus Glas
  p.rect(4, 14, 56, 34, PAL.outline);
  p.rect(5, 15, 54, 32, 'rgba(169,212,234,0.75)');
  p.line(8, 18, 16, 26, 'rgba(255,255,255,0.7)').line(10, 18, 18, 26, 'rgba(255,255,255,0.45)');
  p.line(40, 18, 48, 26, 'rgba(255,255,255,0.6)');
  // Fahrplan-Aushang
  p.rect(44, 28, 12, 14, '#fbf7ee');
  p.outline(44, 28, 12, 14, metal);
  for (let k = 0; k < 4; k++) p.hline(46, 31 + k * 3, 8, '#9aa3ad');
  // Pfosten
  p.rect(3, 12, 3, 48, metal).rect(58, 12, 3, 48, metal);
  p.vline(3, 12, 48, '#6c6876');
  // Dach
  p.rect(0, 8, 64, 6, PAL.outline);
  p.rect(1, 9, 62, 4, '#5c9bd6');
  p.hline(1, 9, 62, '#86b8e6');
  // Haltestellenschild
  p.rect(25, 0, 11, 9, PAL.outline);
  p.rect(26, 1, 9, 7, '#3f7a52');
  drawText(p, 'H', 28, 1, '#f2c94c');
  // Sitzbank
  p.rect(10, 44, 30, 5, PAL.woodDeep);
  p.rect(11, 45, 28, 2, PAL.woodLight);
  p.hline(11, 47, 28, PAL.wood);
  p.rect(12, 49, 2, 8, metal).rect(36, 49, 2, 8, metal);
  // Bordstein
  p.rect(0, 58, 64, 3, '#b2aba0');
  p.hline(0, 58, 64, '#cdc7bd');
};

export const EXTERIOR_DRAWERS: Record<string, ObjectDrawer> = {
  house_home: houseHome,
  house_blue: houseBlue,
  house_green: houseGreen,
  gym_building: gymBuilding,
  market_building: marketBuilding,
  park_gate: parkGate,
  tree_round: treeRound,
  tree_pine: treePine,
  tree_blossom: treeBlossom,
  bush,
  bush_flower: bushFlower,
  hedge,
  flower_bed: flowerBed,
  rock,
  reeds,
  fence_h: fenceH,
  fence_v: fenceV,
  lamp_post: lampPost,
  park_bench: parkBench,
  mailbox,
  fountain,
  sign_post: signPost,
  trash_bin: trashBin,
  bike_rack: bikeRack,
  crate_produce: crateProduce,
  barrier,
  picnic_table: picnicTable,
  jog_sign: jogSign,
  stretch_spot: stretchSpot,
  duck,
  ice_cream_cart: iceCreamCart,
  bike_parked: bikeParked,
  bus_stop: busStop,
};
