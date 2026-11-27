/**
 * Zuhause: Schlafbereich (links) und Küche (rechts).
 */
import type { MapDef } from './types';
import { interiorGround } from './mapTools';

const W = 16;
const H = 12;
const g = interiorGround(W, H, 'h', 'f', [7]);
g.fill(9, 3, 6, 8, 'k');

export const HOME_MAP: MapDef = {
  id: 'home',
  name: 'Zuhause',
  width: W,
  height: H,
  outdoor: false,
  ground: g.rows(),
  objects: [
    // Schlafbereich
    { type: 'window', x: 3, y: 1 },
    { type: 'bed', x: 1, y: 2, oy: 16 },
    { type: 'nightstand', x: 3, y: 2, oy: 16 },
    { type: 'picture', x: 5, y: 1, oy: 6 },
    { type: 'wardrobe', x: 6, y: 1 },
    { type: 'mirror_home', x: 8, y: 1, oy: 8 },
    { type: 'tv', x: 4, y: 2, oy: 16 },
    { type: 'rug', x: 2, y: 6 },
    { type: 'sofa', x: 2, y: 8, oy: 6 },
    { type: 'bookshelf', x: 5, y: 8 },
    { type: 'plant_pot', x: 1, y: 9, oy: 8 },
    // Küche
    { type: 'counter', x: 9, y: 2 },
    { type: 'stove', x: 10, y: 2 },
    { type: 'counter_sink', x: 11, y: 2 },
    { type: 'window', x: 11, y: 1, oy: -4 },
    { type: 'counter', x: 12, y: 2 },
    { type: 'fridge', x: 13, y: 1, oy: 16 },
    { type: 'pantry', x: 14, y: 1, oy: 16 },
    { type: 'wall_clock', x: 9, y: 1, oy: 2 },
    { type: 'table_wood', x: 11, y: 6 },
    { type: 'chair', x: 10, y: 6, oy: 10 },
    { type: 'chair', x: 13, y: 6, oy: 10, flip: true },
    { type: 'plant_pot', x: 14, y: 9, oy: 8 },
  ],
  portals: [{ x: 7, y: 11, w: 1, h: 1, to: 'town', spawn: 'homeDoor' }],
  spawns: {
    door: { x: 7, y: 10, facing: 'up' },
    bed: { x: 3, y: 5, facing: 'down' },
    start: { x: 3, y: 5, facing: 'down' },
  },
  mood: 'home',
};
