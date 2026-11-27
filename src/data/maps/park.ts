/**
 * Park: Laufbahn mit Zeitmessung, Teich, Dehnwiese, Bänke und viel Grün.
 */
import type { MapDef, MapObjectPlacement } from './types';
import { Ground, inRoundRect } from './mapTools';

const W = 40;
const H = 30;
const g = new Ground(W, H, '.');
g.sprinkle(',', '.', 0.08, 77);

// Laufbahn (2 Spuren breit, abgerundete Ecken)
g.where((x, y) => inRoundRect(x, y, 5, 6, 34, 22, 4) && !inRoundRect(x, y, 7, 8, 32, 20, 2), 't');
// Zugang vom Tor zur Bahn
g.fill(18, 0, 3, 6, 'd');
// Weg zum Picknickbereich
g.fill(19, 23, 1, 4, 'd').fill(10, 26, 20, 1, 'd');
// Teich im Innenfeld
const pond = ['..~~~~..', '.~~~~~~.', '~~~~~~~~', '~~~~~~~.', '.~~~~~..', '..~~~...'];
pond.forEach((row, j) => [...row].forEach((ch, i) => ch === '~' && g.set(23 + i, 11 + j, '~')));
g.where((x, y, c) => c === '.' || c === ',' ? [g.get(x + 1, y), g.get(x - 1, y), g.get(x, y + 1), g.get(x, y - 1)].includes('~') : false, 's');

const objects: MapObjectPlacement[] = [
  { type: 'park_gate', x: 17, y: 0, oy: -24, to: { map: 'town', spawn: 'parkGate' } },
  { type: 'jog_sign', x: 21, y: 23 },
  { type: 'lamp_post', x: 16, y: 3 },
  { type: 'lamp_post', x: 22, y: 3 },
  // Innenfeld
  { type: 'stretch_spot', x: 10, y: 12 },
  { type: 'stretch_spot', x: 13, y: 12 },
  { type: 'stretch_spot', x: 10, y: 15 },
  { type: 'flower_bed', x: 10, y: 9 },
  { type: 'flower_bed', x: 15, y: 18 },
  { type: 'tree_blossom', x: 16, y: 9 },
  { type: 'tree_round', x: 8, y: 17 },
  { type: 'park_bench', x: 18, y: 14 },
  { type: 'park_bench', x: 26, y: 18 },
  { type: 'reeds', x: 22, y: 12 },
  { type: 'reeds', x: 30, y: 15 },
  { type: 'rock', x: 29, y: 10 },
  { type: 'bush_flower', x: 31, y: 18 },
  // Aussen um die Bahn
  { type: 'park_bench', x: 9, y: 3 },
  { type: 'park_bench', x: 27, y: 3 },
  { type: 'park_bench', x: 36, y: 12 },
  { type: 'park_bench', x: 1, y: 12 },
  { type: 'park_bench', x: 16, y: 23 },
  { type: 'ice_cream_cart', x: 22, y: 24 },
  { type: 'lamp_post', x: 3, y: 9 },
  { type: 'lamp_post', x: 36, y: 9 },
  { type: 'lamp_post', x: 3, y: 19 },
  { type: 'lamp_post', x: 36, y: 19 },
  { type: 'flower_bed', x: 12, y: 3 },
  { type: 'flower_bed', x: 24, y: 3 },
  // Picknickbereich
  { type: 'picnic_table', x: 12, y: 24 },
  { type: 'picnic_table', x: 25, y: 24 },
  { type: 'lamp_post', x: 18, y: 25 },
  { type: 'bush', x: 30, y: 25 },
  { type: 'bush_flower', x: 8, y: 25 },
  {
    type: 'sign_post',
    x: 23,
    y: 3,
    oy: 8,
    interaction: {
      kind: 'sign',
      title: 'Parkordnung',
      text: 'Laufbahn: 400 m pro Runde. Zeitmessung am Startschild unten. Bitte die Enten nicht füttern – sie sind schon fit genug!',
    },
  },
  // ── Community-Freischaltung: Ehrentafel am Start der Laufbahn ──
  {
    type: 'sign_post',
    x: 17,
    y: 23,
    requires: 'community:marathon_arch',
    interaction: { kind: 'sign', title: 'Marathon-Ehrentafel', text: 'Die FitTown-Community ist gemeinsam 10 000 Kilometer gelaufen. Jede Runde hat gezählt!' },
  },
];

// Baumgürtel
const tree = (x: number, y: number, i: number): MapObjectPlacement => ({ type: ['tree_round', 'tree_pine', 'tree_blossom', 'tree_round'][i % 4], x, y });
for (let x = 0, i = 0; x < W; x += 2, i++) {
  if (x < 15 || x > 21) objects.push(tree(x, -1, i));
  objects.push(tree(x, H - 2, i + 1));
}
for (let y = 1, i = 0; y < H - 2; y += 2, i++) {
  objects.push(tree(-1, y, i));
  objects.push(tree(W - 1, y, i + 2));
}
for (const [x, y] of [
  [2, 2],
  [6, 1],
  [30, 1],
  [35, 2],
  [2, 24],
  [6, 23],
  [33, 24],
  [15, 24],
] as [number, number][])
  objects.push(tree(x, y, x * 3 + y));

export const PARK_MAP: MapDef = {
  id: 'park',
  name: 'Park',
  width: W,
  height: H,
  outdoor: true,
  ground: g.rows(),
  objects,
  portals: [],
  spawns: {
    gate: { x: 19, y: 4, facing: 'down' },
  },
  jogCheckpoints: [
    { x: 19, y: 21, w: 2, h: 2 },
    { x: 33, y: 13, w: 2, h: 2 },
    { x: 19, y: 6, w: 2, h: 2 },
    { x: 5, y: 13, w: 2, h: 2 },
  ],
  mood: 'park',
  isPark: true,
};
