/**
 * Fitnessstudio: Kraftbereich mit Spiegelwand, Laufbänder, Empfang, Umkleide und Dehnmatten.
 */
import type { MapDef } from './types';
import { interiorGround } from './mapTools';

const W = 24;
const H = 14;
const g = interiorGround(W, H, 'y', 'g', [11, 12]);

export const GYM_MAP: MapDef = {
  id: 'gym',
  name: 'Fitnessstudio',
  width: W,
  height: H,
  outdoor: false,
  ground: g.rows(),
  objects: [
    // Kraftbereich
    { type: 'mirror_wall', x: 1, y: 1, oy: 4 },
    { type: 'mirror_wall', x: 4, y: 1, oy: 4 },
    { type: 'mirror_wall', x: 7, y: 1, oy: 4 },
    { type: 'bench_press', x: 2, y: 3, oy: 8 },
    { type: 'bench_press', x: 5, y: 3, oy: 8 },
    { type: 'lat_machine', x: 8, y: 2 },
    { type: 'dumbbell_rack', x: 11, y: 2, oy: 16 },
    { type: 'stats_board', x: 15, y: 1, oy: 2 },
    { type: 'gym_poster', x: 14, y: 1, oy: 8 },
    { type: 'gym_poster', x: 21, y: 1, oy: 8 },
    // Ausdauerbereich
    { type: 'treadmill', x: 16, y: 3 },
    { type: 'treadmill', x: 17, y: 3, ox: 16 },
    { type: 'treadmill', x: 19, y: 3 },
    { type: 'water_dispenser', x: 22, y: 2, oy: 0 },
    { type: 'plant_pot', x: 1, y: 6, oy: 8 },
    // Gewichte & Deko
    { type: 'kettlebells', x: 12, y: 5 },
    { type: 'weight_plates', x: 13, y: 5 },
    { type: 'weight_plates', x: 8, y: 6 },
    // Dehnbereich
    { type: 'stretch_mat', x: 6, y: 9 },
    { type: 'stretch_mat', x: 9, y: 9 },
    // Umkleide
    { type: 'lockers', x: 1, y: 9, oy: -8 },
    { type: 'bench_wood', x: 1, y: 11 },
    // Empfang
    { type: 'reception_desk', x: 16, y: 10, oy: -4 },
    { type: 'plant_pot', x: 22, y: 11, oy: 8 },
    { type: 'plant_pot', x: 14, y: 11, oy: 8 },
  ],
  portals: [{ x: 11, y: 13, w: 2, h: 1, to: 'town', spawn: 'gymDoor' }],
  spawns: {
    door: { x: 11.5, y: 12, facing: 'up' },
  },
  mood: 'gym',
};
