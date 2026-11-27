/**
 * Baut eine Karte aus den Kartendaten: Bodenebene (Tilemap), Objekte (y-sortiert), Kollision, Interaktionen,
 * Portale und Lichtquellen.
 */
import Phaser from 'phaser';
import type { MapDef } from '../../data/maps';
import { OBJECT_MAP, type Rect } from '../../data/objects';
import { TILE_BY_CHAR, TILE_SIZE, type TileDef } from '../../data/tiles';
import { EXERCISE_MAP } from '../../data/exercises';
import type { InteractionDef, MapId } from '../../types/game';
import { objectTextureKey, tileIndex, TILESET_KEY } from '../textures';
import { CollisionWorld } from './Collision';

export interface Interactable {
  id: string;
  label: string;
  def: InteractionDef;
  rect: Rect;
  /** Position für den Hinweis-Pfeil. */
  anchorX: number;
  anchorY: number;
}

export interface Portal {
  rect: Rect;
  to: MapId;
  spawn: string;
}

export interface LightSource {
  x: number;
  y: number;
  radius: number;
  color: number;
}

export interface BuiltMap {
  def: MapDef;
  collision: CollisionWorld;
  interactables: Interactable[];
  portals: Portal[];
  lights: LightSource[];
  widthPx: number;
  heightPx: number;
}

export const DEPTH = {
  ground: -10000,
  floor: -5000,
  wall: -4000,
  overlay: 90000,
  glow: 90001,
  indicator: 95000,
} as const;

const hash2 = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
};

function pickFrame(def: TileDef, map: MapDef, x: number, y: number): string {
  const ch = def.char;
  const at = (xx: number, yy: number) => {
    const row = map.ground[yy];
    // Ausserhalb der Karte gilt als "gleicher Typ", damit Ränder nicht künstlich umrandet werden.
    if (!row || xx < 0 || xx >= row.length) return true;
    return row[xx] === ch;
  };
  if (def.autotile) {
    const m = (at(x, y - 1) ? 1 : 0) | (at(x + 1, y) ? 2 : 0) | (at(x, y + 1) ? 4 : 0) | (at(x - 1, y) ? 8 : 0);
    return `m${m}`;
  }
  if (def.id.startsWith('wall_') && def.id !== 'wall_top') return map.ground[y + 1]?.[x] === ch ? '0' : '1';
  if (def.variants <= 1) return '0';
  const h = hash2(x, y) % 100;
  if (h < 62) return '0';
  return String(1 + (h % (def.variants - 1)));
}

export const INTERACTION_LABELS: Partial<Record<InteractionDef['kind'], string>> = {
  bed: 'Benutzen',
  wardrobe: 'Umziehen',
  mirror: 'Styling',
  fridge: 'Öffnen',
  stove: 'Kochen',
  pantry: 'Öffnen',
  table: 'Essen',
  tv: 'Fernsehen',
  exercise: 'Trainieren',
  shop: 'Einkaufen',
  job: 'Arbeiten',
  bench: 'Ausruhen',
  stretch: 'Dehnen',
  water: 'Trinken',
  statsBoard: 'Ansehen',
  jogStart: 'Joggen',
  sign: 'Lesen',
  npc: 'Sprechen',
  locked: 'Klopfen',
};

/** Freischaltungen, die die Welt verändern (Community-Ziele). Wird von der Online-Schicht gesetzt. */
let worldUnlocks = new Set<string>();
export function setWorldUnlocks(keys: string[]) {
  worldUnlocks = new Set(keys);
}
export const hasWorldUnlock = (key: string) => worldUnlocks.has(key);

export function buildMap(scene: Phaser.Scene, def: MapDef): BuiltMap {
  const collision = new CollisionWorld(def.width, def.height, TILE_SIZE);
  const data: number[][] = [];
  for (let y = 0; y < def.height; y++) {
    const row: number[] = [];
    for (let x = 0; x < def.width; x++) {
      const ch = def.ground[y]?.[x] ?? ' ';
      const tile = TILE_BY_CHAR[ch] ?? TILE_BY_CHAR[' '];
      row.push(tileIndex.get(`${tile.id}:${pickFrame(tile, def, x, y)}`) ?? 0);
      collision.setSolidTile(x, y, tile.collides);
    }
    data.push(row);
  }
  const tilemap = scene.make.tilemap({ data, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
  const tileset = tilemap.addTilesetImage(TILESET_KEY, TILESET_KEY, TILE_SIZE, TILE_SIZE, 0, 0);
  if (tileset) tilemap.createLayer(0, tileset, 0, 0)?.setDepth(DEPTH.ground);

  const interactables: Interactable[] = [];
  const portals: Portal[] = def.portals.map((p) => ({
    rect: { x: p.x * TILE_SIZE, y: p.y * TILE_SIZE, w: p.w * TILE_SIZE, h: p.h * TILE_SIZE },
    to: p.to,
    spawn: p.spawn,
  }));
  const lights: LightSource[] = [];

  def.objects.forEach((o, i) => {
    const od = OBJECT_MAP[o.type];
    if (!od) return;
    if (o.requires && !worldUnlocks.has(o.requires)) return;
    const ox = o.x * TILE_SIZE + (o.ox ?? 0);
    const oy = o.y * TILE_SIZE + (o.oy ?? 0);
    const sprite = scene.add.sprite(ox, oy, objectTextureKey(od.id), 0).setOrigin(0, 0);
    if (o.flip) sprite.setFlipX(true);
    const layer = od.layer ?? 'ysort';
    if (layer === 'floor') sprite.setDepth(DEPTH.floor + oy * 0.01);
    else if (layer === 'wall') sprite.setDepth(DEPTH.wall + oy * 0.01);
    else {
      const sortY = od.sortY ?? Math.max(od.h, ...od.colliders.map((c) => c.y + c.h));
      sprite.setDepth(oy + sortY + i * 0.0001);
    }
    if ((od.frames ?? 1) > 1) sprite.play({ key: `${objectTextureKey(od.id)}_anim`, startFrame: i % (od.frames ?? 1) });

    for (const c of od.colliders) {
      const cx = o.flip ? od.w - c.x - c.w : c.x;
      collision.addRect({ x: ox + cx, y: oy + c.y, w: c.w, h: c.h });
    }

    const interaction = o.interaction ?? od.interaction;
    if (interaction) {
      const ir = od.interactRect ?? { x: 0, y: 0, w: od.w, h: od.h };
      let label = od.name;
      if (interaction.kind === 'exercise') label = EXERCISE_MAP[interaction.exerciseId]?.name ?? label;
      if (interaction.kind === 'sign') label = interaction.title;
      interactables.push({
        id: `${def.id}_${i}_${od.id}`,
        label,
        def: interaction,
        rect: { x: ox + ir.x, y: oy + ir.y, w: ir.w, h: ir.h },
        anchorX: ox + od.w / 2,
        anchorY: oy + Math.max(0, Math.min(ir.y, od.h - 40)),
      });
    }

    if (od.door && o.to) {
      portals.push({ rect: { x: ox + od.door.x, y: oy + od.door.y, w: od.door.w, h: od.door.h }, to: o.to.map, spawn: o.to.spawn });
    }

    if (od.light) lights.push({ x: ox + od.light.x, y: oy + od.light.y, radius: od.light.radius, color: od.light.color });
  });

  return { def, collision, interactables, portals, lights, widthPx: def.width * TILE_SIZE, heightPx: def.height * TILE_SIZE };
}
