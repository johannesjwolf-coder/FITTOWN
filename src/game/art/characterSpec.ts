/**
 * Format der Charakter-Spritesheets. Ein Sheet wird pro Aussehen aus Layern (Körper, Haut, Kleidung, Haare,
 * Accessoire) zusammengesetzt. Frames heissen `${anim}_${dir}_${i}` (richtungsabhängig) bzw. `${anim}_${i}`.
 */
import type { Facing } from '../../types/game';

export const CHAR_FRAME_W = 32;
export const CHAR_FRAME_H = 48;
/** Fusspunkt (Pixel von oben) – dort steht die Figur auf dem Boden. */
export const CHAR_FOOT_Y = 45;

export const CHAR_DIRS: Facing[] = ['down', 'left', 'right', 'up'];

export interface CharAnimSpec {
  key: CharAnim;
  directional: boolean;
  frames: number;
  frameRate: number;
  repeat: number;
}

export type CharAnim = 'idle' | 'walk' | 'run' | 'train' | 'eat' | 'sleep' | 'interact';

export const CHAR_ANIMS: CharAnimSpec[] = [
  { key: 'idle', directional: true, frames: 2, frameRate: 2, repeat: -1 },
  { key: 'walk', directional: true, frames: 4, frameRate: 8, repeat: -1 },
  { key: 'run', directional: true, frames: 4, frameRate: 12, repeat: -1 },
  /** Trainieren: Blick nach unten, Kurzhanteln heben (4 Phasen). */
  { key: 'train', directional: false, frames: 4, frameRate: 5, repeat: -1 },
  /** Essen: Hand zum Mund (vorbereitet). */
  { key: 'eat', directional: false, frames: 2, frameRate: 3, repeat: -1 },
  /** Schlafen: Augen zu, leichtes Atmen (vorbereitet). */
  { key: 'sleep', directional: false, frames: 2, frameRate: 1, repeat: -1 },
  /** Interagieren: Arm ausstrecken (vorbereitet). */
  { key: 'interact', directional: true, frames: 2, frameRate: 6, repeat: 0 },
];

export const charFrameName = (anim: CharAnim, dir: Facing | null, i: number) => (dir ? `${anim}_${dir}_${i}` : `${anim}_${i}`);

/** Liste aller Framenamen in Sheet-Reihenfolge (Zeile = Animation × Richtung). */
export function charFrameLayout(): { name: string; col: number; row: number }[] {
  const out: { name: string; col: number; row: number }[] = [];
  let row = 0;
  for (const a of CHAR_ANIMS) {
    const dirs = a.directional ? CHAR_DIRS : [null];
    for (const d of dirs) {
      for (let i = 0; i < a.frames; i++) out.push({ name: charFrameName(a.key, d, i), col: i, row });
      row++;
    }
  }
  return out;
}

export const CHAR_SHEET_COLS = Math.max(...CHAR_ANIMS.map((a) => a.frames));
export const CHAR_SHEET_ROWS = CHAR_ANIMS.reduce((n, a) => n + (a.directional ? CHAR_DIRS.length : 1), 0);
