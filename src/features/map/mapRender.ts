/**
 * Erzeugt Kartenbilder (Minimap/Weltkarte) direkt aus den echten Kartendaten: Bodenkacheln, Gebäude-Grundrisse,
 * Bäume, Wasser, Laufbahn, Möbel. Gecacht pro Karte und Auflösung. Farbzuordnung ist rein (testbar).
 */
import { MAPS } from '../../data/maps';
import { OBJECT_MAP } from '../../data/objects';
import { TILE_BY_CHAR } from '../../data/tiles';
import type { MapId } from '../../types/game';

/** Farbe einer Bodenkachel (Tile-ID aus data/tiles.ts). */
export function tileColor(tileId: string): string {
  switch (tileId) {
    case 'grass':
      return '#86bd62';
    case 'grass_flowers':
      return '#8fc46a';
    case 'road':
      return '#d9c79c';
    case 'sidewalk':
      return '#cfc6b4';
    case 'plaza':
      return '#e2d3ae';
    case 'dirt':
      return '#c9a273';
    case 'sand':
      return '#e8d4a2';
    case 'track':
      return '#c4664a';
    case 'water':
      return '#5fa8c9';
    case 'floor_wood':
      return '#c99a6b';
    case 'floor_kitchen':
      return '#dfe3d3';
    case 'floor_gym':
      return '#55525f';
    case 'floor_market':
      return '#e8e1cf';
    case 'doormat':
      return '#c0563f';
    case 'wall_home':
      return '#e3bd95';
    case 'wall_gym':
      return '#a2b0c0';
    case 'wall_market':
      return '#e5d29a';
    case 'wall_top':
    case 'void':
      return '#2b2433';
    default:
      return '#86bd62';
  }
}

export type MapShape = 'building' | 'tree' | 'bush' | 'water' | 'furniture' | 'bench' | 'small' | 'none';

/** Darstellung eines Objekttyps auf der Karte. */
export function objectStyle(type: string): { shape: MapShape; color: string } {
  if (type === 'house_home') return { shape: 'building', color: '#b9563f' };
  if (type === 'house_blue') return { shape: 'building', color: '#4c6b8c' };
  if (type === 'house_green') return { shape: 'building', color: '#5c8a5a' };
  if (type === 'gym_building') return { shape: 'building', color: '#4c6b8c' };
  if (type === 'market_building') return { shape: 'building', color: '#5c8a5a' };
  if (type === 'park_gate' || type === 'bus_stop') return { shape: 'furniture', color: '#9aa3ad' };
  if (type.startsWith('tree_')) return { shape: 'tree', color: type === 'tree_blossom' ? '#e7a8bb' : type === 'tree_pine' ? '#3f6f3a' : '#4f8a42' };
  if (type === 'bush' || type === 'hedge') return { shape: 'bush', color: '#5f9c4a' };
  if (type === 'bush_flower' || type === 'flower_bed') return { shape: 'bush', color: '#d98aa3' };
  if (type === 'fountain') return { shape: 'water', color: '#7fc0dc' };
  if (type === 'park_bench' || type === 'picnic_table' || type === 'bench_wood') return { shape: 'bench', color: '#8a5a36' };
  if (type === 'fence_h' || type === 'fence_v') return { shape: 'small', color: '#a8774f' };
  if (type === 'lamp_post' || type === 'sign_post' || type === 'jog_sign' || type === 'mailbox' || type === 'trash_bin') return { shape: 'none', color: '' };
  if (type === 'rock') return { shape: 'small', color: '#9aa3ad' };
  if (type === 'reeds' || type === 'duck' || type === 'stretch_spot' || type === 'rug' || type === 'stretch_mat') return { shape: 'none', color: '' };
  if (type === 'ice_cream_cart') return { shape: 'furniture', color: '#f2a7b8' };
  const def = OBJECT_MAP[type];
  if (def?.layer === 'wall') return { shape: 'none', color: '' };
  return { shape: 'furniture', color: '#8d6b52' };
}

const cache = new Map<string, HTMLCanvasElement>();

/** Kartenbild mit `ppt` Pixeln pro Kachel (gecacht). */
export function renderMapCanvas(mapId: MapId, ppt: number): HTMLCanvasElement {
  const key = `${mapId}@${ppt}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const map = MAPS[mapId];
  const c = document.createElement('canvas');
  c.width = map.width * ppt;
  c.height = map.height * ppt;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  // Boden
  for (let y = 0; y < map.height; y++) {
    const row = map.ground[y] ?? '';
    for (let x = 0; x < map.width; x++) {
      const t = TILE_BY_CHAR[row[x] ?? ' '];
      ctx.fillStyle = tileColor(t?.id ?? 'void');
      ctx.fillRect(x * ppt, y * ppt, ppt, ppt);
    }
  }
  // leichte Kachelstruktur für Wege
  ctx.fillStyle = 'rgba(0,0,0,0.04)';
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) if ((x + y) % 2 === 0 && ppt >= 6) ctx.fillRect(x * ppt, y * ppt, ppt, ppt);
  const s = ppt / 32;
  const objs = map.objects.filter((o) => !o.requires);
  // Objekte: zuerst flache, dann Gebäude, dann Bäume (Baumkronen oben)
  const order: MapShape[] = ['small', 'bench', 'furniture', 'bush', 'water', 'building', 'tree'];
  for (const shape of order)
    for (const o of objs) {
      const def = OBJECT_MAP[o.type];
      if (!def) continue;
      const st = objectStyle(o.type);
      if (st.shape !== shape) continue;
      const ox = (o.x * 32 + (o.ox ?? 0)) * s;
      const oy = (o.y * 32 + (o.oy ?? 0)) * s;
      const w = def.w * s;
      const h = def.h * s;
      ctx.fillStyle = st.color;
      switch (shape) {
        case 'building': {
          const top = oy + h * 0.22;
          ctx.fillStyle = 'rgba(40,30,50,0.25)';
          ctx.fillRect(ox + 2 * s, top + 3 * s, w, h - (top - oy));
          ctx.fillStyle = st.color;
          ctx.fillRect(ox, top, w, h - (top - oy));
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(ox, top, w, Math.max(1, (h - (top - oy)) * 0.3));
          ctx.strokeStyle = '#2b2433';
          ctx.lineWidth = Math.max(1, s * 2);
          ctx.strokeRect(ox + 0.5, top + 0.5, w - 1, h - (top - oy) - 1);
          if (def.door) {
            ctx.fillStyle = '#f2c94c';
            ctx.fillRect(ox + def.door.x * s, oy + h - Math.max(2, 6 * s), def.door.w * s, Math.max(2, 6 * s));
          }
          break;
        }
        case 'tree': {
          const cx = ox + w / 2;
          const cy = oy + h * 0.42;
          const r = Math.max(2, w * 0.42);
          ctx.fillStyle = 'rgba(30,50,25,0.3)';
          ctx.beginPath();
          ctx.arc(cx + s * 3, cy + s * 4, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = st.color;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'water': {
          ctx.beginPath();
          ctx.arc(ox + w / 2, oy + h * 0.6, w * 0.42, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        default: {
          // Kollisionsfläche als Grundriss
          if (!def.colliders.length) break;
          for (const r of def.colliders) ctx.fillRect(ox + r.x * s, oy + r.y * s, Math.max(1, r.w * s), Math.max(1, r.h * s));
        }
      }
    }
  cache.set(key, c);
  return c;
}

/** Bild eines Icons (gecacht, für Canvas-Zeichnung). */
const iconImgs = new Map<string, HTMLImageElement>();
export function iconImage(url: string): HTMLImageElement {
  let img = iconImgs.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    iconImgs.set(url, img);
  }
  return img;
}

/** Icon-ID für eine Ortskategorie. */
export function placeIcon(category: string): string {
  switch (category) {
    case 'home':
      return 'map_home';
    case 'gym':
      return 'map_gym';
    case 'market':
      return 'map_market';
    case 'park':
      return 'map_park';
    case 'house':
      return 'map_house';
    case 'plaza':
      return 'map_plaza';
    case 'water':
      return 'map_water';
    case 'track':
      return 'map_track';
    case 'nature':
      return 'map_nature';
    case 'construction':
      return 'map_construction';
    case 'shop':
      return 'map_shop';
    default:
      return 'map_plaza';
  }
}
