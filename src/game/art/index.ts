/**
 * Öffentliche Schnittstelle des Pixel-Art-Generators.
 * Phaser (textures.ts) und React (iconCache.ts, CharacterPreview) greifen nur hierüber auf Grafiken zu.
 */
import type { Appearance } from '../../types/game';
import { OBJECT_MAP } from '../../data/objects';
import { TILE_SIZE, type TileDef } from '../../data/tiles';
import { createCanvas, Px } from './pixel';
import { TILE_DRAWERS } from './tiles';
import { EXTERIOR_DRAWERS } from './exterior';
import { INTERIOR_DRAWERS } from './interior';
import { ICON_DRAWERS } from './icons';
import { ICON_SIZE } from './iconSpec';
import { drawCharacterSheet as drawSheet, drawCharacterFrame as drawFrame } from './character';
import { CREATURE_DRAWERS } from './creatures';
import { CREATURE_MAP } from './creatureSpec';
import type { CharAnim } from './characterSpec';
import type { Facing } from '../../types/game';

export type ObjectDrawer = (p: Px, frame: number) => void;
export type TileDrawer = (p: Px, frame: string) => void;
export type IconDrawer = (p: Px) => void;

/** Framenamen einer Kachel: Varianten "0".."n" oder Autotile-Masken "m0".."m15". */
export function tileFrameNames(tile: TileDef): string[] {
  if (tile.autotile) return Array.from({ length: 16 }, (_, m) => `m${m}`);
  return Array.from({ length: tile.variants }, (_, i) => String(i));
}

function placeholder(p: Px, w: number, h: number, label = '?') {
  p.rect(0, 0, w, h, '#ff00ff').outline(0, 0, w, h, '#000');
  void label;
}

export function drawTile(p: Px, tileId: string, frame: string): void {
  const d = TILE_DRAWERS[tileId];
  if (d) d(p, frame);
  else placeholder(p, TILE_SIZE, TILE_SIZE);
}

export function drawObject(p: Px, objectId: string, frame = 0): void {
  const d = EXTERIOR_DRAWERS[objectId] ?? INTERIOR_DRAWERS[objectId];
  const def = OBJECT_MAP[objectId];
  if (d) d(p, frame);
  else placeholder(p, def?.w ?? 32, def?.h ?? 32);
}

export function hasObjectArt(objectId: string): boolean {
  return Boolean(EXTERIOR_DRAWERS[objectId] ?? INTERIOR_DRAWERS[objectId]);
}

export function drawIcon(p: Px, iconId: string): void {
  const d = ICON_DRAWERS[iconId];
  if (d) d(p);
  else placeholder(p, ICON_SIZE, ICON_SIZE);
}

export function renderObjectCanvas(objectId: string, frame = 0): HTMLCanvasElement {
  const def = OBJECT_MAP[objectId];
  const c = createCanvas(def?.w ?? 32, def?.h ?? 32);
  drawObject(new Px(c.getContext('2d')!), objectId, frame);
  return c;
}

export function renderIconCanvas(iconId: string, scale = 1): HTMLCanvasElement {
  const base = createCanvas(ICON_SIZE, ICON_SIZE);
  drawIcon(new Px(base.getContext('2d')!), iconId);
  if (scale === 1) return base;
  const c = createCanvas(ICON_SIZE * scale, ICON_SIZE * scale);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, c.width, c.height);
  return c;
}

export function drawCharacterSheet(appearance: Appearance): HTMLCanvasElement {
  return drawSheet(appearance);
}

export function drawCharacterFrame(p: Px, appearance: Appearance, anim: CharAnim, dir: Facing | null, i: number): void {
  drawFrame(p, appearance, anim, dir, i);
}

/** 2.0: Tier-/Fahrzeug-/Effekt-Frame zeichnen (Canvas-Grösse laut creatureSpec). */
export function drawCreatureFrame(p: Px, id: string, frame: number): void {
  const d = CREATURE_DRAWERS[id];
  const spec = CREATURE_MAP[id];
  if (d) d(p, frame);
  else placeholder(p, spec?.w ?? 16, spec?.h ?? 16);
}
