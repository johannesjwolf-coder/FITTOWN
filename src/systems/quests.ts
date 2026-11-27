/**
 * Quest-System: Fortschritt über Spielereignisse, einmalige Belohnungen, tägliche Quests.
 */
import { DAILY_QUEST_MAP, DAILY_QUEST_TEMPLATES, DAILY_QUESTS_PER_DAY, QUEST_MAP, QUESTS } from '../data/quests';
import type { DailyQuestState, GameEvent, GameState, QuestDef, QuestObjective, QuestReward, QuestState, Result } from '../types/game';
import { seededRandom } from '../utils/math';
import { addAll, canAddAll } from './inventory';
import { addPlayerXp } from './progression';
import { getItem } from '../data/items';

export function initQuests(): Record<string, QuestState> {
  return Object.fromEntries(
    QUESTS.map((q) => [q.id, { status: q.requires?.length ? 'locked' : 'active', progress: q.objectives.map(() => 0) } satisfies QuestState]),
  );
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministische Auswahl täglicher Quests pro Spieltag. */
export function generateDailyQuests(day: number, seed: string): DailyQuestState[] {
  const rand = seededRandom(hashSeed(seed) + day * 7919);
  const pool = [...DAILY_QUEST_TEMPLATES];
  const out: DailyQuestState[] = [];
  while (out.length < DAILY_QUESTS_PER_DAY && pool.length) {
    const idx = Math.floor(rand() * pool.length);
    const t = pool.splice(idx, 1)[0];
    out.push({ templateId: t.id, status: 'active', progress: 0 });
  }
  return out;
}

/** Menge, um die ein Ereignis den Fortschritt erhöht. */
export function eventAmount(e: GameEvent): number {
  if (e.type === 'item_bought') return e.qty;
  if (e.type === 'coins_earned') return e.amount;
  return 1;
}

function matchesFilter(e: GameEvent, filter?: Record<string, string | boolean>): boolean {
  if (!filter) return true;
  const rec = e as unknown as Record<string, unknown>;
  return Object.entries(filter).every(([k, v]) => rec[k] === v);
}

export function objectiveTarget(o: QuestObjective): number {
  if (o.kind === 'level') return o.level;
  return o.count;
}

/** Aktueller Wert eines zustandsbasierten Ziels (Level, Bekanntschaften). */
function stateValue(state: GameState, o: QuestObjective): number | null {
  if (o.kind === 'level') return state.player.level;
  if (o.kind === 'uniqueNpcs') return Object.values(state.npcs).filter((n) => n.met).length;
  return null;
}

function isQuestDone(def: QuestDef, q: QuestState): boolean {
  return def.objectives.every((o, i) => q.progress[i] >= objectiveTarget(o));
}

/**
 * Wendet Ereignisse auf alle aktiven Quests an, aktualisiert zustandsbasierte Ziele
 * und schaltet Folgequests frei. Idempotent für zustandsbasierte Ziele.
 */
export function applyQuestEvents(state: GameState, events: GameEvent[]): GameState {
  const quests: Record<string, QuestState> = { ...state.quests };
  for (const def of QUESTS) {
    const cur = quests[def.id];
    if (!cur || cur.status !== 'active') continue;
    const progress = [...cur.progress];
    def.objectives.forEach((o, i) => {
      const sv = stateValue(state, o);
      if (sv !== null) progress[i] = Math.min(objectiveTarget(o), sv);
      else if (o.kind === 'event')
        for (const e of events) if (e.type === o.event && matchesFilter(e, o.filter)) progress[i] = Math.min(o.count, progress[i] + eventAmount(e));
    });
    const next: QuestState = { status: cur.status, progress };
    if (isQuestDone(def, next)) next.status = 'completed';
    quests[def.id] = next;
  }
  // Freischaltungen
  for (const def of QUESTS) {
    const cur = quests[def.id];
    if (cur?.status === 'locked' && def.requires?.every((r) => ['completed', 'claimed'].includes(quests[r]?.status ?? ''))) {
      quests[def.id] = { ...cur, status: 'active' };
    }
  }
  // Tägliche Quests
  const daily = state.dailyQuests.quests.map((dq) => {
    if (dq.status !== 'active') return dq;
    const t = DAILY_QUEST_MAP[dq.templateId];
    if (!t) return dq;
    let p = dq.progress;
    for (const e of events) if (e.type === t.objective.event && matchesFilter(e, t.objective.filter)) p = Math.min(t.objective.count, p + eventAmount(e));
    return { ...dq, progress: p, status: p >= t.objective.count ? ('completed' as const) : dq.status };
  });
  return { ...state, quests, dailyQuests: { ...state.dailyQuests, quests: daily } };
}

function grantReward(state: GameState, reward: QuestReward): Result {
  const items = reward.items ?? [];
  if (!canAddAll(state.inventory, items)) return { ok: false, error: 'Mach erst Platz im Inventar, um die Belohnung zu erhalten.' };
  let next = state;
  if (items.length) {
    const r = addAll(next.inventory, items);
    if (!r.ok) return { ok: false, error: r.error };
    next = { ...next, inventory: r.inventory };
  }
  if (reward.coins) next = { ...next, player: { ...next.player, coins: next.player.coins + reward.coins } };
  if (reward.unlocks?.length) next = { ...next, unlocks: [...new Set([...next.unlocks, ...reward.unlocks])] };
  if (reward.xp) next = addPlayerXp(next, reward.xp).state;
  // Level-Quests nach XP-Gewinn aktualisieren
  next = applyQuestEvents(next, []);
  return { ok: true, state: next, events: [] };
}

/** Holt die Belohnung einer abgeschlossenen Quest genau einmal ab. */
export function claimQuest(state: GameState, questId: string): Result {
  const def = QUEST_MAP[questId];
  const cur = state.quests[questId];
  if (!def || !cur) return { ok: false, error: 'Unbekannte Quest.' };
  if (cur.status === 'claimed') return { ok: false, error: 'Belohnung bereits erhalten.' };
  if (cur.status !== 'completed') return { ok: false, error: 'Quest ist noch nicht abgeschlossen.' };
  const marked: GameState = { ...state, quests: { ...state.quests, [questId]: { ...cur, status: 'claimed' } } };
  const r = grantReward(marked, def.reward);
  if (!r.ok) return r;
  return { ...r, events: [{ type: 'quest_claimed', questId, daily: false }], message: `Belohnung erhalten: ${describeReward(def.reward)}` };
}

export function claimDailyQuest(state: GameState, index: number): Result {
  const dq = state.dailyQuests.quests[index];
  if (!dq) return { ok: false, error: 'Unbekannte Tagesquest.' };
  if (dq.status === 'claimed') return { ok: false, error: 'Belohnung bereits erhalten.' };
  if (dq.status !== 'completed') return { ok: false, error: 'Tagesquest ist noch nicht abgeschlossen.' };
  const t = DAILY_QUEST_MAP[dq.templateId];
  if (!t) return { ok: false, error: 'Unbekannte Tagesquest.' };
  const quests = state.dailyQuests.quests.map((q, i) => (i === index ? { ...q, status: 'claimed' as const } : q));
  const marked: GameState = { ...state, dailyQuests: { ...state.dailyQuests, quests } };
  const r = grantReward(marked, t.reward);
  if (!r.ok) return r;
  return { ...r, events: [{ type: 'quest_claimed', questId: t.id, daily: true }], message: `Belohnung erhalten: ${describeReward(t.reward)}` };
}

export function describeReward(r: QuestReward): string {
  const parts: string[] = [];
  if (r.coins) parts.push(`${r.coins} Coins`);
  if (r.xp) parts.push(`${r.xp} XP`);
  for (const it of r.items ?? []) parts.push(`${it.qty > 1 ? `${it.qty}× ` : ''}${getItem(it.itemId)?.name ?? it.itemId}`);
  return parts.join(', ') || 'Ruhm und Ehre';
}

export function questCounts(state: GameState): { active: number; claimable: number } {
  let active = 0;
  let claimable = 0;
  for (const q of Object.values(state.quests)) {
    if (q.status === 'active') active++;
    if (q.status === 'completed') claimable++;
  }
  for (const q of state.dailyQuests.quests) {
    if (q.status === 'active') active++;
    if (q.status === 'completed') claimable++;
  }
  return { active, claimable };
}
