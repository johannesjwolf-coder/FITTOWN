/**
 * Spielstände: Serialisierung, Validierung/Reparatur, Migration, Backup, Export und Import.
 */
import { SAVE_CONFIG } from '../config/balancing';
import { DEFAULT_APPEARANCE, sanitizeAppearance } from '../data/appearance';
import { getItem } from '../data/items';
import { MAPS } from '../data/maps';
import { NPCS } from '../data/npcs';
import { QUEST_MAP } from '../data/quests';
import { RECIPE_MAP } from '../data/recipes';
import { MILESTONE_MAP } from '../data/career';
import { ACHIEVEMENT_MAP } from '../data/achievements';
import { PLACE_MAP } from '../data/places';
import { DAILY_QUEST_MAP } from '../data/quests';
import { EXERCISE_MAP, MUSCLE_IDS, SKILL_IDS } from '../data/exercises';
import { createNewGame, SAVE_VERSION } from '../systems/newGame';
import { initQuests } from '../systems/quests';
import { emptyNpcState } from '../systems/npcs';
import { emptyExerciseStats } from '../systems/training';
import type { DailyQuestState, GameState, InventorySlot, MapId, NavTarget, QuestState, Settings } from '../types/game';
import { clamp } from '../utils/math';
import { createDefaultStorage, type StorageAdapter } from './storage/StorageAdapter';

export const SAVE_FORMAT = 'fittown-save';
const P = SAVE_CONFIG.storagePrefix;
export const KEYS = {
  main: `${P}.save.main`,
  backup: `${P}.save.backup`,
  settings: `${P}.settings`,
};

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  state: GameState;
}

export type ParseResult = { ok: true; state: GameState; savedAt: string; repaired: string[] } | { ok: false; error: string };

// ───────────── Validierung ─────────────

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, min = -Infinity, max = Infinity) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;
const int = (v: unknown, fallback: number, min = -Infinity, max = Infinity) => Math.round(num(v, fallback, min, max));

/**
 * Repariert einen (evtl. beschädigten) Rohzustand anhand eines frischen Standardzustands.
 * Gibt null zurück, wenn nichts Brauchbares vorhanden ist.
 */
export function repairState(raw: unknown): { state: GameState; repaired: string[] } | null {
  if (!isObj(raw) || !isObj(raw.player)) return null;
  const repaired: string[] = [];
  const note = (msg: string) => repaired.push(msg);
  const p = raw.player;
  const base = createNewGame(typeof p.name === 'string' ? p.name : 'Alex', sanitizeAppearance(isObj(p.appearance) ? (p.appearance as never) : DEFAULT_APPEARANCE));
  if (typeof raw.createdAt === 'string') base.createdAt = raw.createdAt;

  const s: GameState = { ...base };
  s.player = {
    ...base.player,
    level: int(p.level, 1, 1, 50),
    xp: int(p.xp, 0, 0),
    coins: int(p.coins, base.player.coins, 0),
  };
  if (typeof p.coins === 'number' && p.coins < 0) note('Negative Coins korrigiert');

  if (isObj(raw.time)) s.time = { day: int(raw.time.day, 1, 1), minutes: int(raw.time.minutes, 420, 0, 26 * 60) };
  else note('Zeit zurückgesetzt');

  if (isObj(raw.world) && typeof raw.world.mapId === 'string' && raw.world.mapId in MAPS) {
    const map = MAPS[raw.world.mapId as MapId];
    s.world = {
      mapId: raw.world.mapId as MapId,
      x: num(raw.world.x, base.world.x, 0, map.width * 32),
      y: num(raw.world.y, base.world.y, 0, map.height * 32),
      facing: ['up', 'down', 'left', 'right'].includes(raw.world.facing as string) ? (raw.world.facing as GameState['world']['facing']) : 'down',
    };
  } else note('Position zurückgesetzt');

  if (isObj(raw.needs)) {
    const n = raw.needs;
    s.needs = {
      energy: num(n.energy, base.needs.energy, 0, 100),
      satiety: num(n.satiety, base.needs.satiety, 0, 100),
      regeneration: num(n.regeneration, base.needs.regeneration, 0, 100),
      wellbeing: num(n.wellbeing, base.needs.wellbeing, 0, 100),
    };
  }

  if (isObj(raw.skills))
    for (const id of SKILL_IDS) {
      const v = raw.skills[id];
      if (isObj(v)) s.skills[id] = { level: int(v.level, 1, 1, 20), xp: int(v.xp, 0, 0) };
    }
  if (isObj(raw.muscles))
    for (const id of MUSCLE_IDS) {
      const v = raw.muscles[id];
      if (isObj(v)) s.muscles[id] = { level: int(v.level, 1, 1, 20), xp: int(v.xp, 0, 0) };
    }

  // Inventar: unbekannte Items und ungültige Mengen entfernen, Stacklimits erzwingen, Einzelstücke deduplizieren.
  if (isObj(raw.inventory) && Array.isArray(raw.inventory.slots)) {
    const slots: (InventorySlot | null)[] = Array.from({ length: base.inventory.slots.length }, () => null);
    const seenUnique = new Set<string>();
    let i = 0;
    for (const sl of raw.inventory.slots) {
      if (i >= slots.length) break;
      if (!isObj(sl)) {
        i++;
        continue;
      }
      const def = typeof sl.itemId === 'string' ? getItem(sl.itemId) : undefined;
      const qty = int(sl.qty, 0, 0, 999);
      if (!def || qty <= 0) {
        note('Ungültiger Gegenstand entfernt');
        i++;
        continue;
      }
      if (def.stackSize === 1) {
        if (seenUnique.has(def.id)) {
          note('Doppelter Gegenstand entfernt');
          i++;
          continue;
        }
        seenUnique.add(def.id);
      }
      slots[i++] = { itemId: def.id, qty: Math.min(qty, def.stackSize) };
    }
    s.inventory = { slots };
  } else note('Inventar zurückgesetzt');

  if (isObj(raw.equipment)) {
    const eq: GameState['equipment'] = {};
    for (const [slot, itemId] of Object.entries(raw.equipment)) {
      const def = typeof itemId === 'string' ? getItem(itemId) : undefined;
      if (def?.equipment && def.equipment.slot === slot && s.inventory.slots.some((x) => x?.itemId === def.id)) eq[def.equipment.slot] = def.id;
    }
    s.equipment = eq;
  }

  if (isObj(raw.stats)) {
    const st = raw.stats;
    const byExercise: GameState['stats']['byExercise'] = {};
    if (isObj(st.byExercise))
      for (const [id, v] of Object.entries(st.byExercise)) {
        if (!EXERCISE_MAP[id] || !isObj(v)) continue;
        const e = emptyExerciseStats();
        for (const k of Object.keys(e) as (keyof typeof e)[]) e[k] = num(v[k], 0, 0);
        byExercise[id] = e;
      }
    const j = isObj(st.jogging) ? st.jogging : {};
    s.stats = {
      byExercise,
      totalSessions: int(st.totalSessions, 0, 0),
      totalSets: int(st.totalSets, 0, 0),
      totalReps: int(st.totalReps, 0, 0),
      totalXp: int(st.totalXp, 0, 0),
      records: Array.isArray(st.records)
        ? (st.records.filter((r) => isObj(r) && typeof r.exerciseId === 'string' && typeof r.value === 'number') as GameState['stats']['records']).slice(-50)
        : [],
      jogging: {
        laps: int(j.laps, 0, 0),
        runs: int(j.runs, 0, 0),
        bestLapSeconds: num(j.bestLapSeconds, 0, 0),
        mostLapsInRun: int(j.mostLapsInRun, 0, 0),
        distance: int(j.distance, 0, 0),
      },
    };
  }

  // Quests: neue Quests ergänzen, unbekannte verwerfen.
  const quests = initQuests();
  if (isObj(raw.quests))
    for (const [id, q] of Object.entries(raw.quests)) {
      const def = QUEST_MAP[id];
      if (!def || !isObj(q)) continue;
      const status = ['locked', 'active', 'completed', 'claimed'].includes(q.status as string) ? (q.status as QuestState['status']) : quests[id].status;
      const progress = def.objectives.map((_, i) => int(Array.isArray(q.progress) ? q.progress[i] : 0, 0, 0));
      quests[id] = { status, progress };
    }
  s.quests = quests;

  if (isObj(raw.dailyQuests) && Array.isArray(raw.dailyQuests.quests)) {
    const list = raw.dailyQuests.quests
      .filter((q): q is Record<string, unknown> => isObj(q) && typeof q.templateId === 'string' && q.templateId in DAILY_QUEST_MAP)
      .map(
        (q): DailyQuestState => ({
          templateId: q.templateId as string,
          status: ['active', 'completed', 'claimed'].includes(q.status as string) ? (q.status as DailyQuestState['status']) : 'active',
          progress: int(q.progress, 0, 0),
        }),
      );
    s.dailyQuests = { day: int(raw.dailyQuests.day, s.time.day, 1), quests: list.length ? list : base.dailyQuests.quests };
  }

  if (isObj(raw.daily) && int(raw.daily.day, 0) === s.time.day) {
    const d = raw.daily;
    const sets: Record<string, number> = {};
    if (isObj(d.setsByExercise)) for (const [k, v] of Object.entries(d.setsByExercise)) if (EXERCISE_MAP[k]) sets[k] = int(v, 0, 0);
    s.daily = {
      day: s.time.day,
      setsByExercise: sets,
      freeMealsTaken: int(d.freeMealsTaken, 0, 0),
      shiftsDone: int(d.shiftsDone, 0, 0),
      stretches: int(d.stretches, 0, 0),
      benchRests: int(d.benchRests, 0, 0),
      waterDrinks: int(d.waterDrinks, 0, 0),
      laps: int(d.laps, 0, 0),
      mealsEaten: int(d.mealsEaten, 0, 0),
      tvWatched: int(d.tvWatched, 0, 0),
    };
  } else s.daily = { ...base.daily, day: s.time.day };

  const npcs: GameState['npcs'] = {};
  for (const n of NPCS) {
    const v = isObj(raw.npcs) ? raw.npcs[n.id] : undefined;
    npcs[n.id] = isObj(v)
      ? { met: Boolean(v.met), talks: int(v.talks, 0, 0), friendship: int(v.friendship, 0, 0, 100), lastTalkDay: int(v.lastTalkDay, 0, 0) }
      : emptyNpcState();
  }
  s.npcs = npcs;

  s.unlocks = Array.isArray(raw.unlocks) ? [...new Set(raw.unlocks.filter((u): u is string => typeof u === 'string' && u.length < 80))] : [];
  if (!s.unlocks.includes('title:rookie')) s.unlocks.push('title:rookie');
  s.flags = {};
  if (isObj(raw.flags)) for (const [k, v] of Object.entries(raw.flags)) if (typeof v === 'boolean') s.flags[k] = v;

  // ── Version 2: Lebenszeit-Zähler, Karriere, Achievements, Titel, Orte, Wegpunkte ──
  const lt = isObj(raw.lifetime) ? raw.lifetime : null;
  const baseLt = base.lifetime;
  s.lifetime = { ...baseLt };
  if (lt) {
    for (const k of Object.keys(baseLt) as (keyof typeof baseLt)[]) {
      if (k === 'recipesCooked') continue;
      (s.lifetime as unknown as Record<string, number>)[k] = int(lt[k], (baseLt as unknown as Record<string, number>)[k], 0);
    }
    s.lifetime.recipesCooked = Array.isArray(lt.recipesCooked) ? [...new Set(lt.recipesCooked.filter((r): r is string => typeof r === 'string' && r in RECIPE_MAP))] : [];
  } else {
    // Migration v1 → v2: sinnvolle Startwerte aus vorhandenen Daten ableiten.
    s.lifetime.daysPlayed = s.time.day;
    s.lifetime.questsClaimed = Object.values(s.quests).filter((q) => q.status === 'claimed').length;
    s.lifetime.npcsTalked = Object.values(s.npcs).reduce((n, x) => n + x.talks, 0);
    note('Spielstand auf Version 2 aktualisiert');
  }
  const career = isObj(raw.career) ? raw.career : null;
  s.career = {
    claimedMilestones: career && Array.isArray(career.claimedMilestones) ? [...new Set(career.claimedMilestones.filter((m): m is string => typeof m === 'string' && m in MILESTONE_MAP))] : [],
    prestige: career ? int(career.prestige, 0, 0, 10) : 0,
  };
  s.achievements = {};
  if (isObj(raw.achievements)) for (const [k, v] of Object.entries(raw.achievements)) if (k in ACHIEVEMENT_MAP) s.achievements[k] = int(v, 1, 1);
  s.selectedTitle = typeof raw.selectedTitle === 'string' && s.unlocks.includes(`title:${raw.selectedTitle}`) ? raw.selectedTitle : null;
  s.visitedPlaces = Array.isArray(raw.visitedPlaces) ? [...new Set(raw.visitedPlaces.filter((p): p is string => typeof p === 'string' && p in PLACE_MAP))] : [];
  s.waypoints = Array.isArray(raw.waypoints)
    ? raw.waypoints
        .filter((w): w is Record<string, unknown> => isObj(w) && typeof w.mapId === 'string' && w.mapId in MAPS)
        .slice(0, 12)
        .map((w) => ({ id: String(w.id ?? `wp_${Math.random().toString(36).slice(2, 8)}`), mapId: w.mapId as MapId, x: num(w.x, 0, 0, 200), y: num(w.y, 0, 0, 200), label: String(w.label ?? 'Wegpunkt').slice(0, 24) }))
    : [];
  const nav = isObj(raw.navTarget) ? raw.navTarget : null;
  s.navTarget =
    nav && typeof nav.mapId === 'string' && nav.mapId in MAPS
      ? { mapId: nav.mapId as MapId, x: num(nav.x, 0, 0, 200), y: num(nav.y, 0, 0, 200), label: String(nav.label ?? 'Ziel').slice(0, 32), kind: (['waypoint', 'place', 'quest', 'event', 'friend'].includes(nav.kind as string) ? nav.kind : 'place') as NavTarget['kind'] }
      : null;
  s.version = SAVE_VERSION;
  return { state: s, repaired };
}

/** Migrationen: version → Funktion, die auf version + 1 hebt. */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  // Beispiel für künftige Versionen: 1: (raw) => ({ ...raw, newField: 0 }),
};

export function migrate(raw: Record<string, unknown>, fromVersion: number): Record<string, unknown> {
  let cur = raw;
  for (let v = fromVersion; v < SAVE_VERSION; v++) {
    const m = MIGRATIONS[v];
    if (m) cur = m(cur);
  }
  return cur;
}

export function serializeSave(state: GameState, now: Date = new Date()): string {
  const env: SaveEnvelope = { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt: now.toISOString(), state };
  return JSON.stringify(env);
}

export function parseSave(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Die Datei ist kein gültiger Spielstand (JSON fehlerhaft).' };
  }
  if (!isObj(data) || data.format !== SAVE_FORMAT) return { ok: false, error: 'Unbekanntes Dateiformat – das ist kein FitTown-Spielstand.' };
  const version = typeof data.version === 'number' ? data.version : 0;
  if (version > SAVE_VERSION) return { ok: false, error: 'Dieser Spielstand stammt aus einer neueren Spielversion.' };
  const rawState = isObj(data.state) ? migrate(data.state, version) : null;
  const repairedState = repairState(rawState);
  if (!repairedState) return { ok: false, error: 'Der Spielstand ist beschädigt und konnte nicht geladen werden.' };
  return { ok: true, state: repairedState.state, savedAt: typeof data.savedAt === 'string' ? data.savedAt : '', repaired: repairedState.repaired };
}

// ───────────── Persistenz ─────────────

export class SaveService {
  readonly storage: StorageAdapter;
  private savedListeners: ((state: GameState) => void)[] = [];

  /** Benachrichtigt nach jedem erfolgreichen lokalen Speichern (z. B. für Cloud-Sync). */
  onSaved(fn: (state: GameState) => void): () => void {
    this.savedListeners.push(fn);
    return () => {
      this.savedListeners = this.savedListeners.filter((f) => f !== fn);
    };
  }

  constructor(storage: StorageAdapter = createDefaultStorage()) {
    this.storage = storage;
  }

  async save(state: GameState): Promise<void> {
    const prev = await this.storage.read(KEYS.main);
    if (prev) {
      // Backup nur von gültigen Ständen anlegen.
      if (parseSave(prev).ok) await this.storage.write(KEYS.backup, prev).catch(() => undefined);
    }
    await this.storage.write(KEYS.main, serializeSave(state));
    for (const l of this.savedListeners) {
      try {
        l(state);
      } catch {
        /* Listener-Fehler dürfen das Speichern nicht beeinträchtigen */
      }
    }
  }

  /** Lädt den Hauptstand, bei Fehler das Backup. */
  async load(): Promise<ParseResult & { fromBackup?: boolean }> {
    const main = await this.storage.read(KEYS.main);
    if (main) {
      const r = parseSave(main);
      if (r.ok) return r;
      const backup = await this.storage.read(KEYS.backup);
      if (backup) {
        const b = parseSave(backup);
        if (b.ok) return { ...b, fromBackup: true };
      }
      return r;
    }
    return { ok: false, error: 'Kein Spielstand vorhanden.' };
  }

  /** Kurzinfo für das Hauptmenü (ohne vollständiges Laden ins Spiel). */
  async peek(): Promise<{ valid: boolean; name?: string; day?: number; level?: number; savedAt?: string; error?: string } | null> {
    const main = await this.storage.read(KEYS.main);
    if (!main) return null;
    const r = await this.load();
    if (!r.ok) return { valid: false, error: r.error };
    return { valid: true, name: r.state.player.name, day: r.state.time.day, level: r.state.player.level, savedAt: r.savedAt };
  }

  async deleteSave(): Promise<void> {
    await this.storage.remove(KEYS.main);
    await this.storage.remove(KEYS.backup);
  }

  exportSave(state: GameState): { filename: string; content: string } {
    const date = new Date().toISOString().slice(0, 10);
    const safe = state.player.name.replace(/[^a-z0-9äöüß_-]/gi, '_');
    return { filename: `fittown-${safe}-tag${state.time.day}-${date}.json`, content: serializeSave(state) };
  }

  async importSave(text: string): Promise<ParseResult> {
    const r = parseSave(text);
    if (r.ok) await this.save(r.state);
    return r;
  }

  async loadSettings(): Promise<Partial<Settings> | null> {
    const raw = await this.storage.read(KEYS.settings);
    if (!raw) return null;
    try {
      const v = JSON.parse(raw);
      return isObj(v) ? (v as Partial<Settings>) : null;
    } catch {
      return null;
    }
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.storage.write(KEYS.settings, JSON.stringify(settings)).catch(() => undefined);
  }
}

export const saveService = new SaveService();
