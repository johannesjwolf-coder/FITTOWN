/**
 * Kleine prozedurale Texturen für die lebendige Welt: Sprechblasen, Navigationspfeil, Zielfahne.
 */
import type Phaser from 'phaser';
import { createCanvas, PAL, Px } from '../art/pixel';
import { drawText, textWidth } from '../art/font';

function bubble(scene: Phaser.Scene, key: string, label: string | null) {
  if (scene.textures.exists(key)) return;
  const tw = label ? textWidth(label) : 9;
  const w = tw + 8;
  const h = 13;
  const c = createCanvas(w, h + 4);
  const p = new Px(c.getContext('2d')!);
  // Rahmen + Füllung mit runden Ecken
  p.roundRect(0, 0, w, h, PAL.outline, 2);
  p.roundRect(1, 1, w - 2, h - 2, PAL.white, 2);
  // Schwänzchen
  p.rect(4, h - 1, 4, 1, PAL.white).px(4, h, PAL.outline).rect(5, h, 2, 1, PAL.white).px(7, h, PAL.outline);
  p.px(5, h + 1, PAL.outline).px(6, h + 1, PAL.outline);
  if (label) drawText(p, label, 4, 3, PAL.outline);
  else for (let i = 0; i < 3; i++) p.rect(3 + i * 3, 6, 2, 2, PAL.outlineSoft);
  scene.textures.addCanvas(key, c);
}

export function ensureWorldTextures(scene: Phaser.Scene): void {
  bubble(scene, 'wb_dots', null);
  bubble(scene, 'wb_quak', 'QUAK!');
  bubble(scene, 'wb_ups', 'UPS!');
  bubble(scene, 'wb_hi', 'HI!');
  bubble(scene, 'wb_wuff', 'WUFF!');
  bubble(scene, 'wb_miau', 'MIAU');
  bubble(scene, 'wb_excl', '!');
  if (!scene.textures.exists('nav_arrow')) {
    // Pfeil nach rechts, doppelte Auflösung (wird mit 0.5 skaliert → sauberer beim Drehen)
    const c = createCanvas(28, 28);
    const p = new Px(c.getContext('2d')!);
    const ink = PAL.outline;
    const fill = '#ffd36b';
    for (let i = 0; i < 12; i++) {
      p.rect(8 + i, 14 - (12 - i) + 1, 1, (12 - i) * 2 - 1, ink);
    }
    for (let i = 0; i < 10; i++) p.rect(9 + i, 14 - (10 - i) + 1, 1, (10 - i) * 2 - 1, fill);
    p.rect(2, 10, 8, 9, ink).rect(3, 11, 7, 7, fill);
    p.rect(10, 12, 4, 2, '#fff2b8');
    scene.textures.addCanvas('nav_arrow', c);
  }
  if (!scene.textures.exists('nav_flag')) {
    const c = createCanvas(12, 18);
    const p = new Px(c.getContext('2d')!);
    p.rect(2, 1, 2, 17, PAL.outline).rect(3, 1, 1, 16, PAL.metalLight);
    p.rect(4, 1, 7, 6, PAL.outline).rect(4, 2, 6, 4, PAL.red).rect(4, 2, 6, 1, PAL.orange);
    p.ellipse(3, 17, 3, 1, 'rgba(40,30,50,0.3)');
    scene.textures.addCanvas('nav_flag', c);
  }
}
