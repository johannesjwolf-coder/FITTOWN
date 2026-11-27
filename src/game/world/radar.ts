/**
 * Radar: gemeinsames, nicht-reaktives Register aller Kartenmarker (Spieler, NPCs, andere Spieler, Freunde).
 * Phaser schreibt (~5–10 Hz), Minimap/Weltkarte (React, requestAnimationFrame) lesen. Keine React-Renders pro Frame.
 */
import type { Facing, MapId } from '../../types/game';

export type RadarKind = 'npc' | 'remote' | 'friend' | 'animal' | 'event' | 'quest';

export interface RadarMarker {
  id: string;
  kind: RadarKind;
  mapId: MapId;
  /** Pixelkoordinaten auf der Karte */
  x: number;
  y: number;
  label?: string;
}

class Radar {
  player: { mapId: MapId; x: number; y: number; facing: Facing } | null = null;
  private markers = new Map<string, RadarMarker>();
  /** Wird bei Änderungen hochgezählt (günstiger Dirty-Check für Renderer). */
  version = 0;

  setPlayer(mapId: MapId, x: number, y: number, facing: Facing) {
    const p = this.player;
    if (p && p.mapId === mapId && Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5 && p.facing === facing) return;
    this.player = { mapId, x, y, facing };
    this.version++;
  }

  set(marker: RadarMarker) {
    this.markers.set(marker.id, marker);
    this.version++;
  }

  remove(id: string) {
    if (this.markers.delete(id)) this.version++;
  }

  /** Entfernt alle Marker einer Art (z. B. beim Kartenwechsel). */
  clearKind(kind: RadarKind) {
    for (const [id, m] of this.markers) if (m.kind === kind) this.markers.delete(id);
    this.version++;
  }

  list(mapId?: MapId): RadarMarker[] {
    const out: RadarMarker[] = [];
    for (const m of this.markers.values()) if (!mapId || m.mapId === mapId) out.push(m);
    return out;
  }
}

export const radar = new Radar();
