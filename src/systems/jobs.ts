/**
 * Bezahlte Aufgaben. v0.1: Schicht "Regale einräumen" im Supermarkt.
 */
import { JOB_CONFIG } from '../config/balancing';
import type { GameEvent, GameState, Result } from '../types/game';
import { applyNeedsDelta } from './needs';
import { addPlayerXp } from './progression';
import { advanceTime } from './time';
import { formatClock } from '../utils/format';

const SHIFT = JOB_CONFIG.shelfShift;

export function canStartShift(state: GameState): { ok: true } | { ok: false; error: string } {
  const m = state.time.minutes;
  if (m < SHIFT.openFrom || m >= SHIFT.openUntil)
    return { ok: false, error: `Schichten gibt es nur zwischen ${formatClock(SHIFT.openFrom)} und ${formatClock(SHIFT.openUntil)} Uhr.` };
  if (state.daily.shiftsDone >= SHIFT.maxPerDay) return { ok: false, error: 'Du hast heute schon genug gearbeitet. Komm morgen wieder!' };
  if (state.needs.energy < SHIFT.minEnergy) return { ok: false, error: 'Du bist zu erschöpft für eine Schicht.' };
  return { ok: true };
}

export function shiftPay(correct: number, total: number): number {
  const ratio = total > 0 ? Math.max(0, Math.min(1, correct / total)) : 0;
  return Math.round(SHIFT.basePay * (0.5 + 0.5 * ratio)) + correct * SHIFT.payPerCorrect + (ratio === 1 ? SHIFT.perfectBonus : 0);
}

export function completeShift(state: GameState, correct: number, total: number): Result {
  const check = canStartShift(state);
  if (!check.ok) return check;
  const c = Math.max(0, Math.min(total, Math.floor(correct)));
  const pay = shiftPay(c, total);
  let next = advanceTime(state, SHIFT.minutes);
  next = {
    ...next,
    needs: applyNeedsDelta(next.needs, SHIFT.effects),
    player: { ...next.player, coins: next.player.coins + pay },
    daily: { ...next.daily, shiftsDone: next.daily.shiftsDone + 1 },
  };
  next = addPlayerXp(next, SHIFT.xp).state;
  const events: GameEvent[] = [
    { type: 'shift_completed', pay, perfect: total > 0 && c === total },
    { type: 'coins_earned', amount: pay },
  ];
  return { ok: true, state: next, events, message: `Schicht beendet: ${c}/${total} richtig einsortiert. Lohn: ${pay} Coins` };
}
