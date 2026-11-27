/**
 * Basisklasse für animierte Figuren (Spieler und NPCs): Sprite aus Layer-Spritesheet, Schatten, Tiefensortierung.
 */
import Phaser from 'phaser';
import type { Appearance, Facing } from '../../types/game';
import type { Rect } from '../../data/objects';
import { CHAR_FOOT_Y, CHAR_FRAME_H, type CharAnim } from '../art/characterSpec';
import { charAnimKey, ensureCharacterTexture } from '../textures';

export const FOOT_W = 14;
export const FOOT_H = 8;

export class Character {
  readonly scene: Phaser.Scene;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  x: number;
  y: number;
  facing: Facing;
  protected texKey: string;
  private currentAnim = '';
  /** Fussbox für Kollisionen (wird bei Bewegung aktualisiert). */
  readonly box: Rect = { x: 0, y: 0, w: FOOT_W, h: FOOT_H };

  constructor(scene: Phaser.Scene, x: number, y: number, appearance: Appearance, facing: Facing = 'down') {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.facing = facing;
    this.texKey = ensureCharacterTexture(scene, appearance);
    this.shadow = scene.add.image(x, y, 'shadow').setOrigin(0.5, 0.5);
    this.sprite = scene.add.sprite(x, y, this.texKey, `idle_${facing}_0`).setOrigin(0.5, CHAR_FOOT_Y / CHAR_FRAME_H);
    this.sync();
    this.play('idle');
  }

  setAppearance(appearance: Appearance) {
    this.texKey = ensureCharacterTexture(this.scene, appearance);
    const anim = this.currentAnim.split(':')[1]?.split('_')[0] as CharAnim | undefined;
    this.currentAnim = '';
    this.sprite.setTexture(this.texKey, `idle_${this.facing}_0`);
    this.play(anim ?? 'idle');
  }

  play(anim: CharAnim, directional = true) {
    const key = charAnimKey(this.texKey, anim, directional ? this.facing : null);
    if (key === this.currentAnim) return;
    this.currentAnim = key;
    this.sprite.play(key, true);
  }

  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.sync();
  }

  protected sync() {
    this.box.x = this.x - FOOT_W / 2;
    this.box.y = this.y - FOOT_H;
    const rx = Math.round(this.x);
    const ry = Math.round(this.y);
    this.sprite.setPosition(rx, ry);
    this.shadow.setPosition(rx, ry - 1);
    this.sprite.setDepth(this.y + 0.5);
    this.shadow.setDepth(this.y - 0.5);
  }

  faceTowards(tx: number, ty: number) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    if (Math.abs(dx) > Math.abs(dy)) this.facing = dx > 0 ? 'right' : 'left';
    else this.facing = dy > 0 ? 'down' : 'up';
  }

  destroy() {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
