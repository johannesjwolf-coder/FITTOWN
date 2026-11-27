import type { Facing, InteractionDef, MapId } from '../../types/game';

/** Objektplatzierung in Kachelkoordinaten (linke obere Ecke des Sprites) mit optionalem Pixelversatz. */
export interface MapObjectPlacement {
  type: string;
  x: number;
  y: number;
  ox?: number;
  oy?: number;
  /** Ziel, wenn das Objekt eine Tür (door) besitzt. */
  to?: { map: MapId; spawn: string };
  /** Überschreibt die Interaktion des Objekttyps (z. B. Schildtext). */
  interaction?: InteractionDef;
  /** Spiegelt das Sprite horizontal. */
  flip?: boolean;
  /** Nur sichtbar, wenn dieser Unlock aktiv ist (z. B. Community-Ziel `community:park_bloom`). */
  requires?: string;
}

export interface PortalDef {
  /** Kachelkoordinaten. */
  x: number;
  y: number;
  w: number;
  h: number;
  to: MapId;
  spawn: string;
}

export interface SpawnDef {
  /** Kachelkoordinaten (Mittelpunkt = (x + 0.5) * 32). */
  x: number;
  y: number;
  facing: Facing;
}

export interface MapDef {
  id: MapId;
  name: string;
  width: number;
  height: number;
  outdoor: boolean;
  /** Ein String pro Zeile, ein Zeichen pro Kachel (siehe data/tiles.ts). */
  ground: string[];
  objects: MapObjectPlacement[];
  portals: PortalDef[];
  spawns: Record<string, SpawnDef>;
  /** Laufbahn-Checkpoints (Kachelrechtecke) in Rundenreihenfolge. */
  jogCheckpoints?: { x: number; y: number; w: number; h: number }[];
  /** Hintergrundmusik-Stimmung. */
  mood: 'town' | 'home' | 'gym' | 'market' | 'park';
  /** Zählt als Park für den Wohlbefinden-Bonus. */
  isPark?: boolean;
}
