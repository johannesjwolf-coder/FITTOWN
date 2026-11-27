/**
 * Schnittstelle zwischen Phaser-Welt und App (Stores, React, Services).
 * Phaser registriert hier Provider/Handler; die App ruft nur diese Funktionen auf.
 */
import type { MapId, WorldPosition } from '../types/game';
import { Emitter } from '../utils/emitter';

export type PlayerPose = 'normal' | 'train' | 'sleep' | 'eat';

interface BridgeEvents extends Record<string, unknown> {
  /** Welt soll eine Karte laden und den Spieler an einen Spawnpunkt setzen. */
  travel: { mapId: MapId; spawn: string; fade?: boolean };
  /** Joggen starten/stoppen. */
  jog: { active: boolean };
  /** Spieler-Pose (z. B. Trainingsanimation während eines Minigames). */
  pose: { pose: PlayerPose };
  /** Kamera kurz wackeln / Partikel usw. */
  fx: { kind: 'levelup' | 'coins' | 'sparkle' };
  /** Spieler auf eine Kachel der aktuellen Karte setzen (Debug/Tests). */
  teleport: { x: number; y: number };
  /** Emote über dem eigenen Charakter anzeigen. */
  emote: { emoteId: string };
  /** Jogging-Rundenstart (für servervalidierte Rundenzeiten). */
  lapStart: Record<string, never>;
}

class GameBridge {
  readonly events = new Emitter<BridgeEvents>();
  private positionProvider: (() => WorldPosition | null) | null = null;

  setPositionProvider(fn: (() => WorldPosition | null) | null): void {
    this.positionProvider = fn;
  }

  /** Aktuelle Spielerposition (nur wenn die Welt läuft). */
  getPosition(): WorldPosition | null {
    return this.positionProvider ? this.positionProvider() : null;
  }

  requestTravel(mapId: MapId, spawn: string, fade = true): void {
    this.events.emit('travel', { mapId, spawn, fade });
  }

  setJogging(active: boolean): void {
    this.events.emit('jog', { active });
  }

  setPose(pose: PlayerPose): void {
    this.events.emit('pose', { pose });
  }

  fx(kind: BridgeEvents['fx']['kind']): void {
    this.events.emit('fx', { kind });
  }

  emote(emoteId: string): void {
    this.events.emit('emote', { emoteId });
  }

  /** Debug/Tests: Spieler auf Kachel (x, y) der aktuellen Karte setzen. */
  teleport(x: number, y: number): void {
    this.events.emit('teleport', { x, y });
  }
}

export const bridge = new GameBridge();
