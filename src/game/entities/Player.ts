/**
 * Spielfigur: Bewegung mit Kollision, Animationen (Gehen, Laufen, Idle, Training) und Schrittgeräusche.
 */
import type Phaser from 'phaser';
import type { Appearance, Facing } from '../../types/game';
import { audio } from '../../services/audioService';
import type { PlayerPose } from '../bridge';
import { Character } from './Character';
import type { CollisionWorld } from '../systems/Collision';

export const WALK_SPEED = 112;

export class Player extends Character {
  pose: PlayerPose = 'normal';
  jogging = false;
  moving = false;
  private stepTimer = 0;
  private dust: Phaser.GameObjects.Particles.ParticleEmitter | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, appearance: Appearance, facing: Facing) {
    super(scene, x, y, appearance, facing);
    if (scene.textures.exists('dust')) {
      this.dust = scene.add.particles(0, 0, 'dust', {
        lifespan: 380,
        speed: { min: 6, max: 18 },
        angle: { min: 200, max: 340 },
        alpha: { start: 0.7, end: 0 },
        scale: { start: 1, end: 0.4 },
        emitting: false,
      });
    }
  }

  setPose(pose: PlayerPose) {
    this.pose = pose;
    if (pose === 'train') this.play('train', false);
    else if (pose === 'sleep') this.play('sleep', false);
    else if (pose === 'eat') this.play('eat', false);
    else this.play('idle');
  }

  /**
   * Bewegt die Figur anhand eines Eingabevektors (Länge 0…1).
   */
  update(delta: number, ix: number, iy: number, world: CollisionWorld, speedMultiplier: number) {
    if (this.pose !== 'normal') return;
    const len = Math.hypot(ix, iy);
    if (len < 0.15) {
      this.moving = false;
      this.play('idle');
      return;
    }
    const nx = ix / Math.max(1, len);
    const ny = iy / Math.max(1, len);
    if (Math.abs(nx) > Math.abs(ny) * 1.05) this.facing = nx > 0 ? 'right' : 'left';
    else this.facing = ny > 0 ? 'down' : 'up';
    const speed = WALK_SPEED * speedMultiplier * Math.min(1, len * 1.2);
    const dt = Math.min(delta, 100) / 1000;
    const moved = world.move(this.box, nx * speed * dt, ny * speed * dt, this.box);
    this.moving = Math.abs(moved.dx) + Math.abs(moved.dy) > 0.01;
    if (this.moving) this.setPosition(this.x + moved.dx, this.y + moved.dy);
    this.play(this.jogging ? 'run' : 'walk');
    if (this.moving) {
      this.stepTimer -= delta;
      if (this.stepTimer <= 0) {
        this.stepTimer = this.jogging ? 210 : 300;
        audio.play('step');
        if (this.jogging && this.dust) this.dust.emitParticleAt(this.x, this.y - 1, 2);
      }
    }
    if (this.dust) this.dust.setDepth(this.y - 1);
  }

  destroy() {
    this.dust?.destroy();
    super.destroy();
  }
}
