/**
 * Lebendige Welt: Tagesabläufe wichtiger NPCs (Typen), Ausgänge, Orte (POIs), Bevölkerung pro Karte,
 * Smalltalk und Aussehen der Passanten. Alle Koordinaten in Kacheln (Fusspunkt = Kachelmitte),
 * sofern nicht anders angegeben.
 */
import type { Appearance, Facing, MapId } from '../types/game';
import { CLOTHING_COLORS, CLOTHING_STYLES, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, BODY_TYPES } from './appearance';

// ───────────────────────────── Tagesabläufe ─────────────────────────────

export type NpcActivity =
  /** An einem Arbeitsplatz stehen (optional kleiner Bewegungsradius). */
  | { kind: 'work'; x: number; y: number; facing: Facing; wander?: number }
  /** In einem Radius umherschlendern. */
  | { kind: 'wander'; x: number; y: number; radius: number }
  /** Eine Route im Laufschritt ablaufen (Schleife). */
  | { kind: 'jog'; path: [number, number][]; speed: number }
  /** Auf einer Bank sitzen (Bank-Objekt-Kachel, Sitzplatz 0/1). */
  | { kind: 'sit'; bench: [number, number]; seat: 0 | 1 }
  /** An einem Gerät trainieren (Pixel-Fusspunkt). */
  | { kind: 'train'; px: number; py: number }
  /** Gärtnern: umherschlendern mit Arbeitsanimation. */
  | { kind: 'garden'; x: number; y: number; radius: number }
  /** Mit dem Hund eine Route spazieren. */
  | { kind: 'walk_dog'; path: [number, number][]; dog: string };

export interface ScheduleEntry {
  /** Stunde (dezimal, 0–26; Werte > 24 gelten nach Mitternacht). */
  from: number;
  to: number;
  mapId: MapId;
  activity: NpcActivity;
}

/** Liefert den aktiven Eintrag zur Spielminute (Minuten können > 1440 sein, bis geschlafen wird). */
export function resolveSchedule(entries: ScheduleEntry[] | undefined, minutes: number): ScheduleEntry | null {
  if (!entries?.length) return null;
  const h = (((minutes % 1440) + 1440) % 1440) / 60;
  for (const e of entries) {
    if (h >= e.from && h < e.to) return e;
    if (e.to > 24 && h + 24 >= e.from && h + 24 < e.to) return e;
  }
  return null;
}

// ───────────────────────────── Ausgänge & Orte ─────────────────────────────

export interface MapExit {
  id: string;
  x: number;
  y: number;
  /** Ziel: andere Karte oder 'offmap' (Kartenrand/Haus). */
  to: MapId | 'offmap';
  /** Nur für Passanten/NPCs (Haustür, Kartenrand) – Spieler nutzen Portale. */
}

export const MAP_EXITS: Record<MapId, MapExit[]> = {
  town: [
    { id: 'west_n', x: 0, y: 14, to: 'offmap' },
    { id: 'west_s', x: 0, y: 18, to: 'offmap' },
    { id: 'east_n', x: 45, y: 14, to: 'offmap' },
    { id: 'east_s', x: 45, y: 18, to: 'offmap' },
    { id: 'north', x: 20, y: 0, to: 'offmap' },
    { id: 'gym', x: 33.5, y: 11, to: 'gym' },
    { id: 'market', x: 7, y: 26, to: 'market' },
    { id: 'park', x: 22, y: 29, to: 'park' },
    { id: 'house_green', x: 42, y: 10, to: 'offmap' },
    { id: 'house_jonas', x: 16, y: 9, to: 'offmap' },
  ],
  park: [{ id: 'gate', x: 19, y: 4, to: 'town' }],
  gym: [{ id: 'door', x: 11.5, y: 12, to: 'town' }],
  market: [{ id: 'door', x: 8, y: 11, to: 'town' }],
  home: [{ id: 'door', x: 7, y: 10, to: 'town' }],
};

/** Ausgang, über den man von `mapId` nach `to` gelangt (für ankommende/gehende NPCs). */
export function exitToward(mapId: MapId, to: MapId | 'offmap'): MapExit | null {
  const exits = MAP_EXITS[mapId] ?? [];
  return exits.find((e) => e.to === to) ?? exits.find((e) => e.to === 'town') ?? exits[0] ?? null;
}

export interface Station {
  /** Pixel-Fusspunkt */
  px: number;
  py: number;
  facing: Facing;
  anim: 'train' | 'idle' | 'interact' | 'run';
  /** Darf der NPC über ein Kollisionsobjekt (Laufband) gestellt werden? */
  mount?: boolean;
  /** Zugangspunkt (Pixel), falls der Stationspunkt selbst nicht begehbar ist. */
  approach?: { px: number; py: number };
}

export interface MapPois {
  /** Bänke: Objekt-Kachel (linke obere Ecke) – Sitzplätze werden berechnet. */
  benches: [number, number][];
  /** Sehenswürdigkeiten / Ziele zum Schlendern. */
  sights: [number, number][];
  /** Paar-Treffpunkte für Gespräche. */
  chats: [[number, number], [number, number]][];
  /** Trainings-/Einkaufsstationen (Innenräume). */
  stations: Station[];
  /** Kasse/Warteschlange (Supermarkt). */
  queue?: { px: number; py: number }[];
  /** Laufrouten (Schleifen) für Jogger. */
  jogRoutes: [number, number][][];
  /** Rasenflächen für Tiere (Rechtecke in Kacheln). */
  meadows: { x: number; y: number; w: number; h: number }[];
}

const LINA_TRACK: [number, number][] = [
  [9, 21],
  [30, 21],
  [33, 18],
  [33, 10],
  [30, 7],
  [9, 7],
  [6, 10],
  [6, 18],
];

const TRACK_INNER: [number, number][] = [
  [10, 22],
  [29, 22],
  [34, 18],
  [34, 10],
  [29, 6],
  [10, 6],
  [5, 10],
  [5, 18],
];

export const MAP_POIS: Record<MapId, MapPois> = {
  town: {
    benches: [
      [27, 11],
      [15, 28],
      [26, 24],
      [30, 24],
      [36, 20],
      [40, 12],
    ],
    sights: [
      [28.5, 23.5],
      [38, 21],
      [33.5, 12.5],
      [9, 27.2],
      [22, 27.5],
      [34, 20.5],
      [40, 20.5],
      [29, 29],
      [12, 13.4],
      [27, 13.3],
      [3, 27],
      [42, 13.4],
    ],
    chats: [
      [
        [31, 23],
        [32, 23],
      ],
      [
        [11, 27],
        [12, 27],
      ],
      [
        [35, 13],
        [36, 13],
      ],
    ],
    stations: [],
    jogRoutes: [
      [
        [3, 14],
        [19, 14],
        [25, 14],
        [43, 14],
        [43, 18],
        [25, 18],
        [19, 18],
        [3, 18],
      ],
    ],
    meadows: [
      { x: 26, y: 26, w: 7, h: 4 },
      { x: 2, y: 5, w: 3, h: 6 },
      { x: 38, y: 11, w: 6, h: 2 },
      { x: 33, y: 29, w: 9, h: 2 },
    ],
  },
  park: {
    benches: [
      [18, 14],
      [26, 18],
      [9, 3],
      [27, 3],
      [36, 12],
      [1, 12],
      [16, 23],
    ],
    sights: [
      [19, 5],
      [12, 17],
      [20, 18],
      [27, 19.5],
      [22, 10.5],
      [16, 25],
      [26, 25],
      [37, 15],
      [2, 15],
      [31, 12],
    ],
    chats: [
      [
        [14, 25],
        [15, 25],
      ],
      [
        [12, 19],
        [13, 19],
      ],
    ],
    stations: [
      { px: 10 * 32 + 20, py: 12 * 32 + 18, facing: 'down', anim: 'interact' },
      { px: 13 * 32 + 44, py: 12 * 32 + 18, facing: 'down', anim: 'interact' },
      { px: 10 * 32 + 32, py: 15 * 32 + 18, facing: 'down', anim: 'interact' },
    ],
    jogRoutes: [LINA_TRACK, TRACK_INNER],
    meadows: [
      { x: 8, y: 9, w: 13, h: 2 },
      { x: 9, y: 17, w: 9, h: 3 },
      { x: 3, y: 23, w: 12, h: 3 },
      { x: 26, y: 23, w: 10, h: 2 },
      { x: 35, y: 4, w: 3, h: 4 },
      { x: 2, y: 4, w: 3, h: 5 },
    ],
  },
  gym: {
    benches: [],
    sights: [
      [11.5, 8],
      [14, 7],
      [9, 7],
    ],
    chats: [
      [
        [13, 9],
        [14, 9],
      ],
    ],
    stations: [
      { px: 96, py: 186, facing: 'down', anim: 'train' },
      { px: 192, py: 186, facing: 'down', anim: 'train' },
      { px: 288, py: 168, facing: 'down', anim: 'train' },
      { px: 376, py: 150, facing: 'down', anim: 'train' },
      { px: 424, py: 150, facing: 'down', anim: 'train' },
      { px: 536, py: 150, facing: 'up', anim: 'run', mount: true, approach: { px: 536, py: 172 } },
      { px: 584, py: 150, facing: 'up', anim: 'run', mount: true, approach: { px: 584, py: 172 } },
      { px: 632, py: 150, facing: 'up', anim: 'run', mount: true, approach: { px: 632, py: 172 } },
      { px: 224, py: 308, facing: 'down', anim: 'interact' },
      { px: 320, py: 308, facing: 'down', anim: 'interact' },
      { px: 720, py: 134, facing: 'up', anim: 'interact' },
    ],
    jogRoutes: [],
    meadows: [],
  },
  market: {
    benches: [],
    sights: [
      [8, 7],
      [11, 6],
    ],
    chats: [],
    stations: [
      { px: 64, py: 132, facing: 'up', anim: 'interact' },
      { px: 160, py: 132, facing: 'up', anim: 'interact' },
      { px: 208, py: 132, facing: 'up', anim: 'idle' },
      { px: 352, py: 132, facing: 'up', anim: 'interact' },
      { px: 112, py: 244, facing: 'up', anim: 'idle' },
      { px: 112, py: 340, facing: 'up', anim: 'interact' },
      { px: 272, py: 236, facing: 'up', anim: 'interact' },
      { px: 272, py: 332, facing: 'up', anim: 'idle' },
      { px: 480, py: 168, facing: 'up', anim: 'idle' },
    ],
    queue: [
      { px: 416, py: 330 },
      { px: 416, py: 360 },
      { px: 448, py: 372 },
    ],
    jogRoutes: [],
    meadows: [],
  },
  home: { benches: [], sights: [], chats: [], stations: [], jogRoutes: [], meadows: [] },
};

/** Sitzplatz-Fusspunkte einer Bank (64×32-Objekt an Kachel bx/by). */
export function benchSeat(bx: number, by: number, seat: 0 | 1): { px: number; py: number } {
  return { px: bx * 32 + (seat === 0 ? 20 : 44), py: by * 32 + 21 };
}

// ───────────────────────────── Bevölkerung ─────────────────────────────

export type Archetype =
  | 'walker'
  | 'jogger'
  | 'dog_owner'
  | 'office_worker'
  | 'tourist'
  | 'family'
  | 'sitter'
  | 'chatter'
  | 'gym_goer'
  | 'shopper'
  | 'stretcher';

export interface SpawnRule {
  archetype: Archetype;
  weight: number;
  /** Aktive Stunden [von, bis) – leer = immer. */
  hours?: [number, number][];
}

export interface Population {
  /** Maximale gleichzeitige Passanten bei voller Belebung. */
  max: number;
  rules: SpawnRule[];
}

export const POPULATION: Record<MapId, Population> = {
  town: {
    max: 14,
    rules: [
      { archetype: 'walker', weight: 4 },
      { archetype: 'jogger', weight: 2, hours: [[6, 10], [16, 21]] },
      { archetype: 'dog_owner', weight: 2, hours: [[6, 22]] },
      { archetype: 'office_worker', weight: 3, hours: [[7, 9.5], [16, 19]] },
      { archetype: 'tourist', weight: 1, hours: [[10, 18]] },
      { archetype: 'family', weight: 1, hours: [[10, 19]] },
      { archetype: 'sitter', weight: 2, hours: [[8, 21]] },
      { archetype: 'chatter', weight: 1.5, hours: [[8, 22]] },
    ],
  },
  park: {
    max: 12,
    rules: [
      { archetype: 'jogger', weight: 3.5, hours: [[5, 11], [15, 22]] },
      { archetype: 'walker', weight: 3 },
      { archetype: 'dog_owner', weight: 2, hours: [[6, 21]] },
      { archetype: 'sitter', weight: 2, hours: [[8, 20]] },
      { archetype: 'family', weight: 1.5, hours: [[10, 19]] },
      { archetype: 'stretcher', weight: 1, hours: [[6, 20]] },
      { archetype: 'tourist', weight: 0.7, hours: [[10, 18]] },
      { archetype: 'chatter', weight: 1, hours: [[9, 20]] },
    ],
  },
  gym: {
    max: 7,
    rules: [
      { archetype: 'gym_goer', weight: 6, hours: [[6, 23]] },
      { archetype: 'chatter', weight: 0.6, hours: [[8, 22]] },
    ],
  },
  market: {
    max: 5,
    rules: [{ archetype: 'shopper', weight: 1, hours: [[8, 20.5]] }],
  },
  home: { max: 0, rules: [] },
};

/** Belebungskurve über den Tag (0–1). */
export function crowdLevel(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const keys: [number, number][] = [
    [0, 0.08],
    [5, 0.08],
    [6.5, 0.35],
    [8, 0.8],
    [11, 0.7],
    [12.5, 1],
    [14, 0.8],
    [17, 0.95],
    [19, 1],
    [21, 0.5],
    [22.5, 0.18],
    [24, 0.08],
  ];
  for (let i = 0; i < keys.length - 1; i++) {
    const [h0, v0] = keys[i];
    const [h1, v1] = keys[i + 1];
    if (h >= h0 && h <= h1) return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
  }
  return 0.1;
}

export const ruleActive = (r: SpawnRule, hour: number) => !r.hours || r.hours.some(([a, b]) => hour >= a && hour < b);

// ───────────────────────────── Namen, Aussehen, Smalltalk ─────────────────────────────

export const AMBIENT_NAMES = [
  'Ben', 'Mia', 'Luca', 'Emma', 'Noah', 'Lea', 'Elias', 'Lara', 'Nina', 'Tim', 'Sara', 'Leon', 'Mila', 'Finn', 'Anna', 'Lena',
  'Max', 'Julia', 'David', 'Sophie', 'Jan', 'Lisa', 'Tom', 'Hannah', 'Nico', 'Elena', 'Ivo', 'Yara', 'Malik', 'Aylin', 'Kenji',
  'Priya', 'Omar', 'Zoe', 'Rafael', 'Ida', 'Samuel', 'Selin', 'Mateo', 'Frida',
];

export const DOG_NAMES = ['Bello', 'Luna', 'Rocky', 'Kiwi', 'Balu', 'Nala', 'Pepe', 'Frieda', 'Sammy', 'Mocca'];
export const CAT_NAMES = ['Minka', 'Tiger', 'Mozart', 'Kira', 'Filou', 'Socke', 'Zimt', 'Lilly'];

const pick = <T>(arr: readonly T[], r: number) => arr[Math.floor(r * arr.length) % arr.length];

/** Seed-basiertes, abwechslungsreiches Aussehen (nur Basis-Stile – Freischaltungen bleiben besonders). */
export function ambientAppearance(rand: () => number, archetype: Archetype): Appearance {
  const tops = CLOTHING_STYLES.top.filter((s) => !s.locked).map((s) => s.id);
  const bottoms = CLOTHING_STYLES.bottom.filter((s) => !s.locked).map((s) => s.id);
  const shoes = CLOTHING_STYLES.shoes.filter((s) => !s.locked).map((s) => s.id);
  const accs = ['none', 'none', 'none', 'cap', 'headband', 'glasses'];
  const sporty = archetype === 'jogger' || archetype === 'gym_goer' || archetype === 'stretcher';
  const top = sporty ? pick(['tank', 'tshirt', 'tank'], rand()) : archetype === 'office_worker' ? 'longsleeve' : pick(tops, rand());
  const bottom = sporty ? pick(['shorts', 'leggings', 'shorts'], rand()) : archetype === 'office_worker' ? 'joggers' : pick(bottoms, rand());
  return {
    bodyType: pick(BODY_TYPES, rand()).id,
    skinTone: pick(SKIN_TONES, rand()).id,
    hairStyle: pick(HAIR_STYLES, rand()).id,
    hairColor: pick(HAIR_COLORS, rand()).id,
    top,
    topColor: pick(CLOTHING_COLORS, rand()).id,
    bottom,
    bottomColor: pick(CLOTHING_COLORS, rand()).id,
    shoes: sporty ? 'runners' : pick(shoes, rand()),
    shoesColor: pick(CLOTHING_COLORS, rand()).id,
    accessory: archetype === 'office_worker' ? pick(['glasses', 'none'], rand()) : sporty ? pick(['headband', 'none', 'wristband'], rand()) : pick(accs, rand()),
    accessoryColor: pick(CLOTHING_COLORS, rand()).id,
  };
}

export const SMALLTALK: Record<Archetype | 'any', string[]> = {
  any: [
    'Schöner Tag heute, oder?',
    'FitTown ist einfach gemütlich.',
    'Hast du schon den neuen Brunnenplatz gesehen? Ich sitze da gern.',
    'Ich sollte auch mal wieder ins Fitnessstudio …',
    'Die Enten am Teich sind heute besonders laut.',
  ],
  walker: ['Ein kleiner Spaziergang wirkt Wunder.', 'Ich zähle meine Schritte – heute schon über 5000!', 'Im Park blühen gerade die Kirschbäume.'],
  jogger: ['Puh … noch zwei Runden!', 'Laufen macht den Kopf frei.', 'Morgens ist die Luft am besten.'],
  dog_owner: ['Mein Hund kennt jeden Baum hier persönlich.', 'Darf er dich beschnuppern? Er ist ganz lieb.', 'Wir gehen jeden Tag die gleiche Runde. Er liebt es.'],
  office_worker: ['Noch schnell ins Büro – oder doch erst einen Kaffee?', 'Feierabend! Endlich.', 'Ich hab gehört, hier soll bald ein Café aufmachen.'],
  tourist: ['Entschuldigung, ist das hier der berühmte Brunnen?', 'Was für eine hübsche kleine Stadt!', 'Ich mache nur ein paar Fotos.'],
  family: ['Die Kinder wollen unbedingt zum Teich.', 'Ein Familienausflug – endlich mal Zeit!', 'Picknick im Park ist das Beste.'],
  sitter: ['Ich geniesse einfach die Sonne.', 'Manchmal muss man einfach sitzen und schauen.', 'Hier hört man die Vögel so schön.'],
  chatter: ['Wir reden gerade über das Wochenende.', 'Hast du schon gehört? Mara hat einen neuen Rekord!', 'Theo hat heute frische Erdbeeren reinbekommen.'],
  gym_goer: ['Noch ein Satz, dann ist Pause.', 'Technik vor Gewicht – sagt Mara immer.', 'Heute ist Beintag. Leider.'],
  shopper: ['Ich finde den Joghurt nie auf Anhieb.', 'Haferflocken sind wieder im Angebot!', 'Für die Gemüsepfanne fehlt mir noch Gemüse.'],
  stretcher: ['Dehnen nicht vergessen!', 'Ah … das tut gut.', 'Beweglichkeit ist unterschätzt.'],
};

/** Sehenswürdigkeiten, die Touristen bevorzugen (Kachel). */
export const TOURIST_SPOTS: Partial<Record<MapId, [number, number][]>> = {
  town: [
    [28.5, 23.5],
    [33.5, 12.5],
    [22, 27.5],
    [38, 21],
  ],
  park: [
    [19, 5],
    [27, 19.5],
    [20, 18],
  ],
};
