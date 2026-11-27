/**
 * Layer-basierter Charaktergenerator (32×48 Frames, Chibi-Proportionen).
 *
 * Reihenfolge der Layer pro Frame:
 *   Haare hinten → ferner Arm/Bein (Seitenansicht) → Beine & Hose → Schuhe → Oberteil & Arme → Kopf & Gesicht
 *   → Haare vorne → Accessoire → Gegenstände (Hantel, Essen) → automatische Silhouetten-Kontur.
 * Jeder Layer ist eine eigene Funktion und hängt nur von seinen Aussehens-Parametern ab, sodass Kleidung,
 * Haare und Accessoires unabhängig ausgetauscht werden können.
 */
import type { Appearance, BodyTypeId, Facing } from '../../types/game';
import { clothHex, hairHex, skinHex } from '../../data/appearance';
import { createCanvas, hexToRgb, mix, PAL, Px, shade, shadow } from './pixel';
import {
  CHAR_FRAME_H,
  CHAR_FRAME_W,
  CHAR_SHEET_COLS,
  CHAR_SHEET_ROWS,
  charFrameLayout,
  type CharAnim,
} from './characterSpec';

// ───────────────────────────── Farben ─────────────────────────────

interface Tones {
  base: string;
  light: string;
  dark: string;
  deep: string;
}

const tones = (hex: string, lightAmt = 0.18, darkAmt = 0.2): Tones => ({
  base: hex,
  light: shade(hex, lightAmt),
  dark: shadow(hex, darkAmt),
  deep: shadow(hex, darkAmt * 1.8),
});

interface CharColors {
  skin: Tones;
  blush: string;
  mouth: string;
  mouthSoft: string;
  hair: Tones;
  top: Tones;
  bottom: Tones;
  shoes: Tones;
  acc: Tones;
  /** Besatzfarbe (Kochjacke: Knöpfe/Kragen in topColor, Legenden-Hoodie: Gold). */
  trim: Tones;
  /** Schnürsenkel (Goldene Sneaker: shoesColor). */
  laces: string;
  eye: string;
  sole: string;
  cord: string;
}

const GOLD_TONES: Tones = { base: '#e8b93a', light: '#f8dc7c', dark: '#c08a24', deep: '#8f6418' };

/** Hoodie-artige Oberteile (Kapuze, breiterer Schnitt). */
const isHoodie = (top: string) => top === 'hoodie' || top === 'legend_hoodie';

function colorsFor(a: Appearance): CharColors {
  const skin = skinHex(a.skinTone);
  return {
    skin: tones(skin, 0.14, 0.14),
    blush: mix(skin, '#ee6f7c', 0.4),
    mouth: shadow(skin, 0.42),
    mouthSoft: shadow(skin, 0.26),
    hair: tones(hairHex(a.hairColor), 0.22, 0.24),
    top: a.top === 'chef_jacket' ? tones('#f4efe4', 0.12, 0.12) : tones(clothHex(a.topColor)),
    bottom: tones(clothHex(a.bottomColor)),
    shoes: a.shoes === 'gold_sneakers' ? GOLD_TONES : tones(clothHex(a.shoesColor)),
    acc: tones(clothHex(a.accessoryColor)),
    trim: a.top === 'legend_hoodie' ? GOLD_TONES : tones(clothHex(a.topColor)),
    laces: clothHex(a.shoesColor),
    eye: '#2b2433',
    sole: '#f4efe4',
    cord: '#f4ead2',
  };
}

// ───────────────────────────── Pose ─────────────────────────────

type View = 'front' | 'back' | 'side';

/** Armhaltung: Pendel (swing: −2 … 2 Pixel), Hantel-Curl-Phasen, Greifen, Essen. */
type ArmPose =
  | { kind: 'hang'; swing: number }
  | { kind: 'bent'; swing: number }
  | { kind: 'curl'; phase: 0 | 1 | 2 }
  | { kind: 'reach'; amount: 1 | 2 }
  | { kind: 'mouth'; amount: 0 | 1 };

interface LegPose {
  /** Horizontale Verschiebung (Seitenansicht: Schritt nach vorn = negativ). */
  dx: number;
  /** Anheben des Fusses (verkürzt das Bein). */
  lift: number;
}

interface Pose {
  view: View;
  bob: number;
  lean: number;
  armL: ArmPose;
  armR: ArmPose;
  legL: LegPose;
  legR: LegPose;
  eyes: 'open' | 'closed' | 'happy';
  mouth: 'smile' | 'open' | 'neutral';
  item?: 'dumbbell' | 'food';
  zzz?: number;
}

const hang = (swing = 0): ArmPose => ({ kind: 'hang', swing });
const leg = (dx = 0, lift = 0): LegPose => ({ dx, lift });

function poseFor(anim: CharAnim, dir: Facing | null, i: number): Pose {
  const d = dir ?? 'down';
  const view: View = d === 'up' ? 'back' : d === 'down' ? 'front' : 'side';
  const base: Pose = {
    view,
    bob: 0,
    lean: 0,
    armL: hang(),
    armR: hang(),
    legL: leg(),
    legR: leg(),
    eyes: 'open',
    mouth: 'smile',
  };
  switch (anim) {
    case 'idle':
      return { ...base, bob: i === 1 ? 1 : 0 };
    case 'walk': {
      if (view === 'side') {
        const s = [0, 2, 0, -2][i];
        return {
          ...base,
          bob: i % 2 === 1 ? -1 : 0,
          legL: leg(-s, i === 1 ? 1 : 0),
          legR: leg(s, i === 3 ? 1 : 0),
          armL: hang(s),
          armR: hang(-s),
        };
      }
      return {
        ...base,
        bob: i % 2 === 1 ? -1 : 0,
        legL: leg(0, i === 1 ? 2 : 0),
        legR: leg(0, i === 3 ? 2 : 0),
        armL: hang(i === 1 ? 1 : i === 3 ? -1 : 0),
        armR: hang(i === 1 ? -1 : i === 3 ? 1 : 0),
      };
    }
    case 'run': {
      if (view === 'side') {
        const s = [1, 4, 1, -4][i];
        return {
          ...base,
          bob: i % 2 === 1 ? -2 : 0,
          lean: -1,
          legL: leg(-s, i === 1 ? 2 : 1),
          legR: leg(s, i === 3 ? 2 : 1),
          armL: { kind: 'bent', swing: s },
          armR: { kind: 'bent', swing: -s },
          mouth: 'open',
        };
      }
      return {
        ...base,
        bob: i % 2 === 1 ? -2 : 0,
        legL: leg(0, i === 1 ? 3 : 0),
        legR: leg(0, i === 3 ? 3 : 0),
        armL: { kind: 'bent', swing: i === 1 ? 2 : i === 3 ? -2 : 0 },
        armR: { kind: 'bent', swing: i === 1 ? -2 : i === 3 ? 2 : 0 },
        mouth: 'open',
      };
    }
    case 'train': {
      const phase = ([0, 1, 2, 1] as const)[i];
      return {
        ...base,
        view: 'front',
        bob: phase === 2 ? 1 : 0,
        armL: { kind: 'curl', phase },
        armR: { kind: 'curl', phase },
        item: 'dumbbell',
        eyes: phase === 2 ? 'happy' : 'open',
        mouth: phase === 2 ? 'open' : 'neutral',
      };
    }
    case 'eat':
      return {
        ...base,
        view: 'front',
        armR: { kind: 'mouth', amount: i === 0 ? 1 : 0 },
        item: 'food',
        mouth: i === 0 ? 'open' : 'smile',
        eyes: i === 1 ? 'happy' : 'open',
      };
    case 'sleep':
      return { ...base, view: 'front', bob: i === 1 ? 1 : 0, eyes: 'closed', mouth: 'neutral', zzz: i };
    case 'interact':
      return { ...base, armR: { kind: 'reach', amount: i === 0 ? 1 : 2 }, armL: view === 'side' ? { kind: 'reach', amount: i === 0 ? 1 : 2 } : hang() };
  }
}

// ───────────────────────────── Geometrie ─────────────────────────────

const TORSO_W: Record<BodyTypeId, number> = { slim: 10, regular: 12, strong: 14 };
const SIDE_TORSO_W: Record<BodyTypeId, number> = { slim: 8, regular: 9, strong: 10 };

const HEAD = { x: 9, y: 8, w: 14, h: 13 };
const SIDE_HEAD = { x: 10, y: 8, w: 13, h: 13 };
const TORSO_TOP = 21;
const TORSO_BOTTOM = 31;
const HIP_Y = 32;
const SHOE_Y = 43;

interface Ctx {
  p: Px;
  a: Appearance;
  c: CharColors;
  pose: Pose;
}

// ───────────────────────────── Beine, Hosen, Schuhe ─────────────────────────────

interface LegRect {
  /** x-Position am Fuss. */
  x: number;
  /** x-Position an der Hüfte (Seitenansicht: Bein schräg gestellt). */
  hipX: number;
  w: number;
  lift: number;
  far: boolean;
}

function legRects(ctx: Ctx): LegRect[] {
  const { a, pose } = ctx;
  if (pose.view === 'side') {
    const tw = SIDE_TORSO_W[a.bodyType];
    const x0 = 16 - Math.floor(tw / 2);
    const lw = a.bodyType === 'strong' ? 5 : 4;
    const cx = x0 + Math.floor((tw - lw) / 2);
    // Linker Blick: "legL" = fernes Bein (hinter dem Körper), "legR" = nahes Bein.
    return [
      { x: cx + pose.legL.dx, hipX: cx + Math.sign(pose.legL.dx), w: lw, lift: pose.legL.lift, far: true },
      { x: cx + pose.legR.dx, hipX: cx + Math.sign(pose.legR.dx), w: lw, lift: pose.legR.lift, far: false },
    ];
  }
  const tw = TORSO_W[a.bodyType];
  const x0 = 16 - tw / 2;
  const lw = tw / 2 - 1;
  return [
    { x: x0, hipX: x0, w: lw, lift: pose.legL.lift, far: false },
    { x: x0 + tw - lw, hipX: x0 + tw - lw, w: lw, lift: pose.legR.lift, far: false },
  ];
}

function drawLegsAndBottoms(ctx: Ctx): void {
  const { p, a, c, pose } = ctx;
  const hip = HIP_Y + pose.bob;
  const legs = legRects(ctx);
  const isShorts = a.bottom === 'shorts';
  const isLeggings = a.bottom === 'leggings';
  const pants = c.bottom;

  // Hüftpartie / Bund (Front & Rücken)
  if (pose.view !== 'side') {
    const tw = TORSO_W[a.bodyType];
    const x0 = 16 - tw / 2;
    p.rect(x0, hip, tw, 2, pants.base);
    p.hline(x0, hip, tw, isLeggings ? pants.dark : pants.light);
    p.px(x0 + tw - 1, hip + 1, pants.dark);
  }

  for (const l of legs) {
    const top = pose.view === 'side' ? hip : hip + 2;
    const bottom = SHOE_Y - l.lift;
    const h = bottom - top;
    const fill = l.far ? pants.dark : pants.base;
    const edge = l.far ? pants.deep : pants.dark;
    const shortsEnd = Math.min(bottom, hip + 5);
    const w = isLeggings && l.w > 4 ? l.w - 1 : l.w;
    for (let j = 0; j < h; j++) {
      const y = top + j;
      const t = h > 1 ? j / (h - 1) : 0;
      const x = Math.round(l.hipX + (l.x - l.hipX) * t);
      if (isShorts && y >= shortsEnd) {
        const inset = l.w > 4 ? 1 : 0;
        p.hline(x + inset, y, l.w - inset * 2 - (inset ? 0 : 1), l.far ? c.skin.dark : c.skin.base);
        p.px(x + l.w - 2, y, l.far ? c.skin.deep : c.skin.dark);
        continue;
      }
      const ww = isShorts ? l.w : w;
      p.hline(x, y, ww, fill);
      p.px(x + ww - 1, y, edge);
      if (!l.far && !isLeggings) p.px(x, y, pants.light);
      if (isLeggings && !l.far && j > 0 && j < h - 1) p.px(x + 1, y, shade(pants.base, 0.1));
      if (a.bottom === 'track_pants') {
        // Seitenstreifen: aussen (Front/Rücken) bzw. mittig (Seitenansicht)
        const stripe = l.far ? mix(pants.dark, '#fbf7ee', 0.4) : '#f4efe4';
        const sx = pose.view === 'side' ? x + Math.floor(ww / 2) : x < 16 ? x : x + ww - 1;
        p.px(sx, y, stripe);
      }
      if (isShorts && y === shortsEnd - 1) p.hline(x, y, ww, edge);
      if (a.bottom === 'joggers' && j === h - 1) p.hline(x, y, ww, edge);
    }
  }
  drawShoes(ctx, legs);
}

function drawShoes(ctx: Ctx, legs: LegRect[]): void {
  const { p, a, c, pose } = ctx;
  const s = c.shoes;
  for (const l of legs) {
    const y = SHOE_Y - l.lift;
    if (pose.view === 'side') {
      // Schuh zeigt nach links (Blickrichtung)
      const x = l.x - 2;
      const w = l.w + 2;
      const up = l.far ? s.dark : s.base;
      if (a.shoes === 'slides') {
        p.rect(x, y, w, 2, l.far ? c.skin.dark : c.skin.base);
        p.rect(x + 2, y, w - 3, 1, up);
        p.hline(x, y + 2, w, s.dark);
      } else {
        p.rect(x + 1, y, w - 1, 1, up);
        p.rect(x, y + 1, w, 1, up);
        p.hline(x, y + 2, w, a.shoes === 'runners' ? c.acc.base : c.sole);
        if (a.shoes === 'runners') p.hline(x + 1, y + 1, w - 2, l.far ? s.base : s.light);
        else p.px(x + 1, y, l.far ? s.base : s.light);
        if (a.shoes === 'gold_sneakers') {
          p.px(x + 2, y, c.laces).px(x + 3, y, c.laces);
          if (!l.far) p.px(x + 1, y + 1, '#fff6d0');
        }
      }
      continue;
    }
    const x = l.x - (l.x < 16 ? 1 : 0);
    const w = l.w + 1;
    if (a.shoes === 'slides') {
      p.rect(x, y, w, 2, c.skin.base);
      p.hline(x, y, w, s.base);
      p.px(x + 1, y + 1, c.skin.dark);
      p.px(x + w - 2, y + 1, c.skin.dark);
      p.hline(x, y + 2, w, s.dark);
    } else {
      p.rect(x, y, w, 2, s.base);
      p.hline(x, y, w, pose.view === 'back' ? s.dark : s.light);
      p.hline(x, y + 2, w, a.shoes === 'runners' ? shade(c.acc.base, 0.1) : c.sole);
      if (a.shoes === 'runners') p.rect(x + 1, y + 1, w - 2, 1, mix(s.base, c.sole, 0.6));
      if (a.shoes === 'gold_sneakers') {
        if (pose.view !== 'back') p.px(x + Math.floor(w / 2), y, c.laces).px(x + Math.floor(w / 2) - 1, y + 1, c.laces);
        p.px(x, y + 1, '#fff6d0');
      }
    }
  }
}

// ───────────────────────────── Oberteil & Arme ─────────────────────────────

function sleeveKind(top: string): 'none' | 'short' | 'long' {
  if (top === 'tank' || top === 'singlet') return 'none';
  if (top === 'tshirt' || top === 'jersey') return 'short';
  return 'long';
}

/** Zeichnet einen Arm als Reihe vertikaler Segmente. `pts` sind die Mittelpunkte (x) je Zeile. */
function drawArmColumn(
  ctx: Ctx,
  xs: number[],
  y0: number,
  w: number,
  far: boolean,
  handRows = 2,
  border?: string,
): { hx: number; hy: number } {
  const { p, a, c } = ctx;
  if (border) {
    const torsoBottom = TORSO_BOTTOM + ctx.pose.bob;
    xs.forEach((x, j) => {
      const y = y0 + j;
      if (y > torsoBottom) return;
      p.px(x - 1, y, border).px(x + w, y, border);
    });
  }
  const sleeve = sleeveKind(a.top);
  const sleeveRows = sleeve === 'none' ? 0 : sleeve === 'short' ? 4 : xs.length - handRows;
  const top = c.top;
  xs.forEach((x, j) => {
    const y = y0 + j;
    const isHand = j >= xs.length - handRows;
    let col: string;
    let edge: string;
    if (!isHand && j < sleeveRows) {
      col = far ? top.dark : top.base;
      edge = far ? top.deep : top.dark;
      if (sleeve === 'long' && j === sleeveRows - 1) col = far ? top.deep : top.dark; // Bündchen
    } else {
      col = far ? c.skin.dark : c.skin.base;
      edge = c.skin.dark;
    }
    p.hline(x, y, w, col);
    p.px(x + w - 1, y, edge);
    if (!isHand && j < sleeveRows) {
      // Ärmeldetails: Trainingsjacke mit Streifen, Trikot mit Saum, Kochjacke/Legenden-Hoodie mit Bündchen
      if (a.top === 'tracksuit' && j < sleeveRows - 1) p.px(x + (w > 3 ? 1 : 0), y, far ? mix(top.dark, '#fbf7ee', 0.5) : '#f4efe4');
      if (a.top === 'jersey' && j === sleeveRows - 1) p.hline(x, y, w, far ? c.trim.deep : mix(top.base, '#fbf7ee', 0.7));
      if ((a.top === 'chef_jacket' || a.top === 'legend_hoodie') && j === sleeveRows - 1) p.hline(x, y, w, far ? c.trim.dark : c.trim.base);
    }
  });
  // Schweissband
  if (a.accessory === 'wristband') {
    const j = xs.length - handRows - 1;
    p.hline(xs[j], y0 + j, w, far ? c.acc.dark : c.acc.base);
  }
  const last = xs.length - 1;
  return { hx: xs[last] + Math.floor(w / 2), hy: y0 + last };
}

function armXs(start: number, rows: number, swing: number, bendAt = 5): number[] {
  const xs: number[] = [];
  for (let j = 0; j < rows; j++) xs.push(j < bendAt ? start + (j >= 3 ? Math.sign(swing) * Math.min(1, Math.abs(swing)) : 0) : start + swing);
  return xs;
}

function drawTorso(ctx: Ctx): void {
  const { p, a, c, pose } = ctx;
  const t = c.top;
  const top = TORSO_TOP + pose.bob;
  const h = TORSO_BOTTOM - TORSO_TOP + 1;
  const side = pose.view === 'side';
  const tw = side ? SIDE_TORSO_W[a.bodyType] : TORSO_W[a.bodyType];
  const x0 = 16 - (side ? Math.floor(tw / 2) : tw / 2) + pose.lean;
  const hoodie = isHoodie(a.top);
  const extra = hoodie && !side ? 1 : 0;

  // Hoodie: Kapuze hinter dem Nacken (Front) bzw. auf dem Rücken (Rückansicht)
  if (hoodie && pose.view === 'front') {
    p.rect(x0 + 1, top - 2, tw - 2, 3, t.dark);
  }

  p.rect(x0 - extra, top + 1, tw + extra * 2, h - 1, t.base);
  p.rect(x0 + 1 - extra, top, tw - 2 + extra * 2, 1, t.base);
  // Schattierung
  if (!side) {
    p.vline(x0 - extra, top + 1, h - 1, t.light);
    p.vline(x0 + tw - 1 + extra, top + 1, h - 1, t.dark);
    p.hline(x0 - extra, top + h - 1, tw + extra * 2, t.dark);
  } else {
    p.vline(x0 + tw - 1, top + 1, h - 1, t.dark);
    p.vline(x0, top + 1, h - 2, t.light);
    p.hline(x0, top + h - 1, tw, t.dark);
  }

  if (pose.view === 'front') {
    if (a.top === 'tank' || a.top === 'singlet') {
      // Ausschnitt & Träger: Schultern zeigen Haut
      p.rect(x0, top, tw, 2, c.skin.base);
      p.hline(x0 + 3, top + 2, tw - 6, c.skin.base);
      p.rect(x0 + 1, top, 2, 2, t.base);
      p.rect(x0 + tw - 3, top, 2, 2, t.base);
      p.hline(x0 + 4, top + 2, tw - 8, c.skin.dark);
    } else if (a.top === 'tshirt' || a.top === 'longsleeve') {
      p.hline(14, top, 4, c.skin.dark);
      p.px(14, top + 1, t.dark).hline(15, top + 1, 2, c.skin.dark).px(17, top + 1, t.dark);
      p.hline(15, top + 2, 2, t.dark);
    } else if (hoodie) {
      p.rect(14, top, 4, 1, c.skin.dark);
      p.px(14, top + 2, c.cord);
      p.px(14, top + 3, c.cord);
      p.px(17, top + 2, c.cord);
      p.px(17, top + 3, c.cord);
      if (a.top === 'legend_hoodie') {
        // Goldener Stern + goldener Saum
        const g = c.trim;
        p.px(15, top + 3, g.light).px(16, top + 3, g.light);
        p.hline(14, top + 4, 4, g.base);
        p.hline(15, top + 5, 2, g.base);
        p.px(14, top + 6, g.dark).px(17, top + 6, g.dark);
        p.hline(x0 - 1, top + h - 1, tw + 2, g.base);
        p.hline(x0 - 1, top + h - 2, tw + 2, g.dark);
      } else {
        // Kleines Logo
        p.rect(15, top + 4, 2, 2, mix(t.base, '#fbf7ee', 0.75));
      }
      // Bauchtasche
      p.hline(x0 + 2, top + 7, tw - 4, t.dark);
      p.px(x0 + 2, top + 8, t.dark);
      p.px(x0 + tw - 3, top + 8, t.dark);
    } else if (a.top === 'jersey') {
      // V-Ausschnitt, Rückennummer vorne klein, Seitenstreifen
      const light = mix(t.base, '#fbf7ee', 0.78);
      p.hline(14, top, 4, c.skin.dark);
      p.px(15, top + 1, c.skin.dark).px(16, top + 1, c.skin.dark);
      p.px(14, top + 1, light).px(17, top + 1, light).px(15, top + 2, light).px(16, top + 2, light);
      // Nummer 7
      p.hline(15, top + 4, 3, light).px(17, top + 5, light).px(16, top + 6, light).px(16, top + 7, light);
      p.vline(x0, top + 2, h - 3, light);
      p.vline(x0 + tw - 1, top + 2, h - 3, mix(t.dark, '#fbf7ee', 0.4));
    } else if (a.top === 'tracksuit') {
      // Stehkragen und Reissverschluss
      p.rect(13, top, 6, 2, t.dark);
      p.hline(14, top, 4, t.deep);
      p.vline(16, top + 1, h - 2, '#d6dbe0');
      p.px(16, top + 2, '#9aa3ad');
      p.vline(x0 + 1, top + 3, h - 4, mix(t.base, '#fbf7ee', 0.65));
      p.vline(x0 + tw - 2, top + 3, h - 4, mix(t.base, '#fbf7ee', 0.5));
    } else if (a.top === 'chef_jacket') {
      // Doppelreihige Kochjacke: Kragen und Knöpfe in Besatzfarbe
      const tr = c.trim;
      p.rect(13, top, 6, 2, tr.base);
      p.hline(14, top, 4, c.skin.dark);
      for (let k = 0; k < 3; k++) {
        p.px(14, top + 3 + k * 2, tr.dark).px(18, top + 3 + k * 2, tr.dark);
      }
      p.vline(16, top + 2, h - 3, t.dark);
      p.hline(x0, top + h - 1, tw, tr.base);
    }
    if (a.top === 'singlet') {
      // Startnummer
      p.rect(13, top + 3, 6, 5, '#fbf7ee');
      p.hline(13, top + 3, 6, '#e8e2d2');
      p.px(14, top + 5, '#d0573f').hline(15, top + 5, 2, '#2b2433').px(17, top + 5, '#2b2433');
      p.hline(15, top + 6, 3, '#2b2433');
      p.px(13, top + 3, '#c9c3b4').px(18, top + 3, '#c9c3b4');
    }
  } else if (pose.view === 'back') {
    if (a.top === 'tank' || a.top === 'singlet') {
      p.rect(x0 + 3, top, tw - 6, 2, c.skin.base);
      p.hline(x0 + 3, top + 1, tw - 6, c.skin.dark);
    } else if (hoodie) {
      // Kapuze auf dem Rücken
      p.rect(x0 + 2, top, tw - 4, 4, t.dark);
      p.rect(x0 + 3, top + 1, tw - 6, 2, t.deep);
      if (a.top === 'legend_hoodie') {
        const g = c.trim;
        p.hline(15, top + 6, 2, g.light);
        p.hline(14, top + 7, 4, g.base);
        p.px(15, top + 8, g.base).px(16, top + 8, g.base);
        p.hline(x0 - 1, top + h - 1, tw + 2, g.base);
      }
    } else if (a.top === 'jersey') {
      // Grosse Rückennummer 7
      const light = mix(t.base, '#fbf7ee', 0.78);
      p.hline(14, top, 4, c.skin.dark);
      p.hline(14, top + 3, 4, light).px(17, top + 4, light).px(16, top + 5, light).px(16, top + 6, light).px(15, top + 7, light).px(15, top + 8, light);
    } else if (a.top === 'tracksuit' || a.top === 'chef_jacket') {
      p.rect(13, top, 6, 2, a.top === 'chef_jacket' ? c.trim.base : t.dark);
      if (a.top === 'tracksuit') p.hline(x0 + 1, top + 3, tw - 2, mix(t.base, '#fbf7ee', 0.6));
      else p.hline(x0, top + h - 1, tw, c.trim.base);
    } else {
      p.hline(14, top, 4, c.skin.dark);
    }
    if (a.top === 'singlet') {
      p.rect(13, top + 3, 6, 4, '#fbf7ee');
      p.hline(14, top + 5, 4, '#2b2433');
    }
  } else {
    if (a.top === 'tank' || a.top === 'singlet') {
      p.rect(x0, top, 3, 2, c.skin.base);
      p.px(x0, top + 1, c.skin.dark);
    } else if (hoodie) {
      p.rect(x0 + tw - 4, top - 1, 4, 4, t.dark);
      p.rect(x0 + tw - 3, top, 2, 2, t.deep);
      if (a.top === 'legend_hoodie') p.hline(x0, top + h - 1, tw, c.trim.base);
    } else if (a.top === 'tracksuit') {
      p.rect(x0, top, 3, 2, t.dark);
      p.vline(x0 + 1, top + 2, h - 3, '#d6dbe0');
    } else if (a.top === 'chef_jacket') {
      p.rect(x0, top, 3, 2, c.trim.base);
      p.px(x0 + 1, top + 4, c.trim.dark).px(x0 + 1, top + 6, c.trim.dark);
      p.hline(x0, top + h - 1, tw, c.trim.base);
    } else if (a.top === 'jersey') {
      p.vline(x0 + Math.floor(tw / 2), top + 2, h - 3, mix(t.base, '#fbf7ee', 0.7));
    }
    if (a.top === 'singlet') p.rect(x0, top + 3, 2, 4, '#fbf7ee');
  }
}

interface ArmLayout {
  /** Startspalte (linke Kante) des Arms. */
  x: number;
  w: number;
}

function frontArmX(a: Appearance, sideL: boolean): ArmLayout {
  const tw = TORSO_W[a.bodyType];
  const w = a.bodyType === 'strong' ? 4 : 3;
  const ex = isHoodie(a.top) ? 1 : 0;
  return sideL ? { x: 16 - tw / 2 - w - ex, w } : { x: 16 + tw / 2 + ex, w };
}

function drawFrontArm(ctx: Ctx, pose: ArmPose, left: boolean): { hx: number; hy: number } {
  const { a, p } = ctx;
  const { x, w } = frontArmX(a, left);
  const y0 = TORSO_TOP + 1 + ctx.pose.bob;
  const outward = left ? -1 : 1;
  switch (pose.kind) {
    case 'hang': {
      const rows = 11 + pose.swing;
      return drawArmColumn(ctx, Array(Math.max(9, rows)).fill(x), y0, w, false);
    }
    case 'bent': {
      // Laufen: Unterarm angewinkelt, Hand höher
      const rows = 8 + pose.swing;
      const xs = Array(Math.max(6, rows)).fill(x).map((v, j) => (j > 4 ? v - outward : v));
      return drawArmColumn(ctx, xs, y0, w, false);
    }
    case 'curl': {
      // 0 = unten, 1 = halb, 2 = oben (Hand auf Schulterhöhe)
      const rows = [11, 7, 4][pose.phase];
      const xs = Array(rows).fill(x).map((v, j) => (pose.phase > 0 && j > 2 ? v - outward * 0 : v));
      const r = drawArmColumn(ctx, xs, y0, w, false);
      if (pose.phase > 0) {
        // Unterarm nach vorne gebeugt: Ellbogen-Schatten
        p.hline(x, y0 + rows - 3, w, ctx.c.skin.dark);
      }
      return r;
    }
    case 'reach': {
      const rows = pose.amount === 2 ? 6 : 8;
      const xs = Array(rows).fill(x).map((v, j) => (j > 3 ? v - outward * Math.min(j - 3, pose.amount) : v));
      return drawArmColumn(ctx, xs, y0, w, false);
    }
    case 'mouth': {
      // Hand zum Mund: Arm angewinkelt nach innen oben
      const rows = 5;
      drawArmColumn(ctx, Array(rows).fill(x), y0, w, false, 0);
      const hx = left ? x + 2 : x - 4 - pose.amount;
      const hy = 17 + (pose.amount === 1 ? 0 : 2) + ctx.pose.bob;
      // Unterarm diagonal
      const forearmCol = sleeveKind(a.top) === 'long' ? ctx.c.top.base : ctx.c.skin.base;
      p.line(x + 1, y0 + rows, hx + 1, hy + 3, forearmCol);
      p.line(x + 2, y0 + rows, hx + 2, hy + 3, forearmCol);
      p.rect(hx, hy, 3, 3, ctx.c.skin.base);
      p.px(hx + 2, hy + 2, ctx.c.skin.dark);
      return { hx: hx + 1, hy };
    }
  }
}

function drawSideArm(ctx: Ctx, pose: ArmPose, far: boolean): { hx: number; hy: number } {
  const { a } = ctx;
  const tw = SIDE_TORSO_W[a.bodyType];
  const x0 = 16 - Math.floor(tw / 2) + ctx.pose.lean;
  const w = a.bodyType === 'strong' ? 4 : 3;
  const x = x0 + Math.floor((tw - w) / 2) + (far ? 1 : 0);
  const y0 = TORSO_TOP + 1 + ctx.pose.bob;
  switch (pose.kind) {
    case 'hang':
    case 'curl':
    case 'mouth': {
      const swing = pose.kind === 'hang' ? pose.swing : 0;
      return drawArmColumn(ctx, armXs(x, 11, swing), y0, w, far, 2, far ? undefined : ctx.c.top.deep);
    }
    case 'bent': {
      const s = pose.swing;
      const xs: number[] = [];
      for (let j = 0; j < 9; j++) xs.push(j < 4 ? x + Math.sign(s) * Math.min(j, Math.abs(s) / 2) : x + s - Math.sign(s));
      return drawArmColumn(ctx, xs.map(Math.round), y0, w, far, 2, far ? undefined : ctx.c.top.deep);
    }
    case 'reach': {
      // Arm nach vorne (links) ausgestreckt
      const len = pose.amount === 2 ? 7 : 4;
      const xs = [x, x, x - 1, x - 2];
      drawArmColumn(ctx, xs, y0, w, far, 0);
      const fy = y0 + 4;
      const col = sleeveKind(a.top) === 'long' ? (far ? ctx.c.top.dark : ctx.c.top.base) : far ? ctx.c.skin.dark : ctx.c.skin.base;
      ctx.p.rect(x - 2 - len, fy, len, 3, col);
      ctx.p.hline(x - 2 - len, fy + 2, len, far ? ctx.c.skin.deep : ctx.c.skin.dark);
      ctx.p.rect(x - 4 - len, fy, 3, 3, far ? ctx.c.skin.dark : ctx.c.skin.base);
      return { hx: x - 3 - len, hy: fy + 1 };
    }
  }
}

// ───────────────────────────── Kopf & Gesicht ─────────────────────────────

function drawHead(ctx: Ctx): void {
  const { p, c, pose } = ctx;
  const s = c.skin;
  const by = pose.bob;
  if (pose.view === 'side') {
    const hx = SIDE_HEAD.x + pose.lean;
    const hy = SIDE_HEAD.y + by;
    p.roundRect(hx, hy, SIDE_HEAD.w, SIDE_HEAD.h, s.base, 3);
    p.hline(hx + 3, hy + SIDE_HEAD.h - 1, SIDE_HEAD.w - 6, s.dark);
    p.vline(hx + SIDE_HEAD.w - 1, hy + 4, 6, s.dark);
    // Nase & Kinn
    p.px(hx - 1, hy + 8, s.base);
    p.px(hx - 1, hy + 9, s.dark);
    // Ohr
    p.rect(hx + 8, hy + 6, 2, 3, s.dark);
    p.px(hx + 8, hy + 7, s.base);
    // Auge
    if (pose.eyes === 'closed') p.hline(hx + 1, hy + 7, 2, c.eye);
    else if (pose.eyes === 'happy') {
      p.px(hx + 1, hy + 6, c.eye);
      p.px(hx + 2, hy + 7, c.eye);
    } else {
      p.rect(hx + 2, hy + 6, 1, 2, c.eye);
      p.px(hx + 1, hy + 6, c.eye);
    }
    p.px(hx + 3, hy + 9, c.blush);
    p.px(hx + 4, hy + 9, c.blush);
    if (pose.mouth === 'open') p.px(hx, hy + 10, c.mouth);
    else p.px(hx + 1, hy + 10, c.mouth);
    return;
  }
  const hx = HEAD.x;
  const hy = HEAD.y + by;
  p.roundRect(hx, hy, HEAD.w, HEAD.h, s.base, 3);
  // Ohren
  p.rect(hx - 1, hy + 6, 1, 3, s.dark);
  p.rect(hx + HEAD.w, hy + 6, 1, 3, s.dark);
  if (pose.view === 'back') {
    p.hline(hx + 3, hy + HEAD.h - 1, HEAD.w - 6, s.dark);
    return;
  }
  // Kinn-Schatten und Wangen-Licht
  p.hline(hx + 3, hy + HEAD.h - 1, HEAD.w - 6, s.dark);
  p.vline(hx + HEAD.w - 1, hy + 4, 6, s.dark);
  p.px(hx + 2, hy + 4, s.light);
  // Augen (x 12 und 19)
  const ey = hy + 6;
  if (pose.eyes === 'closed') {
    p.hline(11, ey + 1, 2, c.eye);
    p.hline(19, ey + 1, 2, c.eye);
  } else if (pose.eyes === 'happy') {
    p.px(11, ey + 1, c.eye).px(12, ey, c.eye).px(13, ey + 1, c.eye);
    p.px(18, ey + 1, c.eye).px(19, ey, c.eye).px(20, ey + 1, c.eye);
  } else {
    p.rect(12, ey, 2, 2, c.eye);
    p.rect(18, ey, 2, 2, c.eye);
    p.px(12, ey, '#fbf7ee');
    p.px(18, ey, '#fbf7ee');
  }
  // Wangen
  p.hline(10, ey + 3, 2, c.blush);
  p.hline(20, ey + 3, 2, c.blush);
  // Mund
  if (pose.mouth === 'open') {
    p.rect(15, ey + 4, 2, 2, c.mouth);
  } else if (pose.mouth === 'smile') {
    p.hline(15, ey + 4, 2, c.mouthSoft);
  } else {
    p.px(15, ey + 4, c.mouthSoft);
  }
}

// ───────────────────────────── Haare ─────────────────────────────

/** Rechteck, nur oben abgerundet (Haaransatz ohne Lücken an den Seiten). */
function topRound(p: Px, x: number, y: number, w: number, h: number, col: string, r = 3): void {
  for (let i = 0; i < h; i++) {
    const inset = i < r ? r - i : 0;
    p.hline(x + inset, y + i, w - inset * 2, col);
  }
}

/** Haare hinter Kopf & Körper (lange Haare, Zopf, Dutt-Ansatz). */
function drawHairBack(ctx: Ctx): void {
  const { p, a, c, pose } = ctx;
  const h = c.hair;
  const by = pose.bob;
  const st = a.hairStyle;
  if (pose.view === 'front') {
    if (st === 'long') {
      p.roundRect(7, 9 + by, 18, 19, h.dark, 2);
      p.vline(8, 14 + by, 12, h.base);
      p.vline(23, 14 + by, 12, h.base);
    } else if (st === 'curly') {
      p.roundRect(6, 9 + by, 20, 12, h.dark, 3);
    } else if (st === 'ponytail') {
      p.rect(22, 13 + by, 3, 7, h.dark);
      p.px(23, 20 + by, h.dark);
    }
  } else if (pose.view === 'side') {
    const lx = pose.lean;
    if (st === 'long') {
      p.rect(17 + lx, 10 + by, 7, 18, h.dark);
      p.vline(18 + lx, 14 + by, 12, h.base);
    } else if (st === 'ponytail') {
      p.rect(22 + lx, 10 + by, 3, 3, h.base);
      p.rect(23 + lx, 12 + by, 3, 8, h.base);
      p.vline(25 + lx, 13 + by, 6, h.dark);
      p.rect(24 + lx, 20 + by, 2, 2, h.dark);
      p.rect(22 + lx, 11 + by, 1, 2, c.acc.base);
    } else if (st === 'bun') {
      p.circle(23 + lx, 9 + by, 3, h.base);
      p.px(22 + lx, 7 + by, h.light);
    }
  }
}

function drawHairFront(ctx: Ctx): void {
  const { p, a, c, pose } = ctx;
  const h = c.hair;
  const by = pose.bob;
  const st = a.hairStyle;
  if (st === 'bald') {
    if (pose.view !== 'side') p.hline(12, 9 + by, 3, c.skin.light);
    else p.hline(13 + pose.lean, 9 + by, 3, c.skin.light);
    return;
  }

  if (pose.view === 'front') {
    const y = by;
    if (st === 'buzz') {
      topRound(p, 9, 7 + y, 14, 5, h.base);
      p.hline(10, 11 + y, 12, mix(h.base, c.skin.base, 0.5));
      p.hline(11, 8 + y, 4, h.light);
      return;
    }
    if (st === 'curly') {
      for (const [cx, cy, r] of [
        [9, 10, 3],
        [13, 7, 3],
        [18, 7, 3],
        [22, 10, 3],
        [16, 6, 3],
        [8, 15, 2],
        [23, 15, 2],
      ] as const)
        p.circle(cx, cy + y, r, h.base);
      p.rect(10, 8 + y, 12, 5, h.base);
      p.px(11, 13 + y, h.base).px(14, 13 + y, h.base).px(17, 13 + y, h.base).px(20, 13 + y, h.base);
      p.px(12, 6 + y, h.light).px(17, 5 + y, h.light).px(18, 6 + y, h.light).px(8, 9 + y, h.light);
      p.px(21, 12 + y, h.dark).px(10, 12 + y, h.dark);
      return;
    }
    // Grundkappe
    topRound(p, 8, 6 + y, 16, 7, h.base);
    p.hline(11, 7 + y, 5, h.light);
    p.hline(10, 8 + y, 2, h.light);
    if (st === 'short' || st === 'messy' || st === 'ponytail' || st === 'bun') {
      // Seiten
      p.rect(8, 12 + y, 2, 3, h.base);
      p.rect(22, 12 + y, 2, 3, h.base);
      p.px(22, 14 + y, h.dark);
      // Pony
      if (st === 'short') {
        p.hline(10, 13 + y, 4, h.base).px(10, 14 + y, h.base);
        p.hline(18, 13 + y, 4, h.base).px(21, 14 + y, h.base);
        p.hline(14, 13 + y, 4, h.dark);
      } else if (st === 'messy') {
        p.hline(10, 13 + y, 12, h.base);
        p.px(11, 14 + y, h.base).px(15, 14 + y, h.base).px(19, 14 + y, h.base);
        p.px(9, 5 + y, h.base).px(12, 4 + y, h.base).px(12, 5 + y, h.base).px(16, 4 + y, h.base).px(16, 5 + y, h.base);
        p.px(20, 5 + y, h.base).px(23, 6 + y, h.base).px(13, 5 + y, h.light);
        p.px(14, 14 + y, h.dark).px(18, 14 + y, h.dark);
      } else {
        // zurückgekämmt mit Seitenscheitel
        p.hline(10, 13 + y, 3, h.base);
        p.hline(13, 12 + y, 8, h.base);
        p.px(19, 13 + y, h.dark).px(20, 13 + y, h.base).px(21, 13 + y, h.base);
      }
      if (st === 'bun') {
        p.circle(16, 5 + y, 3, h.base);
        p.hline(14, 3 + y, 3, h.light);
      }
      if (st === 'ponytail') {
        p.rect(21, 8 + y, 2, 2, c.acc.base);
      }
    } else if (st === 'long') {
      p.rect(8, 12 + y, 3, 9, h.base);
      p.rect(21, 12 + y, 3, 9, h.base);
      p.vline(10, 13 + y, 6, h.dark);
      p.vline(21, 13 + y, 6, h.dark);
      p.hline(11, 13 + y, 3, h.base);
      p.hline(14, 12 + y, 7, h.base);
      p.px(17, 13 + y, h.base).px(18, 13 + y, h.base);
    }
    return;
  }

  if (pose.view === 'back') {
    const y = by;
    if (st === 'buzz') {
      p.roundRect(9, 7 + y, 14, 12, h.base, 3);
      p.hline(9, 17 + y, 14, mix(h.base, c.skin.base, 0.5));
      p.rect(9, 18 + y, 14, 1, c.skin.dark);
      return;
    }
    if (st === 'curly') {
      for (const [cx, cy, r] of [
        [10, 10, 4],
        [21, 10, 4],
        [15, 7, 4],
        [12, 15, 4],
        [19, 15, 4],
        [16, 13, 4],
      ] as const)
        p.circle(cx, cy + y, r, h.base);
      p.px(13, 6 + y, h.light).px(17, 5 + y, h.light).px(9, 9 + y, h.light).px(15, 17 + y, h.dark).px(20, 17 + y, h.dark);
      return;
    }
    p.roundRect(8, 6 + y, 16, 14, h.base, 3);
    p.hline(11, 7 + y, 6, h.light);
    p.vline(22, 9 + y, 9, h.dark);
    if (st === 'long') {
      p.rect(8, 18 + y, 16, 9, h.base);
      p.vline(12, 12 + y, 14, h.dark);
      p.vline(19, 12 + y, 14, h.dark);
      p.hline(9, 26 + y, 14, h.dark);
    } else if (st === 'ponytail') {
      p.rect(14, 10 + y, 4, 2, c.acc.base);
      p.rect(14, 12 + y, 4, 10, h.base);
      p.vline(17, 12 + y, 10, h.dark);
      p.rect(15, 22 + y, 2, 2, h.dark);
    } else if (st === 'bun') {
      p.circle(16, 6 + y, 3, h.base);
      p.hline(14, 4 + y, 3, h.light);
      p.hline(14, 9 + y, 4, c.acc.base);
    } else if (st === 'messy') {
      p.px(9, 5 + y, h.base).px(13, 4 + y, h.base).px(13, 5 + y, h.base).px(18, 4 + y, h.base).px(18, 5 + y, h.base).px(22, 5 + y, h.base);
      p.px(10, 19 + y, h.base).px(15, 20 + y, h.base).px(20, 19 + y, h.base);
    } else {
      // short: Nacken
      p.hline(10, 19 + y, 12, h.dark);
    }
    return;
  }

  // Seitenansicht (Blick nach links)
  const y = by;
  const x = pose.lean;
  if (st === 'buzz') {
    p.roundRect(10 + x, 7 + y, 13, 6, h.base, 3);
    p.rect(17 + x, 10 + y, 6, 5, h.base);
    p.hline(11 + x, 12 + y, 6, mix(h.base, c.skin.base, 0.5));
    return;
  }
  if (st === 'curly') {
    for (const [cx, cy, r] of [
      [12, 8, 3],
      [17, 7, 4],
      [21, 10, 4],
      [21, 15, 3],
      [11, 11, 2],
    ] as const)
      p.circle(cx + x, cy + y, r, h.base);
    p.px(15 + x, 4 + y, h.light).px(12 + x, 6 + y, h.light).px(22 + x, 17 + y, h.dark);
    return;
  }
  topRound(p, 9 + x, 6 + y, 15, 7, h.base);
  p.rect(17 + x, 10 + y, 7, 7, h.base);
  p.hline(12 + x, 7 + y, 5, h.light);
  p.vline(23 + x, 10 + y, 6, h.dark);
  if (st === 'short') {
    p.rect(10 + x, 12 + y, 3, 1, h.base);
    p.px(10 + x, 13 + y, h.base);
    p.hline(18 + x, 17 + y, 4, h.dark);
  } else if (st === 'messy') {
    p.rect(9 + x, 12 + y, 4, 2, h.base);
    p.px(11 + x, 4 + y, h.base).px(11 + x, 5 + y, h.base).px(15 + x, 4 + y, h.base).px(15 + x, 5 + y, h.base).px(19 + x, 5 + y, h.base).px(23 + x, 6 + y, h.base);
    p.px(24 + x, 12 + y, h.base).px(24 + x, 15 + y, h.base);
  } else if (st === 'long') {
    p.rect(9 + x, 12 + y, 3, 2, h.base);
    p.rect(17 + x, 16 + y, 7, 5, h.base);
    p.rect(16 + x, 12 + y, 3, 10, h.base);
    p.vline(18 + x, 13 + y, 8, h.dark);
  } else if (st === 'ponytail' || st === 'bun') {
    p.rect(9 + x, 12 + y, 3, 1, h.base);
  }
}

// ───────────────────────────── Accessoires ─────────────────────────────

function drawAccessory(ctx: Ctx): void {
  const { p, a, c, pose } = ctx;
  const t = c.acc;
  const y = pose.bob;
  const x = pose.view === 'side' ? pose.lean : 0;
  switch (a.accessory) {
    case 'cap': {
      // Haare unter/über der Kappe entfernen – die Kappe drückt die Frisur flach
      p.clear(0, 0, 32, 11 + y);
      if (pose.view === 'front') {
        p.roundRect(8, 5 + y, 16, 7, t.base, 3);
        p.hline(11, 6 + y, 5, t.light);
        p.rect(15, 5 + y, 2, 1, t.dark);
        p.rect(8, 11 + y, 16, 2, t.dark);
        p.hline(9, 12 + y, 14, t.deep);
        p.rect(14, 8 + y, 4, 2, mix(t.base, '#fbf7ee', 0.7));
      } else if (pose.view === 'back') {
        p.roundRect(8, 5 + y, 16, 8, t.base, 3);
        p.hline(11, 6 + y, 5, t.light);
        p.rect(13, 11 + y, 6, 2, t.dark);
        p.hline(14, 12 + y, 4, mix(t.base, '#fbf7ee', 0.5));
      } else {
        p.roundRect(10 + x, 5 + y, 14, 7, t.base, 3);
        p.hline(13 + x, 6 + y, 5, t.light);
        p.rect(5 + x, 11 + y, 7, 2, t.dark);
        p.hline(5 + x, 12 + y, 6, t.deep);
        p.rect(20 + x, 10 + y, 4, 2, t.dark);
      }
      break;
    }
    case 'headband': {
      if (pose.view === 'side') {
        p.hline(10 + x, 10 + y, 14, t.base);
        p.hline(10 + x, 11 + y, 14, t.dark);
        p.rect(23 + x, 11 + y, 2, 3, t.base);
      } else {
        p.hline(8, 10 + y, 16, t.base);
        p.hline(8, 11 + y, 16, t.dark);
        p.hline(10, 10 + y, 3, t.light);
        if (pose.view === 'back') p.rect(15, 11 + y, 2, 4, t.base);
      }
      break;
    }
    case 'glasses': {
      const frame = shadow(t.base, 0.1);
      const glass = 'rgba(210,235,250,0.55)';
      if (pose.view === 'front') {
        const ey = 13 + y;
        p.outline(10, ey, 5, 4, frame).outline(17, ey, 5, 4, frame);
        p.hline(15, ey + 1, 2, frame);
        p.rect(11, ey + 1, 3, 2, glass).rect(18, ey + 1, 3, 2, glass);
        p.px(12, ey + 1, c.eye).px(13, ey + 1, c.eye).px(18, ey + 1, c.eye).px(19, ey + 1, c.eye);
        p.px(11, ey + 1, '#fbf7ee').px(18, ey + 1, '#fbf7ee');
        p.px(9, ey + 1, frame).px(22, ey + 1, frame);
      } else if (pose.view === 'side') {
        const ey = 13 + y;
        p.outline(9 + x, ey, 4, 4, frame);
        p.rect(10 + x, ey + 1, 2, 2, glass);
        p.px(11 + x, ey + 1, c.eye).px(12 + x, ey + 1, c.eye);
        p.hline(13 + x, ey + 1, 6, frame);
      }
      break;
    }
    case 'sunglasses': {
      const frame = shadow(t.base, 0.25);
      const lens = '#2b2433';
      const glint = '#8fb8e8';
      if (pose.view === 'front') {
        const ey = 13 + y;
        p.rect(10, ey, 5, 3, lens).rect(17, ey, 5, 3, lens);
        p.hline(10, ey, 5, frame).hline(17, ey, 5, frame);
        p.hline(15, ey, 2, frame);
        p.px(9, ey, frame).px(22, ey, frame);
        p.px(11, ey + 1, glint).px(18, ey + 1, glint);
      } else if (pose.view === 'side') {
        const ey = 13 + y;
        p.rect(9 + x, ey, 4, 3, lens);
        p.hline(9 + x, ey, 4, frame);
        p.hline(13 + x, ey, 6, frame);
        p.px(10 + x, ey + 1, glint);
      } else {
        // Rückansicht: nur die Bügelenden hinter den Ohren
        p.px(8, 13 + y, frame).px(23, 13 + y, frame);
      }
      break;
    }
    case 'headphones': {
      const band = t.dark;
      if (pose.view === 'side') {
        p.hline(13 + x, 4 + y, 7, band);
        p.px(12 + x, 5 + y, band).px(20 + x, 5 + y, band);
        p.vline(20 + x, 6 + y, 6, band);
        p.roundRect(17 + x, 11 + y, 5, 7, t.base, 1);
        p.vline(17 + x, 12 + y, 5, t.light);
        p.rect(18 + x, 13 + y, 3, 3, t.dark);
      } else {
        p.hline(11, 4 + y, 10, band);
        p.px(10, 5 + y, band).px(21, 5 + y, band);
        p.vline(9, 6 + y, 6, band).vline(22, 6 + y, 6, band);
        p.roundRect(6, 11 + y, 4, 7, t.base, 1).roundRect(22, 11 + y, 4, 7, t.base, 1);
        p.vline(6, 12 + y, 5, t.light).vline(25, 12 + y, 5, t.dark);
        p.hline(12, 4 + y, 4, t.light);
      }
      break;
    }
    case 'bandana': {
      const dots = mix(t.base, '#fbf7ee', 0.8);
      if (pose.view === 'side') {
        p.rect(10 + x, 8 + y, 14, 4, t.base);
        p.hline(10 + x, 11 + y, 14, t.dark);
        p.px(13 + x, 9 + y, dots).px(17 + x, 10 + y, dots).px(21 + x, 9 + y, dots);
        p.rect(23 + x, 11 + y, 2, 3, t.base).rect(24 + x, 13 + y, 2, 3, t.dark);
      } else {
        topRound(p, 8, 6 + y, 16, 6, t.base, 3);
        p.hline(8, 11 + y, 16, t.dark);
        p.hline(11, 7 + y, 4, t.light);
        p.px(11, 9 + y, dots).px(15, 8 + y, dots).px(19, 9 + y, dots).px(13, 10 + y, dots).px(21, 10 + y, dots).px(17, 10 + y, dots);
        if (pose.view === 'back') {
          // Knoten mit zwei Zipfeln
          p.rect(15, 11 + y, 2, 2, t.dark);
          p.px(14, 13 + y, t.base).px(13, 14 + y, t.base).px(13, 15 + y, t.dark);
          p.px(17, 13 + y, t.base).px(18, 14 + y, t.base).px(18, 15 + y, t.dark);
        }
      }
      break;
    }
    case 'chef_hat': {
      const W = '#fbf7ee';
      const WD = '#e2dccb';
      p.clear(0, 0, 32, 8 + y);
      if (pose.view === 'side') {
        p.rect(10 + x, 8 + y, 13, 3, WD);
        p.hline(10 + x, 8 + y, 13, W);
        p.rect(11 + x, 2 + y, 11, 7, W);
        p.circle(13 + x, 2 + y, 3, W).circle(19 + x, 2 + y, 3, W);
        p.vline(21 + x, 2 + y, 6, WD);
        p.px(14 + x, 0 + y, WD).px(17 + x, 4 + y, WD);
      } else {
        p.rect(9, 8 + y, 14, 3, WD);
        p.hline(9, 8 + y, 14, W);
        p.rect(10, 1 + y, 12, 8, W);
        p.circle(12, 2 + y, 3, W).circle(16, 1 + y, 3, W).circle(20, 2 + y, 3, W);
        p.vline(21, 2 + y, 6, WD);
        p.px(14, 4 + y, WD).px(18, 3 + y, WD).px(12, 6 + y, WD);
      }
      break;
    }
    case 'medal': {
      const gold = GOLD_TONES;
      const rib = t.base;
      const ty = TORSO_TOP + y;
      if (pose.view === 'front') {
        p.line(13, ty, 15, ty + 4, rib).line(19, ty, 17, ty + 4, rib);
        p.line(14, ty, 16, ty + 4, t.dark);
        p.circle(16, ty + 6, 2, gold.base);
        p.px(15, ty + 5, gold.light).px(17, ty + 7, gold.dark).px(16, ty + 6, gold.light);
      } else if (pose.view === 'back') {
        p.hline(13, ty, 6, rib);
      } else {
        p.line(16 + x, ty, 13 + x, ty + 4, rib);
        p.circle(13 + x, ty + 6, 2, gold.base);
        p.px(12 + x, ty + 5, gold.light);
      }
      break;
    }
    case 'laurel': {
      const g = GOLD_TONES;
      const leaf = (lx: number, ly: number, dir: 1 | -1) => {
        p.px(lx, ly, g.base).px(lx + dir, ly - 1, g.light).px(lx + dir, ly, g.dark);
      };
      if (pose.view === 'front') {
        for (const [lx, ly] of [
          [8, 12],
          [8, 10],
          [9, 8],
          [11, 7],
        ] as const)
          leaf(lx, ly + y, 1);
        for (const [lx, ly] of [
          [23, 12],
          [23, 10],
          [22, 8],
          [20, 7],
        ] as const)
          leaf(lx, ly + y, -1);
        p.px(9, 13 + y, g.dark).px(22, 13 + y, g.dark);
      } else if (pose.view === 'back') {
        p.hline(9, 11 + y, 14, g.dark);
        for (let lx = 9; lx < 23; lx += 3) leaf(lx, 10 + y, 1);
        p.rect(15, 12 + y, 2, 3, '#d0573f');
      } else {
        for (let lx = 10; lx < 23; lx += 3) leaf(lx + x, 10 + y - (lx > 16 ? 1 : 0), 1);
        p.hline(11 + x, 11 + y, 11, g.dark);
      }
      break;
    }
    default:
      break;
  }
}

// ───────────────────────────── Gegenstände ─────────────────────────────

function drawDumbbell(p: Px, cx: number, cy: number): void {
  p.rect(cx - 3, cy, 7, 1, PAL.metalDark);
  p.rect(cx - 4, cy - 1, 2, 3, PAL.rubber);
  p.rect(cx + 3, cy - 1, 2, 3, PAL.rubber);
  p.px(cx - 4, cy - 1, PAL.rubberLight).px(cx + 3, cy - 1, PAL.rubberLight);
}

function drawFood(p: Px, cx: number, cy: number): void {
  p.rect(cx - 1, cy - 2, 3, 3, PAL.red);
  p.px(cx - 1, cy - 2, shade(PAL.red, 0.3));
  p.px(cx, cy - 3, PAL.leafDark);
}

function drawZzz(p: Px, i: number): void {
  const col = '#fbf7ee';
  if (i === 0) {
    p.hline(25, 3, 3, col).px(26, 4, col).hline(25, 5, 3, col);
  } else {
    p.hline(26, 0, 4, col).px(28, 1, col).px(27, 2, col).hline(26, 3, 4, col);
    p.hline(23, 5, 3, col).px(24, 6, col).hline(23, 7, 3, col);
  }
}

// ───────────────────────────── Kontur ─────────────────────────────

const OUTLINE = hexToRgb(PAL.outline);

/** Setzt um jede Silhouette eine 1-px-Kontur in einer abgedunkelten Variante der Nachbarfarbe. */
function applyOutline(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const out = new Uint8ClampedArray(d);
  const alphaAt = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] > 40) continue;
      let ni = -1;
      for (const [dx, dy] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        if (alphaAt(x + dx, y + dy) > 40) {
          ni = ((y + dy) * w + (x + dx)) * 4;
          break;
        }
      }
      if (ni < 0) continue;
      const t = 0.72;
      out[i] = d[ni] + (OUTLINE[0] - d[ni]) * t;
      out[i + 1] = d[ni + 1] + (OUTLINE[1] - d[ni + 1]) * t;
      out[i + 2] = d[ni + 2] + (OUTLINE[2] - d[ni + 2]) * t;
      out[i + 3] = 255;
    }
  }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
}

// ───────────────────────────── Zusammensetzen ─────────────────────────────

function composeFrame(a: Appearance, c: CharColors, pose: Pose): HTMLCanvasElement {
  const canvas = createCanvas(CHAR_FRAME_W, CHAR_FRAME_H);
  const p = new Px(canvas.getContext('2d')!);
  const ctx: Ctx = { p, a, c, pose };

  drawHairBack(ctx);

  if (pose.view === 'side') {
    // Ferner Arm hinter dem Körper
    drawSideArm(ctx, pose.armL, true);
    drawLegsAndBottoms(ctx);
    drawTorso(ctx);
    const hand = drawSideArm(ctx, pose.armR, false);
    drawHead(ctx);
    drawHairFront(ctx);
    drawAccessory(ctx);
    if (pose.item === 'food') drawFood(p, hand.hx, hand.hy);
  } else {
    drawLegsAndBottoms(ctx);
    drawTorso(ctx);
    const left = drawFrontArm(ctx, pose.view === 'back' ? pose.armR : pose.armL, true);
    const right = drawFrontArm(ctx, pose.view === 'back' ? pose.armL : pose.armR, false);
    drawHead(ctx);
    drawHairFront(ctx);
    drawAccessory(ctx);
    if (pose.item === 'dumbbell') {
      drawDumbbell(p, left.hx, left.hy);
      drawDumbbell(p, right.hx, right.hy);
    }
    if (pose.item === 'food') drawFood(p, right.hx, right.hy + 1);
  }
  if (pose.zzz !== undefined) drawZzz(p, pose.zzz);
  applyOutline(canvas);
  return canvas;
}

function mirror(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = createCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

/** Zeichnet einen einzelnen Frame an die Position des Pinsels. */
export function drawCharacterFrame(p: Px, a: Appearance, anim: CharAnim, dir: Facing | null, i: number): void {
  const colors = colorsFor(a);
  const pose = poseFor(anim, dir, i);
  let frame = composeFrame(a, colors, pose);
  if (dir === 'right') frame = mirror(frame);
  p.ctx.drawImage(frame, Math.round(p.ox), Math.round(p.oy));
}

/** Erzeugt das komplette Spritesheet für ein Aussehen (Layout laut characterSpec). */
export function drawCharacterSheet(a: Appearance): HTMLCanvasElement {
  const c = createCanvas(CHAR_SHEET_COLS * CHAR_FRAME_W, CHAR_SHEET_ROWS * CHAR_FRAME_H);
  const ctx = c.getContext('2d')!;
  for (const f of charFrameLayout()) {
    const parts = f.name.split('_');
    const anim = parts[0] as CharAnim;
    const dir = parts.length === 3 ? (parts[1] as Facing) : null;
    const i = Number(parts[parts.length - 1]);
    drawCharacterFrame(new Px(ctx, f.col * CHAR_FRAME_W, f.row * CHAR_FRAME_H), a, anim, dir, i);
  }
  return c;
}
