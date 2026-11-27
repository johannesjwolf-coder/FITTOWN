/**
 * Orts-Hinweise für Quests (Minimap/Weltkarte zeigen dort ein "!"-Symbol).
 * Kachelkoordinaten auf der jeweiligen Karte. Quests ohne Eintrag haben keinen festen Ort.
 */
import type { MapId } from '../types/game';
import { nextHop } from './places';

export interface QuestLocation {
  mapId: MapId;
  x: number;
  y: number;
  label: string;
}

export const QUEST_LOCATIONS: Record<string, QuestLocation> = {
  q_first_workout: { mapId: 'gym', x: 3, y: 5.5, label: 'Fitnessstudio' },
  q_personal_record: { mapId: 'gym', x: 6, y: 5.5, label: 'Fitnessstudio' },
  q_shopping: { mapId: 'market', x: 12.5, y: 10, label: 'Supermarkt' },
  q_first_shift: { mapId: 'market', x: 8, y: 3.4, label: 'Personalraum' },
  q_first_meal: { mapId: 'home', x: 10, y: 3.6, label: 'Küche' },
  q_park_jog: { mapId: 'park', x: 21, y: 24.6, label: 'Laufbahn-Start' },
};

/** Tägliche Aufgaben mit Ortsbezug (Template-ID → Ort). */
export const DAILY_QUEST_LOCATIONS: Record<string, QuestLocation> = {
  d_sets: { mapId: 'gym', x: 11.5, y: 7, label: 'Fitnessstudio' },
  d_laps: { mapId: 'park', x: 21, y: 24.6, label: 'Laufbahn-Start' },
  d_cook: { mapId: 'home', x: 10, y: 3.6, label: 'Küche' },
  d_stretch: { mapId: 'park', x: 12, y: 13, label: 'Dehnwiese' },
};

/**
 * Projiziert ein Ziel auf die aktuelle Karte: liegt es auf einer anderen Karte, wird der Ausgang/Eingang
 * angezeigt, über den man dorthin gelangt (Innenraum → Stadt → Ziel).
 */
export function projectToMap(target: { mapId: MapId; x: number; y: number }, current: MapId): { x: number; y: number; direct: boolean } | null {
  if (target.mapId === current) return { x: target.x, y: target.y, direct: true };
  const hop = nextHop(current, target.mapId);
  return hop ? { x: hop.x, y: hop.y, direct: false } : null;
}
