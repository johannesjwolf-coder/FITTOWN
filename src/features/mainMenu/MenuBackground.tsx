import { memo, useEffect, useRef } from 'react';
import { drawObject, drawTile } from '../../game/art';
import { OBJECT_MAP } from '../../data/objects';
import { createCanvas, mulberry32, Px } from '../../game/art/pixel';

const W = 40;
const H = 14;
const T = 32;

const OBJECTS: [string, number, number, number?][] = [
  ['tree_round', 0, 0],
  ['house_home', 2, 1],
  ['bush_flower', 9, 5],
  ['lamp_post', 10, 4],
  ['tree_pine', 11, 0],
  ['gym_building', 13, 0],
  ['plant_pot', 13, 5],
  ['lamp_post', 23, 4],
  ['tree_blossom', 24, 1],
  ['market_building', 26, 1],
  ['bush', 35, 5],
  ['tree_round', 36, 1],
  ['flower_bed', 38, 5],
  ['park_bench', 5, 12],
  ['lamp_post', 16, 9],
  ['fountain', 20, 11],
  ['tree_round', 27, 10],
  ['park_bench', 32, 12],
  ['bush_flower', 2, 11],
  ['trash_bin', 11, 11],
  ['tree_blossom', 37, 10],
  ['flower_bed', 8, 12],
];

/** Zeichnet einen Streifen der Stadt (nahtlos wiederholbar). */
function drawStrip(): HTMLCanvasElement {
  const c = createCanvas(W * T, H * T);
  const p = new Px(c.getContext('2d')!);
  const rand = mulberry32(42);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let id = 'grass';
      let frame = String(Math.floor(rand() * 4));
      if (y === 6 || y === 10) {
        id = 'sidewalk';
        frame = '0';
      } else if (y >= 7 && y <= 9) {
        id = 'road';
        frame = String((x * 7 + y * 3) % 3);
      } else if (rand() < 0.08) {
        id = 'grass_flowers';
        frame = String(Math.floor(rand() * 3));
      }
      try {
        drawTile(p.at(x * T, y * T), id, frame);
      } catch {
        p.rect(x * T, y * T, T, T, '#7fb85e');
      }
    }
  const sorted = [...OBJECTS].sort((a, b) => a[2] * T + (OBJECT_MAP[a[0]]?.h ?? 0) - (b[2] * T + (OBJECT_MAP[b[0]]?.h ?? 0)));
  for (const [id, x, y, frame] of sorted) {
    try {
      drawObject(p.at(x * T, y * T), id, frame ?? 0);
    } catch {
      /* ignorieren */
    }
  }
  return c;
}

/** Langsam vorbeiziehende Stadtansicht als Hauptmenü-Hintergrund. */
export const MenuBackground = memo(function MenuBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    const strip = drawStrip();
    target.width = strip.width * 2;
    target.height = strip.height;
    const ctx = target.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(strip, 0, 0);
    ctx.drawImage(strip, strip.width, 0);
  }, []);
  return (
    <div className="menu-bg" aria-hidden>
      <div className="menu-bg-track">
        <canvas ref={ref} className="menu-bg-canvas pixelated" />
      </div>
      <div className="menu-bg-cloud c1" />
      <div className="menu-bg-cloud c2" />
      <div className="menu-bg-cloud c3" />
      <div className="menu-bg-vignette" />
    </div>
  );
});
