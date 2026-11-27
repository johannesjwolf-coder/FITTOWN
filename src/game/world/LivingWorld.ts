/**
 * Lebendige Welt: wichtige NPCs mit Tagesablauf, Passanten mit Alltagsplänen, Tiere, Fahrzeuge, Atmosphäre,
 * kleine Zufallsereignisse und Umgebungsgeräusche. Alles gecullt und gedrosselt für schwache Geräte.
 */
import type Phaser from 'phaser';
import type { MapDef } from '../../data/maps';
import { NPCS, NPC_HOME_EXIT, NPC_SCHEDULES } from '../../data/npcs';
import type { Rect } from '../../data/objects';
import {
  AMBIENT_NAMES,
  MAP_EXITS,
  MAP_POIS,
  POPULATION,
  SMALLTALK,
  TOURIST_SPOTS,
  ambientAppearance,
  benchSeat,
  crowdLevel,
  exitToward,
  resolveSchedule,
  ruleActive,
  type Archetype,
  type MapExit,
  type ScheduleEntry,
} from '../../data/ambient';
import type { Appearance, MapId, NpcDef } from '../../types/game';
import type { BuiltMap } from '../systems/MapBuilder';
import type { Player } from '../entities/Player';
import { Npc, activityAnchor } from '../entities/Npc';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { mulberry32, hashString } from '../art/pixel';
import { navGridFor, type NavGrid, type Point } from './NavGrid';
import { AmbientNpc, type PlanStep } from './AmbientNpc';
import { AnimalSystem, burst, type AnimalCtx, type Dog } from './Animals';
import { VehicleSystem } from './Vehicles';
import { EnvironmentFx } from './Environment';
import { ensureWorldTextures } from './fxTextures';
import { ambientAudio } from './ambientAudio';
import { radar } from './radar';
import type { AgentBody, AgentEnv } from './Agent';
import { creatureAnimKey, creatureTextureKey } from '../textures';

export interface LivingWorldContext {
  scene: Phaser.Scene;
  map: MapDef;
  built: BuiltMap;
  player: Player;
  /** Aktuelle Spielminute (persönliche Spielzeit). */
  getMinutes: () => number;
}

/** Zusätzliches Interaktionsziel (Tier streicheln, Passant ansprechen …). */
export interface DynamicTarget {
  id: string;
  label: string;
  verb: string;
  rect: Rect;
  anchorX: number;
  anchorY: number;
  onInteract: () => void;
}

const TILE = 32;
const tileP = (x: number, y: number): Point => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE + 8 });

/** Gerätefaktor: weniger Entitäten auf schwachen/kleinen Geräten. */
function deviceScale(): number {
  if (typeof window === 'undefined') return 1;
  const cores = navigator.hardwareConcurrency || 4;
  const small = Math.min(window.innerWidth, window.innerHeight) < 520;
  let s = 1;
  if (cores <= 4) s *= 0.75;
  if (small) s *= 0.8;
  return s;
}

/** Feste Auswahl an Passanten-Looks (Texturen werden wiederverwendet statt pro Person neu erzeugt). */
const LOOK_POOL: Record<'casual' | 'sporty' | 'office', Appearance[]> = (() => {
  const r = mulberry32(20261127);
  const make = (n: number, a: Archetype) => Array.from({ length: n }, () => ambientAppearance(r, a));
  return { casual: make(10, 'walker'), sporty: make(6, 'jogger'), office: make(3, 'office_worker') };
})();

function lookFor(a: Archetype, r: () => number): Appearance {
  const pool = a === 'jogger' || a === 'gym_goer' || a === 'stretcher' ? LOOK_POOL.sporty : a === 'office_worker' ? LOOK_POOL.office : LOOK_POOL.casual;
  return pool[Math.floor(r() * pool.length)];
}

const FALLBACK = new Map<string, ScheduleEntry>();
/** NPCs ohne Tagesablauf sind immer an ihrem Heimatort (stabiles Objekt für Vergleiche). */
function fallbackEntry(def: NpcDef): ScheduleEntry {
  let e = FALLBACK.get(def.id);
  if (!e) {
    e = { from: 0, to: 26, mapId: def.mapId, activity: { kind: 'wander', x: def.x, y: def.y, radius: 1 } };
    FALLBACK.set(def.id, e);
  }
  return e;
}

const TALKABLE: Archetype[] = ['walker', 'sitter', 'tourist', 'dog_owner', 'family', 'shopper', 'gym_goer', 'office_worker'];

export class LivingWorld {
  private ctx: LivingWorldContext;
  private grid: NavGrid;
  private rand: () => number;
  private scale: number;
  private reduce: boolean;
  private npcs: Npc[] = [];
  private npcEntry = new Map<string, ScheduleEntry | null>();
  private ambient: AmbientNpc[] = [];
  private reserved = new Set<string>();
  private animals: AnimalSystem;
  private vehicles: VehicleSystem | null = null;
  private env: EnvironmentFx;
  private npcDogs = new Map<string, Dog>();
  private ambientDogs = new Map<AmbientNpc, Dog>();
  private bodies: AgentBody[] = [];
  private blocking: Rect[] = [];
  private pedestrians: { x: number; y: number }[] = [];
  private nextSchedule = 0;
  private nextPopulation = 0;
  private nextEvent: number;
  private nextAudio = 0;
  private nextRadar = 0;
  private nextChat = 0;
  private seq = 0;
  private fountains: Point[] = [];
  private ball: { sprite: Phaser.GameObjects.Sprite; kid: AmbientNpc; tx: number; ty: number } | null = null;
  private targetsOut: DynamicTarget[] = [];
  private animalCtx: AnimalCtx;

  constructor(ctx: LivingWorldContext) {
    this.ctx = ctx;
    const { scene, map, built } = ctx;
    ensureWorldTextures(scene);
    this.grid = navGridFor(map.id, built.collision);
    const minutes = ctx.getMinutes();
    this.rand = mulberry32(hashString(map.id) ^ Math.floor(minutes / 30) ^ (Date.now() & 0xffff));
    const settings = useGameStore.getState().settings;
    this.reduce = settings.reduceMotion;
    this.scale = deviceScale() * (this.reduce ? 0.75 : 1);
    radar.clearKind('npc');
    ambientAudio.bind();
    for (const o of map.objects) if (o.type === 'fountain') this.fountains.push({ x: o.x * TILE + 48, y: o.y * TILE + 70 });

    this.animalCtx = {
      scene,
      grid: this.grid,
      map,
      rand: this.rand,
      player: { x: ctx.player.x, y: ctx.player.y, moving: false, jogging: false },
      hour: this.hour(),
      view: scene.cameras.main.worldView,
      reduce: this.reduce,
      onPet: (name) => useGameStore.getState().petAnimal(name),
    };
    this.animals = new AnimalSystem(this.animalCtx, { scale: this.scale });
    const now = scene.time.now;
    if (map.id === 'town') this.vehicles = new VehicleSystem(scene, built.widthPx, this.scale, now);
    this.env = new EnvironmentFx(scene, map, this.scale, this.rand, now);
    this.nextEvent = now + 25000 + this.rand() * 30000;

    // Wichtige NPCs sofort an ihrem Platz (Szenenstart = kein sichtbarer Sprung)
    this.updateSchedules(now, true);
    // Startbevölkerung bereits "mitten im Tag"
    const want = this.desiredPopulation();
    for (let i = 0; i < want; i++) this.spawnAmbient(true);
  }

  // ───────────────────────── Öffentliche Schnittstelle ─────────────────────────

  /** Wichtige NPCs, die gerade auf dieser Karte sind (für Gespräche). */
  get importantNpcs(): Npc[] {
    return this.npcs;
  }

  /** Boxen, die den Spieler blockieren (nur wichtige NPCs – Passanten weichen aus). */
  blockingBoxes(): Rect[] {
    return this.blocking;
  }

  targets(): DynamicTarget[] {
    const out = this.targetsOut;
    out.length = 0;
    const p = this.ctx.player;
    this.animals.targets(out);
    for (const a of this.ambient) {
      if (!a.talkable || a.done || a.chatting || a.culled || a.leader) continue;
      if (Math.abs(a.x - p.x) > 60 || Math.abs(a.y - p.y) > 60) continue;
      out.push({
        id: `amb_${a.name}_${this.ambient.indexOf(a)}`,
        label: a.name,
        verb: 'Plaudern mit',
        rect: { x: a.x - 14, y: a.y - 40, w: 28, h: 44 },
        anchorX: a.x,
        anchorY: a.y - 42,
        onInteract: () => this.smalltalk(a),
      });
    }
    return out;
  }

  update(time: number, deltaMs: number) {
    const { scene, player, map } = this.ctx;
    const view = scene.cameras.main.worldView;
    const hour = this.hour();
    // Gespräche beenden, sobald der Dialog zu ist
    const dialogOpen = Boolean(useUiStore.getState().dialog);
    if (!dialogOpen) for (const a of this.ambient) if (a.talking) a.talking = false;

    if (time > this.nextSchedule) {
      this.nextSchedule = time + 1000;
      this.updateSchedules(time, false);
    }
    if (time > this.nextPopulation) {
      this.nextPopulation = time + 2500 + this.rand() * 2500;
      this.balancePopulation();
    }
    if (time > this.nextEvent) {
      this.nextEvent = time + 35000 + this.rand() * 40000;
      this.randomEvent(view);
    }

    // Körper für die Ausweich-Logik (wiederverwendetes Array)
    const bodies = this.bodies;
    bodies.length = 0;
    for (const n of this.npcs) bodies.push(n.agent);
    for (const a of this.ambient) if (!a.done) bodies.push(a.agent);
    const env: AgentEnv = { playerBox: player.box, bodies, now: time };

    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const n = this.npcs[i];
      n.update(time, deltaMs, env);
      if (n.isGone) {
        this.npcs.splice(i, 1);
        this.releaseDog(n.def.id);
        radar.remove(`npc:${n.def.id}`);
        this.npcEntry.delete(n.def.id);
      }
    }
    const blocking = this.blocking;
    blocking.length = 0;
    for (const n of this.npcs) if (!n.isGone) blocking.push(n.box);

    const margin = 80;
    for (let i = this.ambient.length - 1; i >= 0; i--) {
      const a = this.ambient[i];
      const vis = a.x > view.x - margin && a.x < view.right + margin && a.y > view.y - margin && a.y < view.bottom + margin + 40;
      a.setCulled(!vis);
      let alive = true;
      // Ausserhalb des Sichtfelds nur ~4× pro Sekunde aktualisieren (LOD)
      const since = time - a.lastUpdate;
      const dt = vis ? Math.min(Math.max(since, deltaMs), 100) : since >= 250 ? Math.min(since, 400) : 0;
      if (dt > 0) {
        alive = a.update(time, dt, env);
        a.lastUpdate = time;
      }
      if (!alive || a.done) {
        for (const r of a.reservations) this.reserved.delete(r);
        a.reservations = [];
        const dog = this.ambientDogs.get(a);
        if (dog) {
          this.animals.removeDog(dog);
          this.ambientDogs.delete(a);
        }
        this.ambient.splice(i, 1);
      }
    }

    // Tiere
    const ac = this.animalCtx;
    ac.player.x = player.x;
    ac.player.y = player.y;
    ac.player.moving = player.moving;
    ac.player.jogging = player.jogging;
    ac.hour = hour;
    ac.view = view;
    this.animals.update(time, deltaMs, ac);

    // Fahrzeuge
    if (this.vehicles) {
      const peds = this.pedestrians;
      peds.length = 0;
      for (const a of this.ambient) peds.push(a);
      for (const n of this.npcs) peds.push(n);
      this.vehicles.update(time, deltaMs, { hour, playerBox: player.box, pedestrians: peds, view, rand: this.rand });
    }
    this.env.update(time, deltaMs, { hour, view, rand: this.rand, reduce: this.reduce });

    // Ball-Ereignis
    if (this.ball) this.updateBall(deltaMs);

    // Plauder-Blasen
    if (time > this.nextChat) {
      this.nextChat = time + 2200 + this.rand() * 1200;
      const chatting = this.ambient.filter((a) => a.chatting && !a.culled);
      if (chatting.length) {
        const a = chatting[Math.floor(this.rand() * chatting.length)];
        burst(scene, 'wb_dots', a.x, a.y - 44);
      }
    }

    // Radar (wichtige NPCs)
    if (time > this.nextRadar) {
      this.nextRadar = time + 220;
      for (const n of this.npcs) radar.set({ id: `npc:${n.def.id}`, kind: 'npc', mapId: map.id, x: n.x, y: n.y, label: n.def.name });
    }

    // Umgebungsgeräusche
    if (time > this.nextAudio) {
      this.nextAudio = time + 250;
      let fd = Infinity;
      for (const f of this.fountains) fd = Math.min(fd, Math.hypot(f.x - player.x, f.y - player.y));
      ambientAudio.update(time, { outdoor: map.outdoor, hour, fountainDist: fd, windy: this.env.gusting, park: Boolean(map.isPark) });
    }
  }

  destroy() {
    for (const n of this.npcs) n.destroy();
    for (const a of this.ambient) a.destroy();
    this.npcs = [];
    this.ambient = [];
    this.animals.destroy();
    this.vehicles?.destroy();
    this.env.destroy();
    this.ball?.sprite.destroy();
    this.ball = null;
    this.npcDogs.clear();
    this.ambientDogs.clear();
    radar.clearKind('npc');
    ambientAudio.mute();
  }

  // ───────────────────────── Wichtige NPCs ─────────────────────────

  private hour(): number {
    const m = this.ctx.getMinutes();
    return (((m % 1440) + 1440) % 1440) / 60;
  }

  private exitPoint(e: MapExit | null): Point | null {
    if (!e) return null;
    const p = tileP(e.x, e.y);
    return this.grid.nearestWalkable(p.x, p.y) ?? p;
  }

  /** Ausgang, über den ein NPC diese Karte Richtung `to` verlässt bzw. von dort kommt. */
  private exitFor(npcId: string, to: MapId | null): Point | null {
    const mapId = this.ctx.map.id;
    if (mapId === 'town') {
      if (to && to !== 'town') return this.exitPoint(exitToward('town', to));
      const homeId = NPC_HOME_EXIT[npcId];
      return this.exitPoint(MAP_EXITS.town.find((e) => e.id === homeId) ?? MAP_EXITS.town[0]);
    }
    return this.exitPoint(exitToward(mapId, 'town'));
  }

  private updateSchedules(time: number, initial: boolean) {
    const minutes = this.ctx.getMinutes();
    const mapId = this.ctx.map.id;
    for (const def of NPCS) {
      const schedule = NPC_SCHEDULES[def.id];
      const entry = schedule ? resolveSchedule(schedule, minutes) : fallbackEntry(def);
      const here = entry && entry.mapId === mapId ? entry : null;
      const npc = this.npcs.find((n) => n.def.id === def.id && !n.isGone);
      const prev = this.npcEntry.get(def.id) ?? null;
      if (here && !npc) {
        this.spawnNpc(def, here, initial, prev);
      } else if (npc && !here) {
        if (!npc.isLeaving) {
          const exit = this.exitFor(def.id, entry?.mapId ?? null);
          if (exit) npc.leave(exit);
          else npc.leave({ x: npc.x, y: npc.y });
        }
      } else if (npc && here && prev !== here && !npc.isLeaving) {
        npc.startActivity(here.activity);
        this.syncDog(npc, here);
      }
      if (npc || here) this.npcEntry.set(def.id, here ?? prev);
    }
    void time;
  }

  private spawnNpc(def: NpcDef, entry: ScheduleEntry, initial: boolean, prev: ScheduleEntry | null) {
    const seed = hashString(def.id) ^ this.seq++;
    const start = activityAnchor(entry.activity);
    const npc = new Npc(this.ctx.scene, def, this.grid, start.x, start.y, seed);
    const pl = this.ctx.player;
    // Am Platz erscheinen nur beim Szenenstart oder wenn der Platz ausser Sicht ist
    const view = this.ctx.scene.cameras.main.worldView;
    const startVisible = start.x > view.x - 40 && start.x < view.right + 40 && start.y > view.y - 40 && start.y < view.bottom + 60;
    if (initial || (!startVisible && Math.hypot(pl.x - start.x, pl.y - start.y) > 200 && !prev)) {
      npc.placeAt(entry.activity);
    } else {
      const from = this.exitFor(def.id, prev?.mapId && prev.mapId !== this.ctx.map.id ? prev.mapId : null);
      npc.arrive(from ?? start, entry.activity);
    }
    this.npcs.push(npc);
    this.npcEntry.set(def.id, entry);
    this.syncDog(npc, entry);
  }

  private syncDog(npc: Npc, entry: ScheduleEntry) {
    const wants = entry.activity.kind === 'walk_dog';
    const has = this.npcDogs.get(npc.def.id);
    if (wants && !has) {
      const dogName = entry.activity.kind === 'walk_dog' ? entry.activity.dog : undefined;
      const dog = this.animals.addDog(
        {
          get x() {
            return npc.x;
          },
          get y() {
            return npc.y;
          },
          get facing() {
            return npc.facing;
          },
          agent: npc.agent,
        },
        dogName,
      );
      this.npcDogs.set(npc.def.id, dog);
    } else if (!wants && has) this.releaseDog(npc.def.id);
  }

  private releaseDog(npcId: string) {
    const d = this.npcDogs.get(npcId);
    if (d) {
      this.animals.removeDog(d);
      this.npcDogs.delete(npcId);
    }
  }

  // ───────────────────────── Passanten ─────────────────────────

  private desiredPopulation(): number {
    const pop = POPULATION[this.ctx.map.id];
    if (!pop || !pop.max) return 0;
    return Math.round(pop.max * crowdLevel(this.hour()) * this.scale);
  }

  private balancePopulation() {
    const want = this.desiredPopulation();
    const active = this.ambient.filter((a) => !a.done && !a.leader);
    if (active.length < want) this.spawnAmbient(false);
    else if (active.length > want + 1) {
      // jemanden nach Hause schicken (bevorzugt ausser Sicht)
      const a = active.find((x) => x.culled) ?? active[Math.floor(this.rand() * active.length)];
      const exit = this.randomExit();
      if (a && exit) a.leaveVia(exit);
    }
  }

  private randomExit(exclude?: Point): Point | null {
    const exits = (MAP_EXITS[this.ctx.map.id] ?? []).filter((e) => e.id !== 'house_jonas');
    if (!exits.length) return null;
    for (let i = 0; i < 4; i++) {
      const e = exits[Math.floor(this.rand() * exits.length)];
      const p = this.exitPoint(e);
      if (p && (!exclude || Math.hypot(p.x - exclude.x, p.y - exclude.y) > 120)) return p;
    }
    return this.exitPoint(exits[0]);
  }

  private pickArchetype(): Archetype | null {
    const pop = POPULATION[this.ctx.map.id];
    const hour = this.hour();
    const rules = pop.rules.filter((r) => ruleActive(r, hour));
    const total = rules.reduce((s, r) => s + r.weight, 0);
    if (!total) return null;
    let x = this.rand() * total;
    for (const r of rules) {
      x -= r.weight;
      if (x <= 0) return r.archetype;
    }
    return rules[0].archetype;
  }

  private sightPoint(): Point | null {
    const pois = MAP_POIS[this.ctx.map.id];
    const r = this.rand;
    if (pois.sights.length && r() < 0.7) {
      const s = pois.sights[Math.floor(r() * pois.sights.length)];
      const p = tileP(s[0], s[1]);
      return this.grid.randomWalkableNear(p.x, p.y, 28, r) ?? this.grid.nearestWalkable(p.x, p.y);
    }
    if (pois.meadows.length) {
      const m = pois.meadows[Math.floor(r() * pois.meadows.length)];
      const p = tileP(m.x + r() * m.w, m.y + r() * m.h);
      return this.grid.nearestWalkable(p.x, p.y, 4);
    }
    const w = this.ctx.built.widthPx;
    const h = this.ctx.built.heightPx;
    return this.grid.nearestWalkable(r() * w, r() * h, 10);
  }

  private reserveBench(): { seat: Point; approach: Point; key: string } | null {
    const pois = MAP_POIS[this.ctx.map.id];
    const r = this.rand;
    for (let i = 0; i < 6 && pois.benches.length; i++) {
      const b = pois.benches[Math.floor(r() * pois.benches.length)];
      const seat = (r() < 0.5 ? 0 : 1) as 0 | 1;
      const key = `bench:${b[0]},${b[1]}:${seat}`;
      if (this.reserved.has(key) || this.npcOnBench(b, seat)) continue;
      const s = benchSeat(b[0], b[1], seat);
      const approach = this.grid.nearestWalkable(s.px, s.py + 20, 3);
      if (!approach) continue;
      this.reserved.add(key);
      return { seat: { x: s.px, y: s.py }, approach, key };
    }
    return null;
  }

  private npcOnBench(b: [number, number], seat: 0 | 1): boolean {
    for (const n of this.npcs) {
      const a = n.activity;
      if (a && a.kind === 'sit' && a.bench[0] === b[0] && a.bench[1] === b[1] && a.seat === seat) return true;
    }
    return false;
  }

  private reserveStation(filter: (i: number) => boolean): { idx: number; key: string } | null {
    const stations = MAP_POIS[this.ctx.map.id].stations;
    const free = stations.map((_, i) => i).filter((i) => filter(i) && !this.reserved.has(`st:${i}`) && !this.npcAtStation(i));
    if (!free.length) return null;
    const idx = free[Math.floor(this.rand() * free.length)];
    this.reserved.add(`st:${idx}`);
    return { idx, key: `st:${idx}` };
  }

  private npcAtStation(i: number): boolean {
    const s = MAP_POIS[this.ctx.map.id].stations[i];
    return this.npcs.some((n) => n.activity?.kind === 'train' && Math.abs(n.activity.px - s.px) < 8 && Math.abs(n.activity.py - s.py) < 8);
  }

  /** Erzeugt einen Plan für einen Archetyp. Liefert Plan + belegte Reservierungen. */
  private buildPlan(arch: Archetype, spawn: Point): { plan: PlanStep[]; res: string[]; speed: number } | null {
    const r = this.rand;
    const mapId = this.ctx.map.id;
    const pois = MAP_POIS[mapId];
    const plan: PlanStep[] = [];
    const res: string[] = [];
    const exit = () => {
      const e = this.randomExit(spawn) ?? spawn;
      plan.push({ kind: 'exit', x: e.x, y: e.y });
    };
    let speed = 44;
    switch (arch) {
      case 'walker':
      case 'dog_owner': {
        speed = arch === 'dog_owner' ? 36 : 42 + r() * 8;
        const n = 2 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const p = this.sightPoint();
          if (!p) continue;
          plan.push({ kind: 'goto', x: p.x, y: p.y, speed });
          plan.push({ kind: 'idle', ms: (arch === 'dog_owner' ? 3500 : 1800) + r() * 3500, look: true });
        }
        exit();
        break;
      }
      case 'jogger': {
        const routes = pois.jogRoutes;
        if (!routes.length) return null;
        const route = routes[Math.floor(r() * routes.length)];
        const off = (r() - 0.5) * 10;
        const start = Math.floor(r() * route.length);
        const pts = route.map((_, i) => {
          const [x, y] = route[(start + i) % route.length];
          const p = tileP(x, y);
          return { x: p.x + off, y: p.y + off };
        });
        speed = 78 + r() * 18;
        plan.push({ kind: 'goto', x: pts[0].x, y: pts[0].y, speed: 70 });
        plan.push({ kind: 'route', points: pts, laps: mapId === 'park' ? 1 + Math.floor(r() * 3) : 1, speed });
        exit();
        break;
      }
      case 'office_worker': {
        const target = this.randomExit(spawn);
        if (!target) return null;
        speed = 56;
        if (mapId === 'town' && r() < 0.4) {
          const b = this.reserveBench();
          if (b) {
            res.push(b.key);
            plan.push({ kind: 'goto', x: b.approach.x, y: b.approach.y, speed });
            plan.push({ kind: 'sit', seat: b.seat, ms: 9000 + r() * 12000 });
          }
        }
        plan.push({ kind: 'goto', x: target.x, y: target.y, speed });
        plan.push({ kind: 'exit', x: target.x, y: target.y });
        break;
      }
      case 'tourist': {
        const spots = TOURIST_SPOTS[mapId] ?? [];
        const n = Math.min(spots.length, 2 + Math.floor(r() * 2));
        for (let i = 0; i < n; i++) {
          const s = spots[(Math.floor(r() * spots.length) + i) % spots.length];
          const p = this.grid.randomWalkableNear(tileP(s[0], s[1]).x, tileP(s[0], s[1]).y, 24, r);
          if (!p) continue;
          plan.push({ kind: 'goto', x: p.x, y: p.y, speed: 38 });
          plan.push({ kind: 'idle', ms: 2500 + r() * 2500, look: true });
          plan.push({ kind: 'pose', ms: 1600, anim: 'interact', facing: 'up' });
        }
        exit();
        break;
      }
      case 'family': {
        const n = 1 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) {
          const p = this.sightPoint();
          if (!p) continue;
          plan.push({ kind: 'goto', x: p.x, y: p.y, speed: 36 });
          plan.push({ kind: 'idle', ms: 4000 + r() * 5000, look: true });
        }
        exit();
        speed = 36;
        break;
      }
      case 'sitter': {
        const b = this.reserveBench();
        if (!b) return this.buildPlan('walker', spawn);
        res.push(b.key);
        plan.push({ kind: 'goto', x: b.approach.x, y: b.approach.y });
        plan.push({ kind: 'sit', seat: b.seat, ms: 25000 + r() * 45000 });
        exit();
        break;
      }
      case 'chatter':
        return null; // paarweise in spawnChatters
      case 'gym_goer': {
        const stations = pois.stations;
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const st = this.reserveStation((k) => stations[k].anim !== 'interact' || r() < 0.4);
          if (!st) break;
          res.push(st.key);
          const s = stations[st.idx];
          const ap = s.approach ?? { px: s.px, py: s.py };
          plan.push({ kind: 'goto', x: ap.px, y: ap.py });
          plan.push({
            kind: 'pose',
            ms: 14000 + r() * 22000,
            anim: s.anim === 'idle' ? 'interact' : s.anim,
            facing: s.facing,
            mount: s.mount ? { x: s.px, y: s.py } : undefined,
            alternate: s.anim === 'interact',
          });
        }
        if (!plan.length) return this.buildPlan('walker', spawn);
        exit();
        break;
      }
      case 'shopper': {
        const stations = pois.stations;
        const n = 2 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const st = this.reserveStation(() => true);
          if (!st) break;
          res.push(st.key);
          const s = stations[st.idx];
          plan.push({ kind: 'goto', x: s.px, y: s.py, speed: 38 });
          plan.push({ kind: 'pose', ms: 2500 + r() * 4000, anim: s.anim === 'idle' ? 'interact' : (s.anim as 'interact'), facing: s.facing });
          // Station sofort wieder freigeben, wenn weitergegangen wird
        }
        const q = pois.queue?.[Math.floor(r() * (pois.queue?.length ?? 1))];
        if (q) {
          plan.push({ kind: 'goto', x: q.px, y: q.py, speed: 40 });
          plan.push({ kind: 'idle', ms: 3500 + r() * 3000, facing: 'up' });
        }
        exit();
        break;
      }
      case 'stretcher': {
        const st = this.reserveStation(() => true);
        if (!st) return this.buildPlan('walker', spawn);
        res.push(st.key);
        const s = pois.stations[st.idx];
        plan.push({ kind: 'goto', x: s.px, y: s.py });
        plan.push({ kind: 'pose', ms: 15000 + r() * 15000, anim: 'interact', facing: 'left', alternate: true });
        exit();
        break;
      }
    }
    return { plan, res, speed };
  }

  private spawnAmbient(initial: boolean) {
    const arch = this.pickArchetype();
    if (!arch) return;
    if (arch === 'chatter') {
      this.spawnChatters(initial);
      return;
    }
    const spawn = this.randomExit();
    if (!spawn) return;
    const built = this.buildPlan(arch, spawn);
    if (!built || !built.plan.length) return;
    const r = this.rand;
    let pos = spawn;
    if (initial) pos = this.fastForward(built.plan) ?? spawn;
    const npc = new AmbientNpc(this.ctx.scene, this.grid, pos.x, pos.y, lookFor(arch, r), {
      name: AMBIENT_NAMES[Math.floor(r() * AMBIENT_NAMES.length)],
      archetype: arch,
      plan: built.plan,
      seed: hashString(arch) ^ this.seq++,
      talkable: TALKABLE.includes(arch) && r() < 0.55,
      fadeIn: !initial,
    });
    npc.reservations = built.res;
    npc.lastUpdate = this.ctx.scene.time.now;
    this.ambient.push(npc);
    if (arch === 'dog_owner') this.ambientDogs.set(npc, this.animals.addDog(npc));
    if (arch === 'family') {
      const kid = new AmbientNpc(this.ctx.scene, this.grid, pos.x + 12, pos.y + 4, lookFor('walker', r), {
        name: AMBIENT_NAMES[Math.floor(r() * AMBIENT_NAMES.length)],
        archetype: 'family',
        plan: [],
        seed: this.seq++,
        talkable: false,
        scale: 0.78,
        fadeIn: !initial,
      });
      kid.leader = npc;
      npc.follower = kid;
      kid.lastUpdate = npc.lastUpdate;
      this.ambient.push(kid);
    }
  }

  /** Beim Szenenstart: erste Lauf-Schritte überspringen, damit die Welt schon "im Gange" ist. */
  private fastForward(plan: PlanStep[]): Point | null {
    const first = plan[0];
    if (!first) return null;
    if (first.kind === 'goto') {
      plan.shift();
      const nxt = plan[0];
      if (nxt?.kind === 'route') {
        const p = nxt.points[Math.floor(this.rand() * nxt.points.length)];
        return this.grid.nearestWalkable(p.x, p.y) ?? p;
      }
      // Bei Wegen mit mehreren Zielen: irgendwo dazwischen
      return this.grid.nearestWalkable(first.x, first.y) ?? { x: first.x, y: first.y };
    }
    return null;
  }

  private spawnChatters(initial: boolean) {
    const pois = MAP_POIS[this.ctx.map.id];
    const r = this.rand;
    const free = pois.chats.filter((_, i) => !this.reserved.has(`chat:${i}`));
    if (!free.length) {
      this.spawnAmbientOf('walker', initial);
      return;
    }
    const ci = pois.chats.indexOf(free[Math.floor(r() * free.length)]);
    const pair = pois.chats[ci];
    const key = `chat:${ci}`;
    this.reserved.add(key);
    const a = tileP(pair[0][0], pair[0][1]);
    const b = tileP(pair[1][0], pair[1][1]);
    const ms = 22000 + r() * 25000;
    const mk = (me: Point, other: Point, withKey: boolean) => {
      const spawn = this.randomExit() ?? me;
      const exit = this.randomExit(spawn) ?? spawn;
      const plan: PlanStep[] = [
        { kind: 'goto', x: me.x, y: me.y },
        { kind: 'chat', ms, face: other },
        { kind: 'exit', x: exit.x, y: exit.y },
      ];
      const pos = initial ? (this.fastForward(plan) ?? spawn) : spawn;
      const n = new AmbientNpc(this.ctx.scene, this.grid, pos.x, pos.y, lookFor('walker', r), {
        name: AMBIENT_NAMES[Math.floor(r() * AMBIENT_NAMES.length)],
        archetype: 'chatter',
        plan,
        seed: this.seq++,
        talkable: false,
        fadeIn: !initial,
      });
      if (withKey) n.reservations = [key];
      n.lastUpdate = this.ctx.scene.time.now;
      this.ambient.push(n);
    };
    mk(a, b, true);
    mk(b, a, false);
  }

  private spawnAmbientOf(arch: Archetype, initial: boolean) {
    const spawn = this.randomExit();
    if (!spawn) return;
    const built = this.buildPlan(arch, spawn);
    if (!built) return;
    const pos = initial ? (this.fastForward(built.plan) ?? spawn) : spawn;
    const n = new AmbientNpc(this.ctx.scene, this.grid, pos.x, pos.y, lookFor(arch, this.rand), {
      name: AMBIENT_NAMES[Math.floor(this.rand() * AMBIENT_NAMES.length)],
      archetype: arch,
      plan: built.plan,
      seed: this.seq++,
      talkable: this.rand() < 0.5,
      fadeIn: !initial,
    });
    n.reservations = built.res;
    n.lastUpdate = this.ctx.scene.time.now;
    this.ambient.push(n);
  }

  private smalltalk(a: AmbientNpc) {
    a.talking = true;
    a.faceTo(this.ctx.player.x, this.ctx.player.y);
    const pool = [...(SMALLTALK[a.archetype] ?? []), ...SMALLTALK.any];
    const h = this.hour();
    let text = pool[Math.floor(this.rand() * pool.length)];
    if (h >= 20 || h < 5) text = this.rand() < 0.5 ? 'Schon spät … ich gehe gleich nach Hause.' : text;
    else if (h < 9 && this.rand() < 0.4) text = 'Guten Morgen! Schon so früh unterwegs?';
    const ui = useUiStore.getState();
    ui.showDialog({
      speaker: a.name,
      text,
      options: [{ label: 'Bis später!', primary: true, onSelect: () => useUiStore.getState().closeDialog() }],
    });
  }

  // ───────────────────────── Zufallsereignisse ─────────────────────────

  private randomEvent(view: Phaser.Geom.Rectangle) {
    const mapId = this.ctx.map.id;
    const r = this.rand();
    const visibleAmb = this.ambient.filter((a) => !a.culled && !a.done && !a.leader && !a.talking && !a.chatting);
    if ((mapId === 'town' || mapId === 'park') && r < 0.35 && !this.ball) {
      this.startBallEvent(view);
    } else if (r < 0.55 && mapId === 'town') {
      this.animals.scatterPigeons();
    } else if (r < 0.8 && visibleAmb.length) {
      const a = visibleAmb[Math.floor(this.rand() * visibleAmb.length)];
      if (a.isSeated) return;
      a.plan.unshift({ kind: 'pose', ms: 1700, anim: 'interact', facing: 'down' });
      burst(this.ctx.scene, 'wb_ups', a.x, a.y - 44);
    } else if (visibleAmb.length) {
      // jemand winkt dem Spieler zu
      const p = this.ctx.player;
      const near = visibleAmb.find((a) => Math.hypot(a.x - p.x, a.y - p.y) < 140 && !a.isSeated);
      if (near) {
        near.faceTo(p.x, p.y);
        near.plan.unshift({ kind: 'pose', ms: 1400, anim: 'interact', facing: near.facing });
        burst(this.ctx.scene, 'wb_hi', near.x, near.y - 44);
      }
    }
  }

  private startBallEvent(view: Phaser.Geom.Rectangle) {
    const r = this.rand;
    const fromLeft = r() < 0.5;
    const y = view.y + view.height * (0.45 + r() * 0.35);
    const sx = fromLeft ? view.x + 26 : view.right - 26;
    const ex = fromLeft ? view.x + view.width * (0.45 + r() * 0.25) : view.right - view.width * (0.45 + r() * 0.25);
    const start = this.grid.nearestWalkable(sx, y, 3);
    const end = this.grid.nearestWalkable(ex, y + (r() - 0.5) * 40, 3);
    if (!start || !end || !this.grid.lineOfSight(start.x, start.y, end.x, end.y)) return;
    const key = creatureTextureKey('ball');
    if (!this.ctx.scene.textures.exists(key)) return;
    const sprite = this.ctx.scene.add.sprite(start.x + (fromLeft ? 14 : -14), start.y - 2, key, 0).setOrigin(0.5, 1);
    const ak = creatureAnimKey('ball', 'roll');
    if (this.ctx.scene.anims.exists(ak)) sprite.play(ak);
    if (!fromLeft) sprite.setFlipX(true);
    const back = this.randomExit() ?? start;
    const kid = new AmbientNpc(this.ctx.scene, this.grid, start.x, start.y, lookFor('walker', r), {
      name: AMBIENT_NAMES[Math.floor(r() * AMBIENT_NAMES.length)],
      archetype: 'walker',
      plan: [
        { kind: 'goto', x: end.x, y: end.y, speed: 66 },
        { kind: 'pose', ms: 900, anim: 'interact', facing: 'down' },
        { kind: 'exit', x: back.x, y: back.y },
      ],
      seed: this.seq++,
      talkable: false,
      scale: 0.75,
      fadeIn: true,
    });
    kid.lastUpdate = this.ctx.scene.time.now;
    this.ambient.push(kid);
    this.ball = { sprite, kid, tx: end.x, ty: end.y - 2 };
  }

  private updateBall(dt: number) {
    const b = this.ball!;
    const s = b.sprite;
    const dx = b.tx - s.x;
    const dy = b.ty - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      const sp = Math.min(d, (74 * dt) / 1000);
      s.x += (dx / d) * sp;
      s.y += (dy / d) * sp;
    } else s.anims.stop();
    s.setDepth(s.y);
    // Kind hat den Ball erreicht → aufheben
    if (b.kid.done || Math.hypot(b.kid.x - s.x, b.kid.y - (s.y + 2)) < 12) {
      s.destroy();
      this.ball = null;
    }
  }
}
