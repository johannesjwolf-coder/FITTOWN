/**
 * Darstellung des Sortier-Minigames (Supermarkt-Schicht "Regale einräumen").
 */
import Phaser from 'phaser';
import { getItem } from '../../data/items';
import { audio } from '../../services/audioService';
import { renderIconCanvas } from '../art';
import { BIN_LABELS, BINS, SortingLogic, type Bin } from './logic/sorting';
import { MG_COLORS, popText, text } from './MinigameUi';
import type { MinigameView, ViewArgs } from './types';

export class SortingView implements MinigameView {
  private logic: SortingLogic;
  private icon: Phaser.GameObjects.Image;
  private name: Phaser.GameObjects.Text;
  private g: Phaser.GameObjects.Graphics;
  private info: Phaser.GameObjects.Text;
  private args: ViewArgs;
  private shownIndex = -1;

  constructor(args: ViewArgs) {
    this.args = args;
    const { ctx, request } = args;
    this.logic = new SortingLogic(request.reps, request.intensity, (Date.now() & 0xffff) + 5);
    const s = ctx.scene;
    text(ctx, 140, 34, 'Ordne jeden Artikel dem richtigen Regal zu!', 7, '#5a4a52', 'center');
    this.g = s.add.graphics();
    this.icon = s.add.image(140, 82, this.iconKey(this.logic.current?.itemId ?? 'fruit')).setScale(3);
    this.name = text(ctx, 140, 110, '', 10, '#2b2433', 'center');
    this.info = text(ctx, 140, 150, '', 8, '#5a4a52', 'center');
    // Regal-Legende
    text(ctx, 140, 128, BINS.map((b) => BIN_LABELS[b]).join('  ·  '), 7, '#5a4a52', 'center');
    this.refresh();
  }

  private iconKey(itemId: string) {
    const key = `icon_${itemId}`;
    const tex = this.args.ctx.scene.textures;
    if (!tex.exists(key)) tex.addCanvas(key, renderIconCanvas(getItem(itemId)?.icon ?? itemId, 1));
    return key;
  }

  private refresh() {
    const cur = this.logic.current;
    if (cur && this.shownIndex !== this.logic.index) {
      this.shownIndex = this.logic.index;
      this.icon.setTexture(this.iconKey(cur.itemId)).setScale(2.2);
      this.args.ctx.scene.tweens.add({ targets: this.icon, scale: 3, duration: 140, ease: 'Back.easeOut' });
      this.name.setText(getItem(cur.itemId)?.name ?? '');
    }
    if (!cur) {
      this.icon.setVisible(false);
      this.name.setText('Fertig!');
    }
    this.info.setText(`Artikel ${Math.min(this.logic.index + 1, this.logic.items.length)} / ${this.logic.items.length}  ·  Richtig: ${this.logic.correct}`);
  }

  get finished() {
    return this.logic.finished;
  }

  update(dt: number) {
    if (this.logic.update(dt) === 'timeout') {
      popText(this.args.ctx, 140, 54, 'ZU LANGSAM', '#d0573f');
      audio.play('miss');
    }
    const g = this.g;
    g.clear();
    if (!this.logic.finished) {
      const frac = Math.max(0, this.logic.timeLeft / this.logic.timePerItem);
      g.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(98, 58, 84, 6, 3);
      g.fillStyle(frac < 0.3 ? MG_COLORS.red : MG_COLORS.gold, 1).fillRect(100, 59, 80 * frac, 4);
    }
    this.refresh();
  }

  press() {}
  release() {}

  choose(dir: -1 | 0 | 1) {
    if (this.logic.finished) return;
    const bin: Bin = dir === -1 ? 'cool' : dir === 0 ? 'produce' : 'dry';
    const ok = this.logic.choose(bin);
    if (ok === null) return;
    popText(this.args.ctx, 140, 54, ok ? 'RICHTIG!' : 'FALSCHES REGAL', ok ? '#6fbf73' : '#d0573f');
    audio.play(ok ? 'good' : 'miss');
    this.refresh();
  }

  outcome() {
    const L = this.logic;
    return {
      outcome: { kind: 'sorting' as const, result: { correct: L.correct, total: L.items.length } },
      summary: `${L.correct} / ${L.items.length} richtig einsortiert`,
      success: L.correct >= L.items.length * 0.5,
    };
  }
}
