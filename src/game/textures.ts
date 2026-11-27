/**
 * Erzeugt alle Phaser-Texturen aus dem prozeduralen Pixel-Art-Generator (einmalig beim Boot, Charaktere bei Bedarf).
 */
import Phaser from 'phaser';
import { OBJECTS } from '../data/objects';
import { TILES, TILE_SIZE } from '../data/tiles';
import { appearanceKey } from '../data/appearance';
import type { Appearance, Facing } from '../types/game';
import { drawCharacterSheet, drawCreatureFrame, drawObject, drawTile, tileFrameNames } from './art';
import { CREATURE_SHEETS, creatureFrameCount } from './art/creatureSpec';
import { CHAR_ANIMS, CHAR_DIRS, CHAR_FRAME_H, CHAR_FRAME_W, charFrameLayout, charFrameName, type CharAnim } from './art/characterSpec';
import { createCanvas, Px } from './art/pixel';

export const TILESET_KEY = 'tileset';
const TILESET_COLS = 16;

/** Index jeder Kachel-Variante im Tileset (Schlüssel "<tileId>:<frame>"). */
export const tileIndex = new Map<string, number>();

export function buildTileset(scene: Phaser.Scene): void {
  if (scene.textures.exists(TILESET_KEY)) return;
  const frames: { id: string; frame: string }[] = [];
  for (const t of TILES) for (const f of tileFrameNames(t)) frames.push({ id: t.id, frame: f });
  const rows = Math.ceil(frames.length / TILESET_COLS);
  const canvas = createCanvas(TILESET_COLS * TILE_SIZE, rows * TILE_SIZE);
  const ctx = canvas.getContext('2d')!;
  frames.forEach((f, i) => {
    const x = (i % TILESET_COLS) * TILE_SIZE;
    const y = Math.floor(i / TILESET_COLS) * TILE_SIZE;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.clip();
    drawTile(new Px(ctx, x, y), f.id, f.frame);
    ctx.restore();
    tileIndex.set(`${f.id}:${f.frame}`, i);
  });
  scene.textures.addCanvas(TILESET_KEY, canvas);
}

export const objectTextureKey = (id: string) => `obj_${id}`;

export function buildObjectTextures(scene: Phaser.Scene): void {
  for (const def of OBJECTS) {
    const key = objectTextureKey(def.id);
    if (scene.textures.exists(key)) continue;
    const frames = def.frames ?? 1;
    const canvas = createCanvas(def.w * frames, def.h);
    const ctx = canvas.getContext('2d')!;
    for (let f = 0; f < frames; f++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(f * def.w, 0, def.w, def.h);
      ctx.clip();
      drawObject(new Px(ctx, f * def.w, 0), def.id, f);
      ctx.restore();
    }
    const tex = scene.textures.addCanvas(key, canvas);
    if (!tex) continue;
    for (let f = 0; f < frames; f++) tex.add(f, 0, f * def.w, 0, def.w, def.h);
    if (frames > 1) {
      scene.anims.create({
        key: `${key}_anim`,
        frames: Array.from({ length: frames }, (_, f) => ({ key, frame: f })),
        frameRate: def.frameRate ?? 4,
        repeat: -1,
      });
    }
  }
}

/** Hilfstexturen: Schatten, Lichtkegel, Partikel, Hinweis-Pfeil. */
export function buildFxTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('shadow')) {
    const c = createCanvas(20, 8);
    const p = new Px(c.getContext('2d')!);
    p.ellipse(10, 4, 9, 3, 'rgba(40,28,50,0.28)');
    p.ellipse(10, 4, 7, 2, 'rgba(40,28,50,0.12)');
    scene.textures.addCanvas('shadow', c);
  }
  if (!scene.textures.exists('light')) {
    const size = 128;
    const c = createCanvas(size, size);
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    scene.textures.addCanvas('light', c);
  }
  if (!scene.textures.exists('spark')) {
    const c = createCanvas(5, 5);
    new Px(c.getContext('2d')!).rect(2, 0, 1, 5, '#fff7c2').rect(0, 2, 5, 1, '#fff7c2').px(2, 2, '#ffffff');
    scene.textures.addCanvas('spark', c);
  }
  if (!scene.textures.exists('dust')) {
    const c = createCanvas(3, 3);
    new Px(c.getContext('2d')!).rect(0, 1, 3, 1, 'rgba(230,220,200,0.8)').rect(1, 0, 1, 3, 'rgba(230,220,200,0.8)');
    scene.textures.addCanvas('dust', c);
  }
  if (!scene.textures.exists('arrow')) {
    const c = createCanvas(9, 7);
    const p = new Px(c.getContext('2d')!);
    p.sprite(0, 0, ['#########', '#wwwwwww#', '.#wwwww#.', '..#www#..', '...#w#...', '....#....', '.........'], { '#': '#3b2f3a', w: '#fbf7ee' });
    scene.textures.addCanvas('arrow', c);
  }
  if (!scene.textures.exists('pixel')) {
    const c = createCanvas(2, 2);
    new Px(c.getContext('2d')!).rect(0, 0, 2, 2, '#ffffff');
    scene.textures.addCanvas('pixel', c);
  }
}

export const charTextureKey = (a: Appearance) => `char_${appearanceKey(a)}`;
export const charAnimKey = (texKey: string, anim: CharAnim, dir: Facing | null) => `${texKey}:${anim}${dir ? `_${dir}` : ''}`;

/** Erzeugt (falls nötig) das Spritesheet und die Animationen für ein Aussehen. */
export function ensureCharacterTexture(scene: Phaser.Scene, a: Appearance): string {
  const key = charTextureKey(a);
  if (scene.textures.exists(key)) return key;
  const canvas = drawCharacterSheet(a);
  const tex = scene.textures.addCanvas(key, canvas);
  if (!tex) return key;
  for (const f of charFrameLayout()) tex.add(f.name, 0, f.col * CHAR_FRAME_W, f.row * CHAR_FRAME_H, CHAR_FRAME_W, CHAR_FRAME_H);
  for (const spec of CHAR_ANIMS) {
    const dirs = spec.directional ? CHAR_DIRS : [null];
    for (const d of dirs) {
      const animKey = charAnimKey(key, spec.key, d);
      if (scene.anims.exists(animKey)) continue;
      scene.anims.create({
        key: animKey,
        frames: Array.from({ length: spec.frames }, (_, i) => ({ key, frame: charFrameName(spec.key, d, i) })),
        frameRate: spec.frameRate,
        repeat: spec.repeat,
      });
    }
  }
  return key;
}

export const creatureTextureKey = (id: string) => `cr_${id}`;
export const creatureAnimKey = (id: string, anim: string) => `cr_${id}:${anim}`;

/** 2.0: Tiere, Fahrzeuge, Radfahrer und Effekte als Spritesheets inkl. Animationen. */
export function buildCreatureTextures(scene: Phaser.Scene): void {
  for (const spec of CREATURE_SHEETS) {
    const key = creatureTextureKey(spec.id);
    if (scene.textures.exists(key)) continue;
    const count = creatureFrameCount(spec);
    const canvas = createCanvas(spec.w * count, spec.h);
    const ctx = canvas.getContext('2d')!;
    for (let f = 0; f < count; f++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(f * spec.w, 0, spec.w, spec.h);
      ctx.clip();
      drawCreatureFrame(new Px(ctx, f * spec.w, 0), spec.id, f);
      ctx.restore();
    }
    const tex = scene.textures.addCanvas(key, canvas);
    if (!tex) continue;
    for (let f = 0; f < count; f++) tex.add(f, 0, f * spec.w, 0, spec.w, spec.h);
    for (const [anim, frames] of Object.entries(spec.anims)) {
      const ak = creatureAnimKey(spec.id, anim);
      if (scene.anims.exists(ak)) continue;
      scene.anims.create({ key: ak, frames: frames.map((frame) => ({ key, frame })), frameRate: spec.frameRate, repeat: -1 });
    }
  }
}
