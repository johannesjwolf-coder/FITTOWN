/**
 * Phaser-Konfiguration. Pixelgenaue Darstellung, Grösse folgt dem Container (RESIZE).
 */
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { WorldScene } from './scenes/WorldScene';
import { MinigameScene } from './scenes/MinigameScene';

export function createGameConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#1d1820',
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    disableContextMenu: true,
    banner: false,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || 800,
      height: parent.clientHeight || 600,
    },
    input: { keyboard: true, touch: true, mouse: true, gamepad: false },
    fps: { target: 60, smoothStep: true },
    render: { powerPreference: 'high-performance' },
    scene: [BootScene, WorldScene, MinigameScene],
  };
}
