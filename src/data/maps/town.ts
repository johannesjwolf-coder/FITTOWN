/**
 * Die Stadt FitTown: Hauptstrassen im Kreuz, Zuhause (NW), Fitnessstudio (NO), Supermarkt (SW),
 * Stadtgarten mit Brunnen und Teich (SO) und das Parktor am Südende der Hauptstrasse.
 */
import type { MapDef, MapObjectPlacement } from './types';
import { Ground } from './mapTools';

const W = 46;
const H = 34;

const g = new Ground(W, H, '.');
g.sprinkle(',', '.', 0.06, 11);

// Hauptstrassen mit Gehwegen
g.fill(20, 0, 1, H, '=').fill(24, 0, 1, H, '=').fill(21, 0, 3, H, '#');
g.fill(1, 14, W - 2, 1, '=').fill(1, 18, W - 2, 1, '=').fill(1, 15, W - 2, 3, '#');
g.fill(21, 14, 3, 5, '#');

// Zuhause: Vorplatzweg und Garten
g.fill(9, 9, 1, 5, '=');
g.fill(16, 9, 1, 5, '=');
// Fitnessstudio-Vorplatz
g.fill(31, 11, 6, 3, '+');
// Supermarkt-Vorplatz (Front zeigt nach Süden) mit Verbindung zur Hauptstrasse
g.fill(2, 26, 18, 2, '+');
// Stadtgarten: Brunnenplatz, Wege, Teich
g.fill(26, 19, 7, 7, '+');
g.fill(33, 21, 9, 1, 'd').fill(29, 26, 1, 5, 'd').fill(29, 30, 12, 1, 'd');
const pond = [
  '..~~~~~..',
  '.~~~~~~~.',
  '~~~~~~~~~',
  '~~~~~~~~.',
  '.~~~~~~..',
];
pond.forEach((row, j) => [...row].forEach((ch, i) => ch === '~' && g.set(34 + i, 23 + j, '~')));
// Sandiger Rand am Teich
g.where((x, y, c) => c !== '~' && x >= 33 && x <= 43 && y >= 22 && y <= 28 && [g.get(x + 1, y), g.get(x - 1, y), g.get(x, y + 1), g.get(x, y - 1)].includes('~'), 's');
// Strassenenden (Baustellen)
g.fill(0, 14, 1, 5, '.').fill(W - 1, 14, 1, 5, '.');

const objects: MapObjectPlacement[] = [
  // ── Gebäude ──
  { type: 'house_home', x: 6, y: 3, to: { map: 'home', spawn: 'door' } },
  { type: 'house_blue', x: 14, y: 4 },
  { type: 'gym_building', x: 29, y: 4, to: { map: 'gym', spawn: 'door' } },
  { type: 'house_green', x: 40, y: 5 },
  { type: 'market_building', x: 3, y: 20, to: { map: 'market', spawn: 'door' } },
  { type: 'park_gate', x: 20, y: 30, to: { map: 'park', spawn: 'gate' } },

  // ── Garten Zuhause ──
  { type: 'flower_bed', x: 6, y: 10 },
  { type: 'flower_bed', x: 11, y: 10 },
  { type: 'mailbox', x: 10, y: 11 },
  { type: 'bush_flower', x: 5, y: 8 },
  { type: 'bush', x: 13, y: 8 },
  ...[5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 17, 18].map((x) => ({ type: 'fence_h', x, y: 12 })),
  { type: 'tree_blossom', x: 2, y: 8 },
  { type: 'lamp_post', x: 19, y: 9 },
  { type: 'lamp_post', x: 4, y: 12 },
  {
    type: 'sign_post',
    x: 19,
    y: 12,
    oy: 8,
    interaction: {
      kind: 'sign',
      title: 'Wegweiser',
      text: '↑ Innenstadt (bald)  ·  → Fitnessstudio  ·  ↙ Supermarkt  ·  ↓ Park  ·  → Stadtgarten mit Brunnen',
    },
  },

  // ── Fitnessstudio-Umgebung ──
  { type: 'bike_rack', x: 37, y: 11 },
  { type: 'bike_parked', x: 37, y: 11, oy: -8 },
  { type: 'bike_parked', x: 38, y: 11, oy: -6, flip: true },
  { type: 'park_bench', x: 40, y: 12 },
  { type: 'park_bench', x: 27, y: 11 },
  { type: 'lamp_post', x: 30, y: 11 },
  { type: 'lamp_post', x: 37, y: 9 },
  { type: 'bush', x: 28, y: 9 },
  { type: 'bush', x: 39, y: 10 },
  { type: 'plant_pot', x: 31, y: 10, oy: -8 },
  { type: 'plant_pot', x: 36, y: 10, oy: -8 },
  { type: 'trash_bin', x: 26, y: 12 },
  { type: 'tree_round', x: 25, y: 5 },
  { type: 'tree_pine', x: 42, y: 9 },

  // ── Supermarkt-Umgebung ──
  { type: 'crate_produce', x: 5, y: 26 },
  { type: 'crate_produce', x: 6, y: 26 },
  { type: 'crate_produce', x: 10, y: 26 },
  { type: 'cart', x: 12, y: 26 },
  { type: 'cart', x: 13, y: 26 },
  { type: 'lamp_post', x: 2, y: 25 },
  { type: 'lamp_post', x: 16, y: 25 },
  { type: 'bush_flower', x: 14, y: 21 },
  { type: 'bush', x: 16, y: 22 },
  { type: 'tree_round', x: 16, y: 19 },
  { type: 'park_bench', x: 15, y: 28 },
  { type: 'bus_stop', x: 12, y: 19 },
  { type: 'bike_parked', x: 15, y: 26 },
  { type: 'trash_bin', x: 18, y: 28 },

  // ── Stadtgarten ──
  { type: 'fountain', x: 27, y: 20 },
  { type: 'park_bench', x: 26, y: 24 },
  { type: 'park_bench', x: 30, y: 24 },
  { type: 'park_bench', x: 36, y: 20 },
  { type: 'flower_bed', x: 33, y: 19 },
  { type: 'flower_bed', x: 39, y: 19 },
  { type: 'lamp_post', x: 32, y: 19 },
  { type: 'lamp_post', x: 25, y: 26 },
  { type: 'reeds', x: 33, y: 24 },
  { type: 'reeds', x: 42, y: 25 },
  { type: 'rock', x: 43, y: 23 },
  { type: 'tree_blossom', x: 26, y: 27 },
  { type: 'tree_round', x: 31, y: 27 },
  { type: 'tree_round', x: 41, y: 27 },
  { type: 'bush_flower', x: 33, y: 29 },
  { type: 'bush', x: 37, y: 29 },

  // ── Baustellen an den Strassenenden ──
  { type: 'barrier', x: 21, y: 0, oy: 6 },
  { type: 'barrier', x: 22, y: 0, ox: 16, oy: 6 },
  {
    type: 'sign_post',
    x: 25,
    y: 0,
    oy: 4,
    interaction: { kind: 'sign', title: 'Baustelle', text: 'Hier entsteht die Innenstadt mit Café, Sportshop und Schwimmbad. Bald geöffnet!' },
  },
  {
    type: 'sign_post',
    x: 2,
    y: 13,
    oy: 4,
    interaction: { kind: 'sign', title: 'Baustelle', text: 'Neues Gewerbegebiet mit Arbeitsplätzen – in Planung.' },
  },
  {
    type: 'sign_post',
    x: 43,
    y: 13,
    oy: 4,
    interaction: { kind: 'sign', title: 'Baustelle', text: 'Hier entsteht ein zweites Fitnessstudio. Eröffnung folgt!' },
  },

  // ── Laternen entlang der Hauptstrasse ──
  { type: 'lamp_post', x: 25, y: 12 },
  { type: 'lamp_post', x: 19, y: 19 },
  { type: 'lamp_post', x: 19, y: 29 },
  { type: 'lamp_post', x: 25, y: 29 },

  // ── Community-Freischaltungen (erscheinen, sobald die Community ein Ziel erreicht) ──
  { type: 'flower_bed', x: 32, y: 31, requires: 'community:garden' },
  { type: 'flower_bed', x: 37, y: 31, requires: 'community:garden' },
  { type: 'park_bench', x: 41, y: 29, requires: 'community:garden' },
  {
    type: 'sign_post',
    x: 35,
    y: 29,
    oy: 4,
    requires: 'community:garden',
    interaction: { kind: 'sign', title: 'Neuer Stadtpark', text: 'Gemeinsam erspielt von der FitTown-Community: 2000 Trainingssätze für mehr Grün. Danke an alle!' },
  },
  { type: 'produce_stand', x: 15, y: 26, requires: 'community:market_stand' },
];

// ── Baumgürtel am Kartenrand ──
const tree = (x: number, y: number, i: number): MapObjectPlacement => ({ type: ['tree_round', 'tree_pine', 'tree_round', 'tree_blossom'][i % 4], x, y });
for (let x = 0, i = 0; x < W; x += 2, i++) {
  if (x >= 18 && x <= 25) continue;
  objects.push(tree(x, -1, i));
  if (x <= 16 || x >= 26) objects.push(tree(x, H - 2, i + 1));
}
for (let y = 1, i = 0; y < H - 2; y += 2, i++) {
  if (y >= 11 && y <= 19) continue;
  objects.push(tree(-1, y, i + 2));
  objects.push(tree(W - 1, y, i + 3));
}
// Bäume entlang der Quadranten
for (const [x, y] of [
  [1, 3],
  [3, 1],
  [12, 1],
  [17, 1],
  [27, 1],
  [39, 1],
  [43, 3],
  [1, 22],
  [1, 29],
  [10, 29],
  [44, 21],
] as [number, number][])
  objects.push(tree(x, y, x + y));

export const TOWN_MAP: MapDef = {
  id: 'town',
  name: 'FitTown',
  width: W,
  height: H,
  outdoor: true,
  ground: g.rows(),
  objects,
  portals: [],
  spawns: {
    door: { x: 9, y: 9, facing: 'down' },
    homeDoor: { x: 9, y: 9, facing: 'down' },
    gymDoor: { x: 33.5, y: 11, facing: 'down' },
    marketDoor: { x: 7, y: 26, facing: 'down' },
    parkGate: { x: 22, y: 29, facing: 'up' },
  },
  mood: 'town',
};
