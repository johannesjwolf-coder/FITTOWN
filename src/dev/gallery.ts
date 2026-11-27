/**
 * Entwickler-Galerie: rendert alle prozeduralen Grafiken zur visuellen Kontrolle (nur im Dev-Server: /gallery.html).
 * Query-Parameter: ?scale=3  ?only=tiles|objects|chars|icons|creatures  (&filter=prefix für Icons/Creatures)
 */
import { TILES } from '../data/tiles';
import { OBJECTS } from '../data/objects';
import { ITEMS } from '../data/items';
import { drawTile, drawObject, drawIcon, tileFrameNames, drawCharacterSheet, drawCreatureFrame, drawCharacterFrame } from '../game/art';
import type { CharAnim } from '../game/art/characterSpec';
import type { Facing } from '../types/game';
import { BADGE_ICON_IDS, MAP_ICON_IDS, STYLE_ICON_PREFIX, UI_ICON_IDS } from '../game/art/iconSpec';
import { CREATURE_SHEETS } from '../game/art/creatureSpec';
import { createCanvas, Px } from '../game/art/pixel';
import { CLOTHING_STYLES, DEFAULT_APPEARANCE } from '../data/appearance';
import { NPCS } from '../data/npcs';
import type { Appearance } from '../types/game';

const params = new URLSearchParams(location.search);
const scale = Number(params.get('scale') ?? 2);
const only = params.get('only');
const filter = params.get('filter');
const root = document.getElementById('root')!;

function section(title: string): HTMLElement {
  const h = document.createElement('h2');
  h.textContent = title;
  root.appendChild(h);
  const g = document.createElement('div');
  g.className = 'grid';
  root.appendChild(g);
  return g;
}

function figure(parent: HTMLElement, label: string, w: number, h: number, draw: (p: Px) => void, dark = false) {
  const base = createCanvas(w, h);
  draw(new Px(base.getContext('2d')!));
  const c = createCanvas(w * scale, h * scale);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, c.width, c.height);
  if (dark) c.className = 'dark';
  const f = document.createElement('figure');
  f.appendChild(c);
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  f.appendChild(cap);
  parent.appendChild(f);
}

if (!only || only === 'tiles') {
  const g = section('Tiles');
  for (const t of TILES) for (const fr of tileFrameNames(t)) figure(g, `${t.id}_${fr}`, 32, 32, (p) => drawTile(p, t.id, fr));
  // Autotile-Vorschau: 5×4 Wasser- und Laufbahnfläche
  for (const id of ['water', 'track']) {
    const pattern = ['......', '.####.', '.####.', '.##...', '......'];
    figure(g, `${id} area`, 6 * 32, 5 * 32, (p) => {
      pattern.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          const here = ch === '#';
          const at = (xx: number, yy: number) => pattern[yy]?.[xx] === '#';
          if (!here) drawTile(p.at(x * 32, y * 32), 'grass', '0');
          else {
            const m = (at(x, y - 1) ? 1 : 0) | (at(x + 1, y) ? 2 : 0) | (at(x, y + 1) ? 4 : 0) | (at(x - 1, y) ? 8 : 0);
            drawTile(p.at(x * 32, y * 32), id, `m${m}`);
          }
        }),
      );
    });
  }
}

if (!only || only === 'objects') {
  const g = section('Objekte');
  for (const o of OBJECTS) {
    if (filter && !o.id.startsWith(filter)) continue;
    const frames = o.frames ?? 1;
    for (let f = 0; f < frames; f++) figure(g, frames > 1 ? `${o.id}_${f}` : o.id, o.w, o.h, (p) => drawObject(p, o.id, f), o.layer === 'wall');
  }
}

const LOOKS: Appearance[] = [];

if (!only || only === 'chars' || only === 'charframes') {
  const g = section('Charaktere');
  const looks: Appearance[] = [
    DEFAULT_APPEARANCE,
    { ...DEFAULT_APPEARANCE, bodyType: 'slim', skinTone: 'skin5', hairStyle: 'long', hairColor: 'black', top: 'tank', topColor: 'coral', bottom: 'leggings', bottomColor: 'charcoal', accessory: 'headband', accessoryColor: 'mint' },
    { ...DEFAULT_APPEARANCE, bodyType: 'strong', skinTone: 'skin3', hairStyle: 'buzz', hairColor: 'blonde', top: 'hoodie', topColor: 'forest', bottom: 'shorts', bottomColor: 'sand', accessory: 'cap', accessoryColor: 'red', shoes: 'runners', shoesColor: 'sky' },
    ...NPCS.map((n) => n.appearance),
    { ...DEFAULT_APPEARANCE, bodyType: 'regular', skinTone: 'skin4', hairStyle: 'messy', hairColor: 'auburn', top: 'jersey', topColor: 'red', bottom: 'track_pants', bottomColor: 'navy', shoes: 'gold_sneakers', shoesColor: 'white', accessory: 'headphones', accessoryColor: 'mint' },
    { ...DEFAULT_APPEARANCE, bodyType: 'slim', skinTone: 'skin1', hairStyle: 'ponytail', hairColor: 'blonde', top: 'singlet', topColor: 'sky', bottom: 'shorts', bottomColor: 'charcoal', shoes: 'runners', shoesColor: 'coral', accessory: 'sunglasses', accessoryColor: 'charcoal' },
    { ...DEFAULT_APPEARANCE, bodyType: 'strong', skinTone: 'skin6', hairStyle: 'short', hairColor: 'black', top: 'chef_jacket', topColor: 'red', bottom: 'joggers', bottomColor: 'charcoal', accessory: 'chef_hat', accessoryColor: 'white' },
    { ...DEFAULT_APPEARANCE, bodyType: 'regular', skinTone: 'skin3', hairStyle: 'long', hairColor: 'rose', top: 'legend_hoodie', topColor: 'lilac', bottom: 'leggings', bottomColor: 'charcoal', shoes: 'gold_sneakers', accessory: 'laurel', accessoryColor: 'mustard' },
    { ...DEFAULT_APPEARANCE, bodyType: 'strong', skinTone: 'skin2', hairStyle: 'curly', hairColor: 'brown', top: 'tracksuit', topColor: 'forest', bottom: 'track_pants', bottomColor: 'forest', accessory: 'medal', accessoryColor: 'mustard' },
    { ...DEFAULT_APPEARANCE, bodyType: 'slim', skinTone: 'skin5', hairStyle: 'bun', hairColor: 'black', top: 'tank', topColor: 'mint', bottom: 'leggings', bottomColor: 'navy', accessory: 'bandana', accessoryColor: 'red' },
  ];
  LOOKS.push(...looks);
  if (only !== 'charframes')
    for (const a of looks) {
      const sheet = drawCharacterSheet(a);
      figure(g, `${a.bodyType}/${a.hairStyle}/${a.top}`, sheet.width, sheet.height, (p) => p.ctx.drawImage(sheet, 0, 0));
    }
  else {
    // Kompakte Vorschau: ausgewählte Frames je Look (?only=charframes&from=7)
    const from = Number(params.get('from') ?? 0);
    const frames: [CharAnim, Facing | null, number][] = [
      ['idle', 'down', 0],
      ['walk', 'down', 1],
      ['idle', 'left', 0],
      ['walk', 'left', 1],
      ['idle', 'right', 0],
      ['idle', 'up', 0],
      ['run', 'left', 1],
      ['train', null, 2],
      ['eat', null, 0],
      ['interact', 'down', 1],
    ];
    for (const a of looks.slice(from)) {
      const row = document.createElement('div');
      row.className = 'grid';
      g.appendChild(row);
      for (const [anim, dir, i] of frames) figure(row, `${a.top}/${a.accessory} ${anim}_${dir ?? ''}${i}`, 32, 48, (p) => drawCharacterFrame(p, a, anim, dir, i));
    }
  }
}

if (!only || only === 'icons') {
  const g = section('Icons');
  const styleIds = Object.values(CLOTHING_STYLES).flatMap((list) => list.map((s) => `${STYLE_ICON_PREFIX}${s.id}`));
  const ids = [...new Set([...ITEMS.map((i) => i.icon), ...UI_ICON_IDS, ...MAP_ICON_IDS, ...BADGE_ICON_IDS, ...styleIds])].filter((id) => !filter || id.startsWith(filter));
  for (const id of ids) figure(g, id, 16, 16, (p) => drawIcon(p, id), true);
}

if (!only || only === 'creatures') {
  const g = section('Creatures');
  for (const spec of CREATURE_SHEETS) {
    if (filter && !spec.id.startsWith(filter)) continue;
    for (const [anim, frames] of Object.entries(spec.anims))
      frames.forEach((f, i) => figure(g, `${spec.id} ${anim}${frames.length > 1 ? `:${i}` : ''}`, spec.w, spec.h, (p) => drawCreatureFrame(p, spec.id, f)));
  }
}
