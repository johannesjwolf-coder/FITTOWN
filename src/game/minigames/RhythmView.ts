/**
 * Darstellung des Rhythmus-Minigames (Bizepscurls).
 */
import Phaser from 'phaser';
import { audio } from '../../services/audioService';
import { charAnimKey } from '../textures';
import { GOOD_WINDOW, RhythmLogic } from './logic/rhythm';
import { JUDGE_TEXT, MG_COLORS, popText, text } from './MinigameUi';
import type { MinigameView, ViewArgs } from './types';

const HIT_X = 118;
const LANE_Y = 80;
const SPEED = 95;

export class RhythmView implements MinigameView {
  private logic: RhythmLogic;
  private g: Phaser.GameObjects.Graphics;
  private info: Phaser.GameObjects.Text;
  private char: Phaser.GameObjects.Sprite;
  private args: ViewArgs;
  private ringPulse = 0;
  private lastBeatIndex = -1;

  constructor(args: ViewArgs) {
    this.args = args;
    const { ctx, request } = args;
    this.logic = new RhythmLogic(request.reps, request.intensity, (Date.now() & 0xffff) + 3);
    const s = ctx.scene;
    s.add.rectangle(50, 140, 70, 6, MG_COLORS.panelDark).setOrigin(0.5);
    this.char = s.add.sprite(50, 138, args.charKey, 'train_0').setOrigin(0.5, 45 / 48).setScale(2);
    this.char.play(charAnimKey(args.charKey, 'train', null));
    this.char.anims.pause();
    text(ctx, 104, 46, 'Drücke im Takt, sobald eine Note den goldenen Ring erreicht!', 7, '#5a4a52', 'left', 160);
    this.g = s.add.graphics();
    this.info = text(ctx, 104, 104, '', 9);
  }

  get finished() {
    return this.logic.finished;
  }

  update(dt: number) {
    const missed = this.logic.update(dt);
    if (missed.length) {
      popText(this.args.ctx, 190, 30, JUDGE_TEXT.miss.s, JUDGE_TEXT.miss.c);
      audio.play('miss');
    }
    // Metronom-Klick auf jede Note
    const idx = this.logic.notes.findIndex((n) => n.time > this.logic.time) - 1;
    if (idx >= 0 && idx !== this.lastBeatIndex) {
      this.lastBeatIndex = idx;
      audio.play('beat');
    }
    this.ringPulse = Math.max(0, this.ringPulse - dt * 4);
    this.draw();
  }

  private draw() {
    const g = this.g;
    const L = this.logic;
    g.clear();
    g.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(100, LANE_Y - 13, 166, 26, 6);
    g.fillStyle(0x4a4553, 1).fillRoundedRect(102, LANE_Y - 11, 162, 22, 5);
    for (let x = 140; x < 264; x += 24) g.fillStyle(0x5a5463, 1).fillRect(x, LANE_Y - 9, 1, 18);
    const r = 9 + this.ringPulse * 3;
    g.lineStyle(3, MG_COLORS.gold, 1).strokeCircle(HIT_X, LANE_Y, r);
    g.lineStyle(1, MG_COLORS.white, 0.6).strokeCircle(HIT_X, LANE_Y, r - 3);
    for (const n of L.notes) {
      if (n.judged && n.judged !== 'miss') continue;
      const x = HIT_X + (n.time - L.time) * SPEED;
      if (x > 262 || x < 104) continue;
      const c = n.judged === 'miss' ? MG_COLORS.red : Math.abs(n.time - L.time) < GOOD_WINDOW ? MG_COLORS.green : MG_COLORS.sky;
      g.fillStyle(MG_COLORS.ink, 1).fillCircle(x, LANE_Y, 7);
      g.fillStyle(c, 1).fillCircle(x, LANE_Y, 5.5);
      g.fillStyle(0xffffff, 0.5).fillCircle(x - 2, LANE_Y - 2, 1.5);
    }
    this.info.setText(`Treffer ${L.hits} / ${L.notes.length}   ·   Perfekt: ${L.perfect}`);
  }

  press() {
    if (this.logic.finished) return;
    const { judgement } = this.logic.press();
    const jt = JUDGE_TEXT[judgement];
    popText(this.args.ctx, 190, 30, jt.s, jt.c);
    audio.play(judgement === 'miss' ? 'miss' : judgement === 'perfect' ? 'perfect' : 'good');
    if (judgement !== 'miss') {
      this.ringPulse = 1;
      this.char.anims.resume();
      this.args.ctx.scene.time.delayedCall(Math.min(600, this.logic.beat * 900), () => this.char.anims.pause());
    }
  }

  release() {}
  choose() {}

  outcome() {
    const L = this.logic;
    const req = this.args.request;
    const total = L.notes.length;
    return {
      outcome: {
        kind: 'set' as const,
        result: { exerciseId: req.exerciseId ?? '', loadIndex: req.loadIndex ?? 0, reps: L.hits, perfect: L.perfect, misses: total - L.hits },
      },
      summary: `${L.hits} / ${total} im Takt · ${L.perfect} perfekt`,
      success: L.hits >= Math.ceil(total * 0.6),
    };
  }
}
