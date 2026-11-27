import type { MapId } from '../../types/game';
import type { MapDef } from './types';
import { TOWN_MAP } from './town';
import { HOME_MAP } from './home';
import { GYM_MAP } from './gym';
import { MARKET_MAP } from './market';
import { PARK_MAP } from './park';

export const MAPS: Record<MapId, MapDef> = {
  town: TOWN_MAP,
  home: HOME_MAP,
  gym: GYM_MAP,
  market: MARKET_MAP,
  park: PARK_MAP,
};

export const MAP_IDS = Object.keys(MAPS) as MapId[];

export const getMap = (id: MapId): MapDef => MAPS[id] ?? MAPS.town;

/** Pixelposition (Fusspunkt) eines Spawnpunkts. */
export function spawnPosition(mapId: MapId, spawnId: string): { x: number; y: number; facing: MapDef['spawns'][string]['facing'] } {
  const map = getMap(mapId);
  const s = map.spawns[spawnId] ?? Object.values(map.spawns)[0];
  return { x: (s.x + 0.5) * 32, y: (s.y + 0.5) * 32 + 8, facing: s.facing };
}

export type { MapDef } from './types';
