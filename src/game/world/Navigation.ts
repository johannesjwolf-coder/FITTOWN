/**
 * Navigationspfeil zum aktiven Ziel (Wegpunkt, Ort, Quest, Event) – auch über Kartengrenzen hinweg.
 * (Platzhalter – wird vom Living-World-System ersetzt; Schnittstelle bleibt.)
 */
import type Phaser from 'phaser';
import type { MapDef } from '../../data/maps';
import type { Player } from '../entities/Player';

export class NavigationArrow {
  constructor(_scene: Phaser.Scene, _map: MapDef, _player: Player) {}
  update(_time: number) {}
  destroy() {}
}
