/**
 * Tag-Nacht-Zyklus: Multiplikations-Overlay für die Lichtstimmung und additive Lichtkegel bei Nacht.
 */
import Phaser from 'phaser';
import type { LightSource } from './MapBuilder';
import { DEPTH } from './MapBuilder';

interface Key {
  m: number;
  c: [number, number, number];
  d: number;
}

const NIGHT: [number, number, number] = [92, 104, 170];
const KEYS: Key[] = [
  { m: 0, c: NIGHT, d: 1 },
  { m: 270, c: NIGHT, d: 1 },
  { m: 360, c: [196, 164, 196], d: 0.55 },
  { m: 450, c: [255, 244, 236], d: 0.05 },
  { m: 510, c: [255, 255, 255], d: 0 },
  { m: 990, c: [255, 255, 255], d: 0 },
  { m: 1110, c: [255, 222, 186], d: 0.15 },
  { m: 1200, c: [200, 150, 170], d: 0.55 },
  { m: 1290, c: NIGHT, d: 1 },
  { m: 1440, c: NIGHT, d: 1 },
];

/** Lichtfarbe und Dunkelheit (0…1) für eine Uhrzeit. */
export function lightAt(minutes: number): { color: [number, number, number]; darkness: number } {
  const m = ((minutes % 1440) + 1440) % 1440;
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i];
    const b = KEYS[i + 1];
    if (m >= a.m && m <= b.m) {
      const t = (m - a.m) / Math.max(1, b.m - a.m);
      return {
        color: [a.c[0] + (b.c[0] - a.c[0]) * t, a.c[1] + (b.c[1] - a.c[1]) * t, a.c[2] + (b.c[2] - a.c[2]) * t],
        darkness: a.d + (b.d - a.d) * t,
      };
    }
  }
  return { color: [255, 255, 255], darkness: 0 };
}

export class DayNight {
  private overlay: Phaser.GameObjects.Rectangle;
  private glows: { img: Phaser.GameObjects.Image; base: number; phase: number }[] = [];
  private outdoor: boolean;
  private lastKey = -1;

  constructor(scene: Phaser.Scene, width: number, height: number, lights: LightSource[], outdoor: boolean) {
    this.outdoor = outdoor;
    this.overlay = scene.add
      .rectangle(-64, -64, width + 128, height + 128, 0xffffff)
      .setOrigin(0, 0)
      .setBlendMode(Phaser.BlendModes.MULTIPLY)
      .setDepth(DEPTH.overlay);
    if (outdoor) {
      lights.forEach((l, i) => {
        const img = scene.add
          .image(l.x, l.y, 'light')
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(l.color)
          .setScale((l.radius * 2) / 128)
          .setAlpha(0)
          .setDepth(DEPTH.glow);
        this.glows.push({ img, base: (l.radius * 2) / 128, phase: i * 1.7 });
      });
    }
  }

  update(minutes: number, time: number) {
    const { color, darkness } = lightAt(minutes);
    let [r, g, b] = color;
    let d = darkness;
    if (!this.outdoor) {
      // Innenräume: gedämpfte, warme Variante
      r = 255 - (255 - r) * 0.35;
      g = 255 - (255 - g) * 0.4;
      b = 255 - (255 - b) * 0.3;
      d = 0;
    }
    const key = Math.round(r) * 65536 + Math.round(g) * 256 + Math.round(b);
    if (key !== this.lastKey) {
      this.overlay.setFillStyle(key);
      this.overlay.setVisible(key !== 0xffffff);
      this.lastKey = key;
    }
    const on = d > 0.25 ? Math.min(1, (d - 0.25) / 0.5) : 0;
    for (const gl of this.glows) {
      const flicker = 1 + Math.sin(time / 420 + gl.phase) * 0.03;
      gl.img.setAlpha(on * 0.55).setScale(gl.base * flicker);
      gl.img.setVisible(on > 0);
    }
  }

  get isNight(): boolean {
    return this.glows.length > 0 && this.glows[0].img.visible;
  }
}
