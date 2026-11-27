/**
 * Darstellung des Timing-Minigames (Bankdrücken, Latzug).
 */
import { EXERCISE_MAP } from '../../data/exercises';
import { audio } from '../../services/audioService';
import { charAnimKey } from '../textures';
import { TimingLogic } from './logic/timing';
import { JUDGE_TEXT, MG_COLORS, popText, text } from './MinigameUi';
import type { MinigameView, ViewArgs } from './types';
import Phaser from 'phaser';

const BAR_X = 108;
const BAR_W = 156;
const BAR_Y = 78;
const BAR_H = 14;

export class TimingView implements MinigameView {
  private logic: TimingLogic;
  private g: Phaser.GameObjects.Graphics;
  private pips: Phaser.GameObjects.Graphics;
  private repText: Phaser.GameObjects.Text;
  private char: Phaser.GameObjects.Sprite;
  private barbell: Phaser.GameObjects.Graphics;
  private cooldown = 0;
  private results: ('perfect' | 'good' | 'miss')[] = [];
  private args: ViewArgs;

  constructor(args: ViewArgs) {
    this.args = args;
    const { ctx, request } = args;
    this.logic = new TimingLogic({ reps: request.reps, intensity: request.intensity }, (Date.now() & 0xffff) + 1);
    const ex = request.exerciseId ? EXERCISE_MAP[request.exerciseId] : undefined;
    const s = ctx.scene;
    // Figur mit Hantelstange
    s.add.rectangle(50, 140, 70, 6, MG_COLORS.panelDark).setOrigin(0.5);
    this.char = s.add.sprite(50, 138, args.charKey, 'train_0').setOrigin(0.5, 45 / 48).setScale(2);
    this.char.play(charAnimKey(args.charKey, 'train', null));
    this.char.anims.pause();
    this.barbell = s.add.graphics();
    this.drawBarbell(0);
    text(ctx, BAR_X, 46, ex?.pose === 'pull' ? 'Ziehen, wenn der Marker im grünen Feld ist – Gold ist perfekt!' : 'Drücken, wenn der Marker im grünen Feld ist – Gold ist perfekt!', 7, '#5a4a52', 'left', 158);
    this.g = s.add.graphics();
    this.pips = s.add.graphics();
    this.repText = text(ctx, BAR_X, 104, '', 9, '#2b2433');
    this.redraw();
  }

  private drawBarbell(lift: number) {
    const b = this.barbell;
    b.clear();
    const y = 92 - lift * 16;
    b.fillStyle(MG_COLORS.inkSoft, 1).fillRect(20, y, 60, 3);
    b.fillStyle(MG_COLORS.ink, 1).fillRect(16, y - 6, 6, 15).fillRect(78, y - 6, 6, 15);
    b.fillStyle(MG_COLORS.red, 1).fillRect(17, y - 5, 4, 13).fillRect(79, y - 5, 4, 13);
  }

  get finished() {
    return this.logic.finished && this.cooldown <= 0;
  }

  private redraw() {
    const g = this.g;
    const L = this.logic;
    g.clear();
    g.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(BAR_X - 2, BAR_Y - 2, BAR_W + 4, BAR_H + 4, 4);
    g.fillStyle(0x4a4553, 1).fillRect(BAR_X, BAR_Y, BAR_W, BAR_H);
    const zx = BAR_X + (L.zoneCenter - L.zoneHalf) * BAR_W;
    g.fillStyle(MG_COLORS.green, 1).fillRect(zx, BAR_Y, L.zoneHalf * 2 * BAR_W, BAR_H);
    const px = BAR_X + (L.zoneCenter - L.perfectHalf) * BAR_W;
    g.fillStyle(MG_COLORS.gold, 1).fillRect(px, BAR_Y, L.perfectHalf * 2 * BAR_W, BAR_H);
    const mx = Math.round(BAR_X + L.pos * BAR_W);
    g.fillStyle(MG_COLORS.white, 1).fillRect(mx - 1, BAR_Y - 4, 3, BAR_H + 8);
    g.fillStyle(MG_COLORS.ink, 1).fillTriangle(mx - 5, BAR_Y - 10, mx + 5, BAR_Y - 10, mx, BAR_Y - 4);
    // Fortschritts-Punkte
    const p = this.pips;
    p.clear();
    const n = L.reps;
    const gap = Math.min(14, BAR_W / n);
    for (let i = 0; i < n; i++) {
      const r = this.results[i];
      const c = r === 'perfect' ? MG_COLORS.gold : r === 'good' ? MG_COLORS.green : r === 'miss' ? MG_COLORS.red : 0xcfc2a2;
      p.fillStyle(MG_COLORS.ink, 1).fillCircle(BAR_X + 4 + i * gap, 126, 4.5);
      p.fillStyle(c, 1).fillCircle(BAR_X + 4 + i * gap, 126, 3.5);
    }
    this.repText.setText(`Wiederholung ${Math.min(L.done + 1, n)} / ${n}   ·   Perfekt: ${L.perfect}`);
  }

  update(dt: number) {
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      const t = Math.max(0, this.cooldown / 0.45);
      const lift = Math.sin((1 - t) * Math.PI);
      if (this.results.at(-1) !== 'miss') this.drawBarbell(lift);
      return;
    }
    this.logic.update(dt);
    this.redraw();
  }

  press() {
    if (this.cooldown > 0 || this.logic.finished) return;
    const j = this.logic.press();
    this.results.push(j);
    const jt = JUDGE_TEXT[j];
    popText(this.args.ctx, 186, 30, jt.s, jt.c);
    audio.play(j === 'miss' ? 'miss' : j === 'perfect' ? 'perfect' : 'good');
    if (j !== 'miss') {
      audio.play('lift');
      this.char.anims.resume();
      this.args.ctx.scene.time.delayedCall(420, () => this.char.anims.pause());
    } else this.args.ctx.scene.cameras.main.shake(120, 0.004);
    this.cooldown = 0.45;
    this.redraw();
  }

  release() {}
  choose() {}

  outcome() {
    const L = this.logic;
    const req = this.args.request;
    return {
      outcome: {
        kind: 'set' as const,
        result: { exerciseId: req.exerciseId ?? '', loadIndex: req.loadIndex ?? 0, reps: L.hits, perfect: L.perfect, misses: L.misses },
      },
      summary: `${L.hits} / ${L.reps} Wiederholungen · ${L.perfect} perfekt`,
      success: L.hits >= Math.ceil(L.reps * 0.6),
    };
  }
}
