/**
 * NPC-Begegnungen: Kennenlernen, Gesprächszähler, Dialogauswahl.
 */
import { NPC_MAP } from '../data/npcs';
import type { GameEvent, GameState, NpcDef, NpcState, Result } from '../types/game';

export const emptyNpcState = (): NpcState => ({ met: false, talks: 0, friendship: 0, lastTalkDay: 0 });

export function talkToNpc(state: GameState, npcId: string): Result {
  const def = NPC_MAP[npcId];
  if (!def) return { ok: false, error: 'Unbekannte Person.' };
  const cur = state.npcs[npcId] ?? emptyNpcState();
  const firstToday = cur.lastTalkDay !== state.time.day;
  const next: NpcState = {
    met: true,
    talks: cur.talks + 1,
    friendship: Math.min(100, cur.friendship + (firstToday ? 2 : 0)),
    lastTalkDay: state.time.day,
  };
  const events: GameEvent[] = firstToday ? [{ type: 'npc_talked', npcId, firstTime: !cur.met }] : [];
  return { ok: true, state: { ...state, npcs: { ...state.npcs, [npcId]: next } }, events };
}

/** Wählt die Dialogzeile: Begrüssung beim ersten Treffen, danach rotierend und tageszeitabhängig. */
export function pickDialogue(def: NpcDef, npc: NpcState | undefined, minutes: number): string {
  if (!npc || !npc.met) return def.greeting;
  const hour = Math.floor(minutes / 60);
  const pool = def.lines.filter((l) => !l.hours || (hour >= l.hours[0] && hour <= l.hours[1]));
  const timed = pool.filter((l) => l.hours);
  if (timed.length && npc.talks % 3 === 0) return timed[npc.talks % timed.length].text;
  const list = pool.length ? pool : def.lines;
  return list[npc.talks % list.length].text;
}
