/**
 * Lebendige Welt: wichtige NPCs (mit Tagesablauf), Passanten, Tiere, Umgebungseffekte.
 * (Platzhalter-Implementierung – wird vom Living-World-System ersetzt; Schnittstelle bleibt.)
 */
import type Phaser from 'phaser';
import type { MapDef } from '../../data/maps';
import { NPCS } from '../../data/npcs';
import type { Rect } from '../../data/objects';
import type { BuiltMap } from '../systems/MapBuilder';
import type { Player } from '../entities/Player';
import { Npc } from '../entities/Npc';

export interface LivingWorldContext {
  scene: Phaser.Scene;
  map: MapDef;
  built: BuiltMap;
  player: Player;
  /** Aktuelle Spielminute (persönliche Spielzeit). */
  getMinutes: () => number;
}

/** Zusätzliches Interaktionsziel (Tier streicheln, Passant ansprechen …). */
export interface DynamicTarget {
  id: string;
  label: string;
  verb: string;
  rect: Rect;
  anchorX: number;
  anchorY: number;
  onInteract: () => void;
}

export class LivingWorld {
  private ctx: LivingWorldContext;
  private npcs: Npc[] = [];

  constructor(ctx: LivingWorldContext) {
    this.ctx = ctx;
    for (const def of NPCS.filter((n) => n.mapId === ctx.map.id)) this.npcs.push(new Npc(ctx.scene, def, ctx.built.collision));
  }

  /** Wichtige NPCs, die gerade auf dieser Karte sind (für Gespräche). */
  get importantNpcs(): Npc[] {
    return this.npcs;
  }

  /** Boxen, die den Spieler blockieren (nur wichtige NPCs – Passanten weichen aus). */
  blockingBoxes(): Rect[] {
    return this.npcs.map((n) => n.box);
  }

  targets(): DynamicTarget[] {
    return [];
  }

  update(time: number, deltaMs: number) {
    for (const n of this.npcs) n.update(time, deltaMs, this.ctx.player.box);
  }

  destroy() {
    for (const n of this.npcs) n.destroy();
    this.npcs = [];
  }
}
