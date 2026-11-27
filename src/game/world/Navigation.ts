/**
 * Navigationspfeil zum aktiven Ziel (Wegpunkt, Ort, Quest, Event) – auch über Kartengrenzen hinweg:
 * liegt das Ziel auf einer anderen Karte, zeigt der Pfeil zur nächsten Tür bzw. zum Ausgang (nextHop).
 * Bei Ankunft wird das Ziel automatisch beendet.
 */
import type Phaser from 'phaser';
import type { MapDef } from '../../data/maps';
import { nextHop } from '../../data/places';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { audio } from '../../services/audioService';
import type { Player } from '../entities/Player';
import { DEPTH } from '../systems/MapBuilder';
import { ensureWorldTextures } from './fxTextures';

const TILE = 32;
const ARRIVE_PX = 40;
const RADIUS = 30;

export class NavigationArrow {
  private map: MapDef;
  private player: Player;
  private arrow: Phaser.GameObjects.Image;
  private flag: Phaser.GameObjects.Image;
  private lastCheck = 0;
  private arrived = false;

  constructor(scene: Phaser.Scene, map: MapDef, player: Player) {
    this.map = map;
    this.player = player;
    ensureWorldTextures(scene);
    this.arrow = scene.add.image(0, 0, 'nav_arrow').setScale(0.5).setDepth(DEPTH.indicator - 2).setVisible(false).setAlpha(0.92);
    this.flag = scene.add.image(0, 0, 'nav_flag').setOrigin(0.25, 1).setDepth(DEPTH.indicator - 3).setVisible(false);
  }

  update(time: number) {
    const g = useGameStore.getState().game;
    const t = g?.navTarget;
    if (!t) {
      this.arrow.setVisible(false);
      this.flag.setVisible(false);
      this.arrived = false;
      return;
    }
    let tx: number;
    let ty: number;
    let direct = true;
    if (t.mapId === this.map.id) {
      tx = (t.x + 0.5) * TILE;
      ty = (t.y + 0.5) * TILE + 8;
    } else {
      const hop = nextHop(this.map.id, t.mapId);
      if (!hop) {
        this.arrow.setVisible(false);
        this.flag.setVisible(false);
        return;
      }
      tx = (hop.x + 0.5) * TILE;
      ty = (hop.y + 0.5) * TILE;
      direct = false;
    }
    const p = this.player;
    const dx = tx - p.x;
    const dy = ty - (p.y - 8);
    const dist = Math.hypot(dx, dy);
    // Zielfahne (nur bei direktem Ziel)
    this.flag.setVisible(direct);
    if (direct) this.flag.setPosition(Math.round(tx), Math.round(ty + Math.sin(time / 300) * 1.5)).setDepth(ty + 1);
    // Pfeil kreist um den Spieler
    const show = dist > ARRIVE_PX * 1.3;
    this.arrow.setVisible(show);
    if (show) {
      const a = Math.atan2(dy, dx);
      const bob = Math.sin(time / 220) * 2;
      this.arrow
        .setPosition(Math.round(p.x + Math.cos(a) * (RADIUS + bob)), Math.round(p.y - 14 + Math.sin(a) * (RADIUS * 0.8 + bob)))
        .setRotation(a)
        .setAlpha(direct ? 0.95 : 0.8);
    }
    if (time - this.lastCheck > 250) {
      this.lastCheck = time;
      if (direct && dist < ARRIVE_PX && !this.arrived) {
        this.arrived = true;
        useGameStore.getState().setNavTarget(null);
        useUiStore.getState().toast(`Ziel erreicht: ${t.label}`, 'success', 'flag');
        audio.play('pickup');
      }
    }
  }

  destroy() {
    this.arrow.destroy();
    this.flag.destroy();
  }
}
