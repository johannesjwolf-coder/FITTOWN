/**
 * Bedürfnisse (Energie, Sättigung, Regeneration, Wohlbefinden) – Wertebereich 0–100.
 */
import { NEEDS_CONFIG } from '../config/balancing';
import type { NeedId, Needs, NeedsDelta } from '../types/game';
import { clamp } from '../utils/math';

export const NEED_IDS: NeedId[] = ['energy', 'satiety', 'regeneration', 'wellbeing'];

export const NEED_LABELS: Record<NeedId, string> = {
  energy: 'Energie',
  satiety: 'Sättigung',
  regeneration: 'Regeneration',
  wellbeing: 'Wohlbefinden',
};

export function applyNeedsDelta(needs: Needs, delta: NeedsDelta, scale = 1): Needs {
  const out = { ...needs };
  for (const id of NEED_IDS) {
    const d = delta[id];
    if (d) out[id] = clamp(Math.round((out[id] + d * scale) * 100) / 100, 0, 100);
  }
  return out;
}

export function scaleDelta(delta: NeedsDelta, factor: number): NeedsDelta {
  const out: NeedsDelta = {};
  for (const id of NEED_IDS) if (delta[id] !== undefined) out[id] = Math.round((delta[id] ?? 0) * factor);
  return out;
}

/** XP-Multiplikator aus Bedürfnissen plus erklärende Hinweise. */
export function needsXpMultiplier(needs: Needs): { multiplier: number; notes: string[] } {
  let m = 1;
  const notes: string[] = [];
  if (needs.satiety < NEEDS_CONFIG.hungryThreshold) {
    m *= NEEDS_CONFIG.hungryXpMultiplier;
    notes.push('Hungrig: −25 % XP');
  }
  if (needs.wellbeing >= NEEDS_CONFIG.happyThreshold) {
    m *= NEEDS_CONFIG.happyXpMultiplier;
    notes.push('Gute Laune: +10 % XP');
  } else if (needs.wellbeing < NEEDS_CONFIG.sadThreshold) {
    m *= NEEDS_CONFIG.sadXpMultiplier;
    notes.push('Niedergeschlagen: −10 % XP');
  }
  return { multiplier: m, notes };
}

/** Kurzer Statustext für die UI. */
export function needMood(id: NeedId, value: number): 'good' | 'ok' | 'low' {
  if (value >= 60) return 'good';
  if (value >= (id === 'regeneration' ? 25 : 20)) return 'ok';
  return 'low';
}
