/**
 * Darstellung des Ausdauer-Minigames (Laufband).
 */
import Phaser from 'phaser';
import { EXERCISE_MAP } from '../../data/exercises';
import { audio } from '../../services/audioService';
import { charAnimKey } from '../textures';
import { EnduranceLogic } from './logic/endurance';
import { MG_COLORS, text } from './MinigameUi';
import type { MinigameView, ViewArgs } from './types';

const GX = 108;
const GW = 156;
const GY = 64;
const MAX_KMH = 22;

export class EnduranceView implements MinigameView {
  private logic: EnduranceLogic;
  private g: Phaser.GameObjects.Graphics;
  private belt: Phaser.GameObjects.Graphics;
  private info: Phaser.GameObjects.Text;
  private dist: Phaser.GameObjects.Text;
  private char: Phaser.GameObjects.Sprite;
  private beltOffset = 0;
  private args: ViewArgs;
  private lastSegments = 0;

  constructor(args: ViewArgs) {
    this.args = args;
    const { ctx, request } = args;
    const ex = request.exerciseId ? EXERCISE_MAP[request.exerciseId] : undefined;
    const target = ex?.loads[request.loadIndex ?? 0]?.value ?? 8;
    this.logic = new EnduranceLogic({ targetSpeed: target, intensity: request.intensity, staminaBonus: request.staminaBonus, reps: request.reps });
    const s = ctx.scene;
    this.belt = s.add.graphics();
    this.char = s.add.sprite(52, 134, args.charKey, 'run_right_0').setOrigin(0.5, 45 / 48).setScale(2);
    this.char.play(charAnimKey(args.charKey, 'run', 'right'));
    text(ctx, GX, 36, 'Halten = schneller, loslassen = langsamer. Bleib im grünen Bereich!', 7, '#5a4a52', 'left', 158);
    this.g = s.add.graphics();
    this.info = text(ctx, GX, 112, '', 9);
    this.dist = text(ctx, GX, 126, '', 8, '#5a4a52');
  }

  get finished() {
    return this.logic.finished;
  }

  update(dt: number) {
    const L = this.logic;
    L.update(dt);
    if (L.segments > this.lastSegments) {
      this.lastSegments = L.segments;
      audio.play('beat');
    }
    this.beltOffset = (this.beltOffset + L.pace * dt * 4) % 8;
    this.char.anims.timeScale = Math.max(0.25, L.pace / 10);
    this.draw();
  }

  private kx(kmh: number) {
    return GX + Math.max(0, Math.min(1, kmh / MAX_KMH)) * GW;
  }

  private draw() {
    const L = this.logic;
    const g = this.g;
    g.clear();
    // Tempo-Anzeige
    g.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(GX - 2, GY - 2, GW + 4, 18, 4);
    g.fillStyle(0x4a4553, 1).fillRect(GX, GY, GW, 14);
    const z0 = this.kx(L.zoneCenter - L.zoneHalf);
    const z1 = this.kx(L.zoneCenter + L.zoneHalf);
    g.fillStyle(L.inZone ? MG_COLORS.green : MG_COLORS.greenDark, 1).fillRect(z0, GY, z1 - z0, 14);
    const px = Math.round(this.kx(L.pace));
    g.fillStyle(MG_COLORS.white, 1).fillRect(px - 1, GY - 4, 3, 22);
    g.fillStyle(MG_COLORS.ink, 1).fillTriangle(px - 5, GY - 10, px + 5, GY - 10, px, GY - 4);
    // Puste
    g.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(GX - 2, 90, GW + 4, 12, 4);
    g.fillStyle(0x4a4553, 1).fillRect(GX, 92, GW, 8);
    const exhausted = L.time < L.exhaustedUntil;
    const sc = exhausted ? MG_COLORS.red : L.stamina < 30 ? 0xe8904a : MG_COLORS.sky;
    g.fillStyle(sc, 1).fillRect(GX, 92, (GW * L.stamina) / 100, 8);
    // Zeit
    const t = Math.max(0, L.duration - L.time);
    g.fillStyle(MG_COLORS.panelDark, 1).fillRect(GX, 106, GW, 3);
    g.fillStyle(MG_COLORS.gold, 1).fillRect(GX, 106, (GW * t) / L.duration, 3);
    this.info.setText(`${L.pace.toFixed(1)} km/h  ·  Ziel ${L.targetSpeed} km/h  ·  ${exhausted ? 'Aus der Puste!' : `Puste ${Math.round(L.stamina)}%`}`);
    this.dist.setText(`Strecke ${Math.round(L.distance)} m  ·  Im Zielbereich ${Math.round(L.zoneRatio * 100)}%  ·  noch ${Math.ceil(t)} s`);
    // Laufband
    const b = this.belt;
    b.clear();
    b.fillStyle(MG_COLORS.ink, 1).fillRoundedRect(14, 132, 76, 12, 3);
    b.fillStyle(0x3f3d47, 1).fillRect(16, 134, 72, 7);
    for (let x = 16 - this.beltOffset; x < 88; x += 8) b.fillStyle(0x5a5766, 1).fillRect(Math.max(16, x), 135, 3, 5);
    b.fillStyle(0x9aa3ad, 1).fillRect(80, 104, 4, 30).fillRect(74, 100, 16, 6);
  }

  press() {
    this.logic.holding = true;
  }

  release() {
    this.logic.holding = false;
  }

  choose() {}

  outcome() {
    const L = this.logic;
    const req = this.args.request;
    return {
      outcome: {
        kind: 'set' as const,
        result: {
          exerciseId: req.exerciseId ?? '',
          loadIndex: req.loadIndex ?? 0,
          reps: L.segments,
          perfect: L.zoneRatio > 0.85 ? Math.round(L.segments / 3) : 0,
          misses: L.maxReps - L.segments,
          distance: Math.round(L.distance),
          zoneRatio: L.zoneRatio,
        },
      },
      summary: `${Math.round(L.distance)} m · ${Math.round(L.zoneRatio * 100)}% im Zielbereich`,
      success: L.segments >= Math.ceil(L.maxReps * 0.6),
    };
  }
}
