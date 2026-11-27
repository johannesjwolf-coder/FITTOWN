/**
 * Overlay-Szene für alle Minigames. Wählt die passende Ansicht, verarbeitet Tastatur/Touch und meldet das
 * Ergebnis über uiStore.finishMinigame() an die App zurück.
 */
import Phaser from 'phaser';
import { EXERCISE_MAP } from '../../data/exercises';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore, type MinigameRequest } from '../../stores/uiStore';
import { audio } from '../../services/audioService';
import { ensureCharacterTexture } from '../textures';
import { button, MG_COLORS, MG_H, MG_PANEL_H, MG_W, panel, popText, text, type MgButton, type MgContext } from '../minigames/MinigameUi';
import type { MinigameView } from '../minigames/types';
import { TimingView } from '../minigames/TimingView';
import { RhythmView } from '../minigames/RhythmView';
import { EnduranceView } from '../minigames/EnduranceView';
import { SortingView } from '../minigames/SortingView';

interface MinigameSceneData {
  request: MinigameRequest;
  id: number;
}

type Phase = 'ready' | 'play' | 'done';

export class MinigameScene extends Phaser.Scene {
  private request!: MinigameRequest;
  private runId = 0;
  private view!: MinigameView;
  private phase: Phase = 'ready';
  private readyTime = 0;
  private doneTime = 0;
  private countdown!: Phaser.GameObjects.Text;
  private ctxMg!: MgContext;
  private mainBtn: MgButton | null = null;
  private keyHandlers: { key: string; fn: (e: KeyboardEvent) => void; up?: boolean }[] = [];
  private reported = false;

  constructor() {
    super('Minigame');
  }

  init(data: MinigameSceneData) {
    this.request = data.request;
    this.runId = data.id;
    this.phase = 'ready';
    this.readyTime = 0;
    this.doneTime = 0;
    this.mainBtn = null;
    this.keyHandlers = [];
    this.reported = false;
  }

  create() {
    const res = Math.min(6, this.layoutZoom() * (window.devicePixelRatio || 1));
    this.ctxMg = { scene: this, res };
    this.applyLayout();
    this.scale.on('resize', this.applyLayout, this);

    // Abdunkeln der Welt
    this.add.rectangle(-2000, -2000, 4280, 4226, 0x1d1820, 0.6).setOrigin(0, 0);
    panel(this.ctxMg, 0, 0, MG_W, MG_PANEL_H);

    const req = this.request;
    const ex = req.exerciseId ? EXERCISE_MAP[req.exerciseId] : undefined;
    const load = ex ? ex.loads[req.loadIndex ?? 0] : undefined;
    const title = req.type === 'sorting' ? 'Schicht: Regale einräumen' : `${ex?.name ?? 'Training'}${load ? ` · ${load.value} ${ex?.unit}` : ''}`;
    text(this.ctxMg, 12, 9, title, 12, '#2b2433');
    // Abbrechen
    const close = text(this.ctxMg, MG_W - 12, 8, '✕', 13, '#5a4a52', 'right').setInteractive({ useHandCursor: true });
    close.on('pointerdown', () => this.abort());

    const game = useGameStore.getState().game;
    const charKey = ensureCharacterTexture(this, game!.player.appearance);
    const args = { ctx: this.ctxMg, request: req, charKey };
    if (req.type === 'timing') this.view = new TimingView(args);
    else if (req.type === 'rhythm') this.view = new RhythmView(args);
    else if (req.type === 'endurance') this.view = new EnduranceView(args);
    else this.view = new SortingView(args);

    this.createButtons();
    this.countdown = text(this.ctxMg, MG_W / 2, 60, 'Bereit?', 22, '#fbf7ee', 'center').setStroke('#2b2433', 5).setDepth(10);
    this.bindKeys();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
    audio.play('open');
  }

  private layoutZoom() {
    const w = this.scale.width;
    const h = this.scale.height;
    return Math.max(1, Math.min(5, Math.min((w * 0.96) / MG_W, (h * 0.94) / MG_H)));
  }

  private applyLayout() {
    const cam = this.cameras.main;
    cam.setZoom(this.layoutZoom());
    cam.centerOn(MG_W / 2, MG_H / 2);
  }

  private createButtons() {
    const y = MG_PANEL_H + 12;
    const h = 36;
    const c = this.ctxMg;
    if (this.request.type === 'sorting') {
      const w = 88;
      const labels = ['◀ Kühl (A)', '▼ Obst (S)', 'Trocken (D) ▶'];
      const colors = [MG_COLORS.sky, MG_COLORS.green, 0xe8904a];
      ([-1, 0, 1] as const).forEach((dir, i) => {
        button(c, i * (w + 8), y, w, h, labels[i], { color: colors[i], size: 9, onDown: () => this.phase === 'play' && this.view.choose(dir) });
      });
      return;
    }
    const label = this.request.type === 'endurance' ? 'HALTEN: TEMPO' : this.request.type === 'rhythm' ? 'TAKT! (Leertaste)' : 'JETZT! (Leertaste)';
    this.mainBtn = button(c, 0, y, MG_W, h, label, {
      color: this.request.type === 'endurance' ? MG_COLORS.sky : MG_COLORS.green,
      size: 11,
      onDown: () => this.phase === 'play' && this.view.press(),
      onUp: () => this.view.release(),
    });
  }

  private bindKeys() {
    const add = (fn: (e: KeyboardEvent) => void, up = false) => {
      const type = up ? 'keyup' : 'keydown';
      window.addEventListener(type, fn);
      this.keyHandlers.push({ key: type, fn, up });
    };
    add((e) => {
      if (e.repeat) {
        if (e.code === 'Space') e.preventDefault();
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.abort();
        return;
      }
      if (this.phase === 'done' && (e.code === 'Space' || e.code === 'Enter')) {
        this.report();
        return;
      }
      if (this.phase !== 'play') return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.mainBtn?.setPressed(true);
        this.view.press();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.view.choose(-1);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.view.choose(0);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.view.choose(1);
    });
    add((e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        this.mainBtn?.setPressed(false);
        this.view.release();
      }
    }, true);
    // Tippen auf das Spielfeld zählt als Hauptaktion (Timing/Rhythmus/Ausdauer)
    if (this.request.type !== 'sorting') {
      const zone = this.add.zone(MG_W / 2, MG_PANEL_H / 2 + 14, MG_W, MG_PANEL_H - 28).setInteractive();
      zone.on('pointerdown', () => this.phase === 'play' && this.view.press());
      zone.on('pointerup', () => this.view.release());
      zone.on('pointerout', () => this.view.release());
    }
  }

  private cleanup() {
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
    for (const h of this.keyHandlers) window.removeEventListener(h.key, h.fn as EventListener);
    this.keyHandlers = [];
    this.scale.off('resize', this.applyLayout, this);
  }

  update(_time: number, _delta: number) {
    // Echte verstrichene Zeit (nicht geglättet), damit Rhythmus und Timing auch bei niedriger Bildrate stimmen.
    const dt = Math.min(this.game.loop.rawDelta, 100) / 1000;
    if (this.phase === 'ready') {
      this.readyTime += dt;
      if (this.readyTime > 0.6 && this.countdown.text === 'Bereit?') this.countdown.setText('Los!');
      if (this.readyTime > 1.0) {
        this.phase = 'play';
        this.tweens.add({ targets: this.countdown, alpha: 0, duration: 200 });
      }
      return;
    }
    if (this.phase === 'play') {
      this.view.update(dt);
      if (this.view.finished) this.finish();
      return;
    }
    this.doneTime += dt;
    if (this.doneTime > 2.2) this.report();
  }

  private finish() {
    this.phase = 'done';
    this.view.release();
    const o = this.view.outcome();
    audio.play(o.success ? 'success' : 'fail');
    const bg = this.add.graphics().setDepth(20);
    bg.fillStyle(MG_COLORS.ink, 0.85).fillRoundedRect(30, 46, MG_W - 60, 70, 8);
    text(this.ctxMg, MG_W / 2, 54, o.success ? (this.request.type === 'sorting' ? 'Schicht geschafft!' : 'Satz geschafft!') : 'Puh, das war hart!', 14, o.success ? '#f2c94c' : '#ec8a6c', 'center').setDepth(21);
    text(this.ctxMg, MG_W / 2, 76, o.summary, 9, '#fbf7ee', 'center').setDepth(21);
    text(this.ctxMg, MG_W / 2, 96, 'Tippen oder Leertaste zum Fortfahren', 7, '#cfc2a2', 'center').setDepth(21);
    if (o.success) popText(this.ctxMg, MG_W / 2, 30, '★', '#f2c94c');
    this.mainBtn?.setLabel('WEITER');
    this.input.once('pointerdown', () => this.report());
  }

  private abort() {
    if (this.reported) return;
    this.reported = true;
    audio.play('close');
    const ui = useUiStore.getState();
    if (ui.minigame?.id === this.runId) ui.finishMinigame({ kind: 'aborted' });
  }

  private report() {
    if (this.reported) return;
    this.reported = true;
    const ui = useUiStore.getState();
    if (ui.minigame?.id === this.runId) ui.finishMinigame(this.view.outcome().outcome);
  }
}
