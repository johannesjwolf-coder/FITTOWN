/**
 * Bodenkacheln (32×32 px), prozedural gezeichnet.
 * Frames: Varianten "0".."n" bzw. Autotile-Masken "m0".."m15" (N=1, E=2, S=4, W=8 → Nachbar ist gleicher Typ).
 * Jede Kachel wird auf ihr 32×32-Feld geclippt, damit Muster mit Umbruch (Wrap) nicht in Nachbarkacheln bluten.
 */
import type { TileDrawer } from './index';
import { PAL, Px, hashString, mix, mulberry32, shade } from './pixel';

const T = 32;

type Draw = (p: Px, frame: string, rand: () => number) => void;

/** Hüllt einen Zeichner: Clipping auf die Kachel + deterministischer Zufall pro Kachel/Frame. */
function tile(id: string, fn: Draw): TileDrawer {
  return (p, frame) => {
    const ctx = p.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.ox, p.oy, T, T);
    ctx.clip();
    fn(p, frame, mulberry32(hashString(`${id}:${frame}`)));
    ctx.restore();
  };
}

const int = (rand: () => number, min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <V>(rand: () => number, list: readonly V[]): V => list[Math.floor(rand() * list.length)];

/** Maske aus Framenamen "m<mask>" lesen. */
const maskOf = (frame: string) => (frame.startsWith('m') ? Number(frame.slice(1)) : 15);
const N = 1;
const E = 2;
const S = 4;
const W = 8;

// ───────────────────────────── Gras ─────────────────────────────

function grassTuft(p: Px, x: number, y: number) {
  p.px(x, y + 1, PAL.grassDark).px(x + 1, y, PAL.grassDark).px(x + 2, y + 1, PAL.grassDark);
  p.px(x + 1, y - 1, PAL.grassDark);
  p.px(x + 3, y, PAL.grassDark);
}

function grassBase(p: Px, rand: () => number, tufts: number, lights: number) {
  p.rect(0, 0, T, T, PAL.grass);
  for (let i = 0; i < lights; i++) {
    const x = int(rand, 1, 29);
    const y = int(rand, 1, 29);
    p.px(x, y, PAL.grassLight).px(x + 1, y, PAL.grassLight);
  }
  for (let i = 0; i < tufts; i++) grassTuft(p, int(rand, 2, 26), int(rand, 3, 28));
}

const grass = tile('grass', (p, frame, rand) => {
  const v = Number(frame);
  const tufts = [2, 3, 1, 2][v] ?? 2;
  const lights = [2, 3, 1, 4][v] ?? 2;
  grassBase(p, rand, tufts, lights);
  if (v === 2) {
    // kleines Kleeblatt
    const x = int(rand, 6, 24);
    const y = int(rand, 6, 24);
    p.px(x, y, PAL.grassLight).px(x + 1, y, PAL.grassLight).px(x, y + 1, PAL.grassDark).px(x + 1, y + 1, PAL.grassLight);
  }
});

function flower(p: Px, x: number, y: number, petal: string) {
  p.px(x, y - 1, petal).px(x - 1, y, petal).px(x + 1, y, petal).px(x, y + 1, petal);
  p.px(x, y, PAL.flowerYellow === petal ? PAL.orange : PAL.flowerYellow);
  p.px(x + 1, y + 2, PAL.grassDark);
}

const grassFlowers = tile('grass_flowers', (p, frame, rand) => {
  grassBase(p, rand, 1, 2);
  const count = 3 + (Number(frame) % 2) + 1;
  const petals = [PAL.flowerWhite, PAL.flowerPink, PAL.flowerBlue, PAL.flowerYellow, PAL.flowerWhite];
  for (let i = 0; i < count; i++) flower(p, int(rand, 3, 28), int(rand, 3, 27), pick(rand, petals));
});

// ───────────────────────────── Strasse & Plätze ─────────────────────────────

/** Ein abgerundeter Pflasterstein mit Licht oben links und Schatten unten rechts. */
function cobble(p: Px, x: number, y: number, w: number, h: number, base: string) {
  p.roundRect(x, y, w, h, base, 1);
  p.hline(x + 1, y, w - 2, shade(base, 0.22));
  p.vline(x, y + 1, h - 2, shade(base, 0.12));
  p.hline(x + 1, y + h - 1, w - 2, shade(base, -0.12));
  p.vline(x + w - 1, y + 1, h - 2, shade(base, -0.08));
}

const road = tile('road', (p, frame, rand) => {
  const grout = shade(PAL.stoneDark, -0.04);
  p.rect(0, 0, T, T, grout);
  const tones = [PAL.stone, mix(PAL.stone, PAL.stoneLight, 0.45), mix(PAL.stone, PAL.stoneDark, 0.3)];
  const widthSets = [
    [10, 11, 11],
    [12, 9, 11],
    [8, 12, 12],
  ];
  const v = Number(frame);
  for (let row = 0; row < 4; row++) {
    const widths = widthSets[(row + v) % widthSets.length];
    let x = row % 2 === 0 ? 0 : -5 - v;
    let k = 0;
    while (x < T) {
      const w = widths[k % widths.length];
      const tone = pick(rand, tones);
      for (const dx of [-T, 0, T]) cobble(p, x + dx + 1, row * 8 + 1, w - 1, 7, tone);
      x += w;
      k++;
    }
  }
  // gelegentliche dunkle Fuge / Moos
  if (v === 1) p.px(int(rand, 4, 28), 8 * int(rand, 1, 3), PAL.grassDark);
});

const sidewalk = tile('sidewalk', (p, frame) => {
  const grout = PAL.sidewalkDark;
  p.rect(0, 0, T, T, grout);
  for (let sy = 0; sy < 2; sy++)
    for (let sx = 0; sx < 2; sx++) {
      const x = sx * 16 + 1;
      const y = sy * 16 + 1;
      const base = (sx + sy) % 2 === 0 ? PAL.sidewalk : mix(PAL.sidewalk, PAL.sidewalkLight, 0.35);
      p.rect(x, y, 15, 15, base);
      p.hline(x, y, 15, PAL.sidewalkLight).vline(x, y, 15, PAL.sidewalkLight);
      p.hline(x + 1, y + 14, 14, shade(base, -0.07)).vline(x + 14, y + 1, 14, shade(base, -0.07));
    }
  if (frame === '1') {
    // feiner Haarriss + Grasbüschel in der Fuge
    p.line(21, 5, 23, 8, shade(PAL.sidewalk, -0.07));
    p.px(16, 26, PAL.grassDark).px(15, 25, PAL.grass).px(17, 25, PAL.grass);
  }
});

const plaza = tile('plaza', (p, frame) => {
  const grout = shade(PAL.stoneDark, -0.02);
  p.rect(0, 0, T, T, grout);
  const a = frame === '1' ? mix(PAL.stoneLight, '#e9c9a8', 0.35) : PAL.stoneLight;
  const b = frame === '1' ? mix(PAL.stone, PAL.roofRedLight, 0.18) : PAL.stone;
  for (let qy = 0; qy < 2; qy++)
    for (let qx = 0; qx < 2; qx++) {
      const ox = qx * 16;
      const oy = qy * 16;
      const horizontal = (qx + qy) % 2 === 0;
      for (let k = 0; k < 2; k++) {
        const tone = k === 0 ? a : b;
        if (horizontal) cobble(p, ox + 1, oy + k * 8 + 1, 15, 7, tone);
        else cobble(p, ox + k * 8 + 1, oy + 1, 7, 15, tone);
      }
    }
});

// ───────────────────────────── Natur-Böden ─────────────────────────────

const dirt = tile('dirt', (p, frame, rand) => {
  p.rect(0, 0, T, T, PAL.dirt);
  p.speckle(0, 0, T, T, [PAL.dirtLight], 0.05, rand);
  p.speckle(0, 0, T, T, [PAL.dirtDark], 0.035, rand);
  const pebbles = 2 + Number(frame);
  for (let i = 0; i < pebbles; i++) {
    const x = int(rand, 2, 28);
    const y = int(rand, 2, 28);
    p.rect(x, y, 2, 1, PAL.stoneLight).px(x, y + 1, PAL.dirtDark).px(x + 1, y + 1, PAL.dirtDark);
  }
});

const sand = tile('sand', (p, frame, rand) => {
  p.rect(0, 0, T, T, PAL.sand);
  p.speckle(0, 0, T, T, [shade(PAL.sand, 0.25)], 0.05, rand);
  p.speckle(0, 0, T, T, [shade(PAL.sand, -0.1)], 0.04, rand);
  if (frame === '1') {
    for (let i = 0; i < 3; i++) {
      const y = 6 + i * 9 + int(rand, 0, 2);
      const x = int(rand, 2, 14);
      p.hline(x, y, 8, shade(PAL.sand, -0.08)).hline(x + 2, y - 1, 5, shade(PAL.sand, 0.2));
    }
  }
});

// ───────────────────────────── Autotiles ─────────────────────────────

type Side = 'N' | 'E' | 'S' | 'W';
/** Liefert für eine Tiefe (0 = äusserster Pixel) die Kantenfarbe oder null (= Grundfläche). */
type Profile = (depth: number) => string | null;

/**
 * Rundet Aussenecken ab: Innerhalb des r×r-Eckfeldes wird pro Pixel der Abstand zum Kreisbogen bestimmt und
 * das Kantenprofil der näheren Seite verwendet. Ausserhalb des Bogens wird `outside` gemalt.
 */
function roundCorners(p: Px, mask: number, r: number, profiles: Record<Side, Profile>, base: string, outside: string) {
  const corners: { v: Side; h: Side; vb: number; hb: number; sx: 1 | -1; sy: 1 | -1 }[] = [
    { v: 'N', h: 'W', vb: N, hb: W, sx: 1, sy: 1 },
    { v: 'N', h: 'E', vb: N, hb: E, sx: -1, sy: 1 },
    { v: 'S', h: 'W', vb: S, hb: W, sx: 1, sy: -1 },
    { v: 'S', h: 'E', vb: S, hb: E, sx: -1, sy: -1 },
  ];
  for (const c of corners) {
    if (mask & c.vb || mask & c.hb) continue;
    for (let y = 0; y < r; y++)
      for (let x = 0; x < r; x++) {
        const dx = r - (x + 0.5);
        const dy = r - (y + 0.5);
        const d = Math.sqrt(dx * dx + dy * dy);
        const px = c.sx === 1 ? x : T - 1 - x;
        const py = c.sy === 1 ? y : T - 1 - y;
        if (d > r) {
          p.px(px, py, outside);
          continue;
        }
        const depth = Math.floor(r - d);
        const side = dy > dx ? c.v : c.h;
        p.px(px, py, profiles[side](depth) ?? base);
      }
  }
}

const water = tile('water', (p, frame, rand) => {
  const m = maskOf(frame);
  p.rect(0, 0, T, T, PAL.water);
  // sanfte Tiefe: dunklere Dithering-Zeilen
  for (let y = 0; y < T; y += 4) for (let x = (y / 4) % 2 === 0 ? 0 : 2; x < T; x += 4) p.px(x, y + 2, mix(PAL.water, PAL.waterDark, 0.5));
  // Wellen
  const waves = 3;
  for (let i = 0; i < waves; i++) {
    const x = int(rand, 4, 22);
    const y = int(rand, 6, 25);
    p.hline(x, y, 4, PAL.waterLight).px(x + 4, y + 1, PAL.waterLight).px(x - 1, y + 1, PAL.waterLight);
  }
  const bank = shade(PAL.dirtDark, -0.12);
  const lip = PAL.grassDeep;
  const north: Profile = (d) => (d === 0 ? lip : d <= 3 ? bank : d === 4 ? PAL.waterDark : d === 5 ? PAL.waterFoam : null);
  const south: Profile = (d) => (d <= 1 ? PAL.grassDark : d === 2 ? PAL.grass : d === 3 ? PAL.waterFoam : null);
  const side: Profile = (d) => (d === 0 ? lip : d === 1 ? bank : d === 2 ? PAL.waterFoam : null);
  const profiles: Record<Side, Profile> = { N: north, S: south, W: side, E: side };
  const paint = (prof: Profile, horizontal: boolean, fromEnd: boolean) => {
    for (let d = 0; d < 6; d++) {
      const c = prof(d);
      if (!c) continue;
      const k = fromEnd ? T - 1 - d : d;
      if (horizontal) p.hline(0, k, T, c);
      else p.vline(k, 0, T, c);
    }
  };
  if (!(m & N)) {
    paint(north, true, false);
    for (let x = 2; x < T; x += 7) p.px(x, 2, shade(bank, 0.15));
  }
  if (!(m & S)) paint(south, true, true);
  if (!(m & W)) paint(side, false, false);
  if (!(m & E)) paint(side, false, true);
  roundCorners(p, m, 7, profiles, PAL.water, PAL.grass);
});

const track = tile('track', (p, frame, rand) => {
  const m = maskOf(frame);
  p.rect(0, 0, T, T, PAL.track);
  p.speckle(0, 0, T, T, [PAL.trackLight], 0.07, rand);
  p.speckle(0, 0, T, T, [PAL.trackDark], 0.06, rand);
  const prof: Profile = (d) => (d === 0 ? PAL.trackDark : d === 2 ? PAL.trackLine : null);
  const profiles: Record<Side, Profile> = { N: prof, E: prof, S: prof, W: prof };
  if (!(m & N)) p.hline(0, 0, T, PAL.trackDark).hline(0, 2, T, PAL.trackLine);
  if (!(m & S)) p.hline(0, T - 1, T, PAL.trackDark).hline(0, T - 3, T, PAL.trackLine);
  if (!(m & W)) p.vline(0, 0, T, PAL.trackDark).vline(2, 0, T, PAL.trackLine);
  if (!(m & E)) p.vline(T - 1, 0, T, PAL.trackDark).vline(T - 3, 0, T, PAL.trackLine);
  roundCorners(p, m, 6, profiles, PAL.track, PAL.grass);
});

// ───────────────────────────── Innenböden ─────────────────────────────

const floorWood = tile('floor_wood', (p, frame, rand) => {
  const v = Number(frame);
  for (let row = 0; row < 4; row++) {
    const y = row * 8;
    const base = (row + v) % 2 === 0 ? PAL.floorWood : mix(PAL.floorWood, PAL.floorWoodLight, 0.4);
    p.rect(0, y, T, 8, base);
    p.hline(0, y, T, PAL.floorWoodDark);
    p.hline(0, y + 1, T, shade(base, 0.08));
    // Maserung
    for (let i = 0; i < 2; i++) p.hline(int(rand, 0, 24), y + int(rand, 3, 6), int(rand, 4, 8), shade(base, -0.07));
    // Stoss
    const joint = (row * 13 + v * 7 + 5) % T;
    p.vline(joint, y + 1, 7, PAL.floorWoodDark).vline(joint + 1, y + 1, 7, shade(base, 0.12));
  }
});

const floorKitchen = tile('floor_kitchen', (p) => {
  const a = '#efe6d2';
  const b = '#bccdc0';
  const grout = '#d8cdb6';
  p.rect(0, 0, T, T, grout);
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++) {
      const c = (x + y) % 2 === 0 ? a : b;
      p.rect(x * 16 + 1, y * 16 + 1, 15, 15, c);
      p.hline(x * 16 + 2, y * 16 + 2, 3, shade(c, 0.35)).px(x * 16 + 2, y * 16 + 3, shade(c, 0.35));
      p.hline(x * 16 + 1, y * 16 + 15, 15, shade(c, -0.06));
    }
});

const floorGym = tile('floor_gym', (p, _frame, rand) => {
  p.rect(0, 0, T, T, PAL.rubber);
  p.speckle(0, 0, T, T, [PAL.rubberLight, '#4b4956'], 0.12, rand);
  p.speckle(0, 0, T, T, ['#5b6a8a', '#7a5a5a', '#6a7d66'], 0.025, rand);
  p.hline(0, 0, T, '#35333c').vline(0, 0, T, '#35333c');
  p.hline(1, 1, T - 1, '#47454f');
});

const floorMarket = tile('floor_market', (p, frame) => {
  const grout = '#d3cab5';
  p.rect(0, 0, T, T, grout);
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++) {
      const c = frame === '1' && x === 1 && y === 0 ? '#e3ddcd' : '#ece6d6';
      p.rect(x * 16 + 1, y * 16 + 1, 15, 15, c);
      p.px(x * 16 + 3, y * 16 + 3, '#f8f4ea').px(x * 16 + 4, y * 16 + 3, '#f8f4ea').px(x * 16 + 3, y * 16 + 4, '#f8f4ea');
    }
});

// ───────────────────────────── Wände ─────────────────────────────

const wallTop = tile('wall_top', (p) => {
  const base = '#3d3140';
  p.rect(0, 0, T, T, base);
  p.outline(1, 1, T - 2, T - 2, '#4a3c4d');
  p.px(6, 7, '#463949').px(20, 19, '#463949').px(25, 8, '#463949').px(11, 24, '#463949');
});

function baseboard(p: Px, color: string) {
  p.hline(0, 24, T, shade(color, 0.25));
  p.rect(0, 25, T, 6, color);
  p.hline(0, 27, T, shade(color, -0.1));
  p.hline(0, 31, T, shade(color, -0.35));
}

function crown(p: Px, color: string) {
  p.rect(0, 0, T, 2, shade(color, -0.3));
  p.hline(0, 2, T, shade(color, -0.15));
  p.hline(0, 3, T, shade(color, 0.15));
}

const wallHome = tile('wall_home', (p, frame) => {
  const base = PAL.wallPeach;
  p.rect(0, 0, T, T, base);
  const stripe = shade(base, -0.05);
  for (let x = 0; x < T; x += 8) p.rect(x + 3, 0, 2, T, stripe);
  const motif = shade(base, -0.12);
  for (let y = 4; y < T; y += 12)
    for (let x = 0; x < T; x += 8) {
      const yy = y + ((x / 8) % 2) * 6;
      p.px(x + 7, yy, motif).px(x + 6, yy + 1, motif).px(x + 8, yy + 1, motif).px(x + 7, yy + 2, motif);
    }
  if (frame === '0') crown(p, base);
  else baseboard(p, PAL.woodLight);
});

const wallGym = tile('wall_gym', (p, frame) => {
  const base = PAL.wallGrey;
  p.rect(0, 0, T, T, base);
  for (const x of [0, 16]) p.vline(x, 0, T, PAL.wallGreyDark).vline(x + 1, 0, T, shade(base, 0.12));
  if (frame === '0') {
    crown(p, base);
    // sportlicher Akzentstreifen
    p.rect(0, 18, T, 3, PAL.orange).hline(0, 18, T, shade(PAL.orange, 0.2)).hline(0, 21, T, shade(PAL.orange, -0.25));
    p.rect(0, 23, T, 1, '#5fa3a0');
  } else {
    p.hline(0, 10, T, shade(base, -0.06));
    baseboard(p, PAL.rubberLight);
  }
});

const wallMarket = tile('wall_market', (p, frame) => {
  const base = PAL.wallCream;
  p.rect(0, 0, T, T, base);
  const line = shade(base, -0.08);
  for (let y = 0; y < T; y += 8) p.hline(0, y + 7, T, line);
  for (let y = 0; y < T; y += 8) for (let x = (y / 8) % 2 === 0 ? 0 : 4; x < T; x += 8) p.vline(x, y, 7, line);
  if (frame === '0') {
    p.rect(0, 0, T, 3, PAL.roofGreenDark).hline(0, 3, T, PAL.roofGreen).hline(0, 4, T, shade(base, 0.2));
  } else {
    baseboard(p, PAL.roofGreen);
  }
});

const doormat = tile('doormat', (p) => {
  p.rect(0, 0, T, T, '#3d3140');
  p.roundRect(2, 4, 28, 26, '#6b3a2c', 2);
  p.roundRect(4, 6, 24, 22, '#b5523f', 1);
  for (let y = 8; y < 27; y += 3) p.hline(5, y, 22, '#9c4434');
  p.hline(5, 6, 22, '#c96a55');
  for (let x = 3; x < 30; x += 2) p.px(x, 30, '#8a5a40');
});

const voidTile = tile('void', (p) => {
  p.rect(0, 0, T, T, '#1d1820');
});

export const TILE_DRAWERS: Record<string, TileDrawer> = {
  grass,
  grass_flowers: grassFlowers,
  road,
  sidewalk,
  plaza,
  dirt,
  track,
  water,
  sand,
  floor_wood: floorWood,
  floor_kitchen: floorKitchen,
  floor_gym: floorGym,
  floor_market: floorMarket,
  wall_top: wallTop,
  wall_home: wallHome,
  wall_gym: wallGym,
  wall_market: wallMarket,
  doormat,
  void: voidTile,
};
