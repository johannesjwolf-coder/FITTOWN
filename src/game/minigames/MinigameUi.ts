/**
 * Kleine UI-Bausteine für Minigames (Texte, Buttons, Panels) im logischen Koordinatensystem der Minigame-Szene.
 */
import Phaser from 'phaser';

export const MG_W = 280;
export const MG_PANEL_H = 176;
export const MG_H = 226;

export const MG_COLORS = {
  panel: 0xf4ead2,
  panelDark: 0xe2d3b0,
  ink: 0x2b2433,
  inkSoft: 0x5a4a52,
  green: 0x6fbf73,
  greenDark: 0x4a9a52,
  gold: 0xf2c94c,
  red: 0xd0573f,
  sky: 0x6fa8d6,
  track: 0x3f3d47,
  white: 0xfbf7ee,
};

export const FONT = '"FT Pixel", "Nunito", monospace';

export interface MgContext {
  scene: Phaser.Scene;
  /** Auflösungsfaktor für scharfe Texte. */
  res: number;
}

export function text(
  ctx: MgContext,
  x: number,
  y: number,
  s: string,
  size = 9,
  color = '#2b2433',
  align: 'left' | 'center' | 'right' = 'left',
  wrapWidth?: number,
) {
  const t = ctx.scene.add.text(x, y, s, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    align,
    wordWrap: wrapWidth ? { width: wrapWidth, useAdvancedWrap: true } : undefined,
  });
  t.setResolution(ctx.res);
  if (align === 'center') t.setOrigin(0.5, 0);
  if (align === 'right') t.setOrigin(1, 0);
  return t;
}

export function panel(ctx: MgContext, x: number, y: number, w: number, h: number, fill = MG_COLORS.panel) {
  const g = ctx.scene.add.graphics();
  g.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 7);
  g.fillStyle(fill, 1).fillRoundedRect(x, y, w, h, 6);
  g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 3, y + 2, w - 6, 3, 2);
  return g;
}

export interface MgButton {
  container: Phaser.GameObjects.Container;
  setLabel: (s: string) => void;
  setPressed: (p: boolean) => void;
  setEnabled: (e: boolean) => void;
}

/** Grosser, touchfreundlicher Button. onDown/onUp für Halten (Laufband). */
export function button(
  ctx: MgContext,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts: { color?: number; onDown?: () => void; onUp?: () => void; size?: number } = {},
): MgButton {
  const color = opts.color ?? MG_COLORS.green;
  const g = ctx.scene.add.graphics();
  const t = text(ctx, w / 2, h / 2 - (opts.size ?? 10) * 0.65, label, opts.size ?? 10, '#fbf7ee', 'center');
  t.setStroke('#2b2433', 3);
  let pressed = false;
  let enabled = true;
  const draw = () => {
    g.clear();
    const off = pressed ? 2 : 0;
    g.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(-2, -2, w + 4, h + 4, 7);
    g.fillStyle(Phaser.Display.Color.ValueToColor(color).darken(25).color, 1).fillRoundedRect(0, 2, w, h - 2, 6);
    g.fillStyle(enabled ? color : 0x9a9aa3, 1).fillRoundedRect(0, off, w, h - 3, 6);
    g.fillStyle(0xffffff, 0.25).fillRoundedRect(3, off + 2, w - 6, 3, 2);
    t.setY(h / 2 - (opts.size ?? 10) * 0.65 + off - 1);
  };
  draw();
  const container = ctx.scene.add.container(x, y, [g, t]);
  container.setSize(w, h);
  const zone = ctx.scene.add.zone(w / 2, h / 2, w + 8, h + 8).setInteractive({ useHandCursor: true });
  container.add(zone);
  zone.on('pointerdown', () => {
    if (!enabled) return;
    pressed = true;
    draw();
    opts.onDown?.();
  });
  const up = () => {
    if (!pressed) return;
    pressed = false;
    draw();
    opts.onUp?.();
  };
  zone.on('pointerup', up);
  zone.on('pointerout', up);
  return {
    container,
    setLabel: (s) => t.setText(s),
    setPressed: (p) => {
      pressed = p;
      draw();
    },
    setEnabled: (e) => {
      enabled = e;
      draw();
    },
  };
}

/** Kurzes, aufpoppendes Feedback ("PERFEKT!"). */
export function popText(ctx: MgContext, x: number, y: number, s: string, color: string) {
  const t = text(ctx, x, y, s, 12, color, 'center').setStroke('#2b2433', 3);
  t.setScale(0.6);
  ctx.scene.tweens.add({ targets: t, scale: 1, duration: 120, ease: 'Back.easeOut' });
  ctx.scene.tweens.add({ targets: t, y: y - 14, alpha: 0, delay: 380, duration: 380, onComplete: () => t.destroy() });
  return t;
}

export const JUDGE_TEXT = {
  perfect: { s: 'PERFEKT!', c: '#f2c94c' },
  good: { s: 'GUT!', c: '#6fbf73' },
  miss: { s: 'DANEBEN', c: '#d0573f' },
} as const;
