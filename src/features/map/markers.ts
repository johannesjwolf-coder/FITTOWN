/**
 * Sammelt alle Kartenmarker für Minimap und Weltkarte aus Radar (Live-Positionen) und Spielstand
 * (Quests, Wegpunkte, Navigationsziel, Ein-/Ausgänge).
 */
import { MAP_LINKS, nextHop } from '../../data/places';
import { DAILY_QUEST_LOCATIONS, QUEST_LOCATIONS, projectToMap } from '../../data/questLocations';
import { radar, type RadarKind } from '../../game/world/radar';
import type { GameState, MapId } from '../../types/game';

export type MarkerKind = RadarKind | 'door' | 'waypoint' | 'nav' | 'player';

export interface MapMarker {
  kind: MarkerKind;
  /** Pixel-Koordinaten auf der Karte */
  x: number;
  y: number;
  label?: string;
  /** Liegt das eigentliche Ziel auf einer anderen Karte (Marker zeigt den Weg dorthin)? */
  indirect?: boolean;
  id?: string;
}

const T = 32;
const tp = (x: number, y: number) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });

const MAP_NAMES: Record<MapId, string> = { town: 'Stadt', park: 'Park', home: 'Zuhause', gym: 'Fitnessstudio', market: 'Supermarkt' };
export const mapName = (id: MapId) => MAP_NAMES[id] ?? id;

export function collectMarkers(mapId: MapId, game: GameState | null, opts: { includeQuests?: boolean } = {}): MapMarker[] {
  const out: MapMarker[] = [];
  for (const m of radar.list(mapId)) out.push({ kind: m.kind, x: m.x, y: m.y, label: m.label, id: m.id });
  // Ein-/Ausgänge
  for (const l of MAP_LINKS) if (l.from === mapId) out.push({ kind: 'door', ...tp(l.via.x, l.via.y), label: mapName(l.to), id: `door:${l.to}` });
  if (!game) return out;
  // Quests (aktive mit Ortsbezug)
  if (opts.includeQuests !== false) {
    const seen = new Set<string>();
    const add = (loc: { mapId: MapId; x: number; y: number; label: string }, title: string) => {
      const p = projectToMap(loc, mapId);
      if (!p) return;
      const key = `${Math.round(p.x)}:${Math.round(p.y)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ kind: 'quest', ...tp(p.x, p.y), label: title, indirect: !p.direct });
    };
    for (const [id, q] of Object.entries(game.quests)) if (q.status === 'active' && QUEST_LOCATIONS[id]) add(QUEST_LOCATIONS[id], QUEST_LOCATIONS[id].label);
    for (const dq of game.dailyQuests.quests) if (dq.status === 'active' && DAILY_QUEST_LOCATIONS[dq.templateId]) add(DAILY_QUEST_LOCATIONS[dq.templateId], DAILY_QUEST_LOCATIONS[dq.templateId].label);
  }
  for (const w of game.waypoints) if (w.mapId === mapId) out.push({ kind: 'waypoint', ...tp(w.x, w.y), label: w.label, id: w.id });
  const nav = game.navTarget;
  if (nav) {
    if (nav.mapId === mapId) out.push({ kind: 'nav', ...tp(nav.x, nav.y), label: nav.label });
    else {
      const hop = nextHop(mapId, nav.mapId);
      if (hop) out.push({ kind: 'nav', ...tp(hop.x, hop.y), label: `${nav.label} (über ${mapName(hop.to)})`, indirect: true });
    }
  }
  return out;
}

export const MARKER_ICON: Partial<Record<MarkerKind, string>> = {
  quest: 'map_quest',
  event: 'map_event',
  door: 'map_door',
  waypoint: 'map_waypoint',
  nav: 'map_waypoint',
  friend: 'map_friend',
  remote: 'map_player_other',
  npc: 'map_npc',
};

export const MARKER_COLOR: Partial<Record<MarkerKind, string>> = {
  npc: '#f2c94c',
  remote: '#5c9bd6',
  friend: '#6fbf73',
  animal: '#c98a52',
};
