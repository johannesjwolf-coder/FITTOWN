/**
 * Boot-Szene: erzeugt alle Texturen prozedural und startet die Spielwelt am gespeicherten Ort.
 */
import Phaser from 'phaser';
import { useGameStore } from '../../stores/gameStore';
import { buildCreatureTextures, buildFxTextures, buildObjectTextures, buildTileset } from '../textures';
import type { WorldSceneData } from './WorldScene';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    buildTileset(this);
    buildObjectTextures(this);
    buildFxTextures(this);
    buildCreatureTextures(this);
    const game = useGameStore.getState().game;
    const w = game?.world;
    const data: WorldSceneData = w ? { mapId: w.mapId, x: w.x, y: w.y, facing: w.facing } : { mapId: 'home', spawn: 'start' };
    this.scene.start('World', data);
  }
}
