/**
 * Supermarkt: Kühlregale an der Rückwand, Trockenwaren, Obst & Gemüse, Snacks, Kasse und Personalraum.
 */
import type { MapDef } from './types';
import { interiorGround } from './mapTools';

const W = 18;
const H = 13;
const g = interiorGround(W, H, 'n', 'm', [8]);

export const MARKET_MAP: MapDef = {
  id: 'market',
  name: 'Supermarkt',
  width: W,
  height: H,
  outdoor: false,
  ground: g.rows(),
  objects: [
    { type: 'fridge_shelf', x: 1, y: 1, oy: 16 },
    { type: 'fridge_shelf', x: 4, y: 1, oy: 16 },
    { type: 'staff_door', x: 8, y: 1 },
    { type: 'snack_shelf', x: 10, y: 1, oy: 16 },
    { type: 'window', x: 13, y: 1, oy: 0 },
    { type: 'plant_pot', x: 16, y: 2, oy: 0 },
    { type: 'shelf_dry', x: 2, y: 5 },
    { type: 'shelf_dry', x: 2, y: 8 },
    { type: 'produce_stand', x: 7, y: 5, oy: 8 },
    { type: 'produce_stand', x: 7, y: 8, oy: 8 },
    { type: 'checkout', x: 12, y: 8 },
    { type: 'basket_stack', x: 11, y: 11 },
    { type: 'cart', x: 15, y: 11 },
    { type: 'cart', x: 16, y: 11 },
    { type: 'crate_produce', x: 14, y: 4 },
    { type: 'crate_produce', x: 15, y: 4 },
  ],
  portals: [{ x: 8, y: 12, w: 1, h: 1, to: 'town', spawn: 'marketDoor' }],
  spawns: {
    door: { x: 8, y: 11, facing: 'up' },
  },
  mood: 'market',
};
