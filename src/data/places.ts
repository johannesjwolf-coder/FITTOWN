/**
 * Benannte Orte der Spielwelt. Grundlage für Minimap, Weltkarte, Navigation, Entdeckungen ("City Explorer")
 * und Event-Orte. Rechtecke in Kachelkoordinaten der jeweiligen Karte.
 */
import type { MapId } from '../types/game';

export type PlaceCategory =
  | 'home'
  | 'gym'
  | 'market'
  | 'park'
  | 'house'
  | 'plaza'
  | 'water'
  | 'track'
  | 'nature'
  | 'road'
  | 'construction'
  | 'shop';

export interface PlaceDef {
  id: string;
  name: string;
  mapId: MapId;
  rect: { x: number; y: number; w: number; h: number };
  category: PlaceCategory;
  /** Gebäude mit Innenraum: Ziel-Karte und Eingangskachel in der Aussenkarte. */
  interior?: MapId;
  entrance?: { x: number; y: number };
  /** Zählt für Entdeckungs-Achievements. */
  discoverable: boolean;
  /** Auf der Weltkarte beschriften. */
  label: boolean;
}

export const PLACES: PlaceDef[] = [
  // ── Stadt ──
  { id: 'home', name: 'Zuhause', mapId: 'town', rect: { x: 6, y: 3, w: 7, h: 6 }, category: 'home', interior: 'home', entrance: { x: 9, y: 9 }, discoverable: true, label: true },
  { id: 'house_jonas', name: 'Haus von Jonas', mapId: 'town', rect: { x: 14, y: 4, w: 5, h: 5 }, category: 'house', discoverable: true, label: true },
  { id: 'gym', name: 'Fitnessstudio', mapId: 'town', rect: { x: 29, y: 4, w: 10, h: 7 }, category: 'gym', interior: 'gym', entrance: { x: 33.5, y: 11 }, discoverable: true, label: true },
  { id: 'house_green', name: 'Nachbarhaus', mapId: 'town', rect: { x: 40, y: 5, w: 5, h: 5 }, category: 'house', discoverable: false, label: false },
  { id: 'market', name: 'Supermarkt', mapId: 'town', rect: { x: 3, y: 20, w: 9, h: 6 }, category: 'market', interior: 'market', entrance: { x: 7, y: 26 }, discoverable: true, label: true },
  { id: 'fountain', name: 'Brunnenplatz', mapId: 'town', rect: { x: 26, y: 19, w: 7, h: 7 }, category: 'plaza', discoverable: true, label: true },
  { id: 'town_pond', name: 'Ententeich', mapId: 'town', rect: { x: 33, y: 22, w: 10, h: 7 }, category: 'water', discoverable: true, label: true },
  { id: 'town_garden', name: 'Stadtgarten', mapId: 'town', rect: { x: 25, y: 19, w: 20, h: 13 }, category: 'park', discoverable: true, label: false },
  { id: 'park_gate', name: 'Parktor', mapId: 'town', rect: { x: 20, y: 30, w: 5, h: 4 }, category: 'park', interior: 'park', entrance: { x: 22, y: 29 }, discoverable: true, label: true },
  { id: 'main_street', name: 'Hauptstrasse', mapId: 'town', rect: { x: 20, y: 0, w: 5, h: 34 }, category: 'road', discoverable: false, label: false },
  { id: 'linden_avenue', name: 'Lindenallee', mapId: 'town', rect: { x: 0, y: 14, w: 46, h: 5 }, category: 'road', discoverable: false, label: false },
  { id: 'construction_north', name: 'Baustelle Innenstadt', mapId: 'town', rect: { x: 20, y: 0, w: 7, h: 3 }, category: 'construction', discoverable: true, label: true },
  // ── Park ──
  { id: 'park_entrance', name: 'Parkeingang', mapId: 'park', rect: { x: 16, y: 0, w: 8, h: 6 }, category: 'park', discoverable: false, label: false },
  { id: 'park_track', name: 'Laufbahn', mapId: 'park', rect: { x: 5, y: 6, w: 30, h: 17 }, category: 'track', discoverable: true, label: true },
  { id: 'park_pond', name: 'Parkteich', mapId: 'park', rect: { x: 22, y: 10, w: 10, h: 8 }, category: 'water', discoverable: true, label: true },
  { id: 'stretch_meadow', name: 'Dehnwiese', mapId: 'park', rect: { x: 9, y: 11, w: 7, h: 6 }, category: 'nature', discoverable: true, label: true },
  { id: 'picnic', name: 'Picknickplatz', mapId: 'park', rect: { x: 10, y: 23, w: 20, h: 5 }, category: 'nature', discoverable: true, label: true },
  // ── Innenräume ──
  { id: 'home_inside', name: 'Deine Wohnung', mapId: 'home', rect: { x: 0, y: 0, w: 16, h: 12 }, category: 'home', discoverable: false, label: false },
  { id: 'gym_inside', name: 'Trainingsfläche', mapId: 'gym', rect: { x: 0, y: 0, w: 24, h: 14 }, category: 'gym', discoverable: true, label: false },
  { id: 'market_inside', name: 'Verkaufsraum', mapId: 'market', rect: { x: 0, y: 0, w: 18, h: 13 }, category: 'market', discoverable: true, label: false },
];

export const PLACE_MAP: Record<string, PlaceDef> = Object.fromEntries(PLACES.map((p) => [p.id, p]));

export const DISCOVERABLE_PLACES = PLACES.filter((p) => p.discoverable);

/** Welche Orte enthält die Kachel (x, y) auf `mapId`? */
export function placesAt(mapId: MapId, tx: number, ty: number): PlaceDef[] {
  return PLACES.filter((p) => p.mapId === mapId && tx >= p.rect.x && tx < p.rect.x + p.rect.w && ty >= p.rect.y && ty < p.rect.y + p.rect.h);
}

/** Verbindungen zwischen Karten (für die Navigation über Szenengrenzen). */
export const MAP_LINKS: { from: MapId; to: MapId; via: { x: number; y: number } }[] = [
  { from: 'town', to: 'home', via: { x: 9, y: 8.4 } },
  { from: 'town', to: 'gym', via: { x: 33.5, y: 10.4 } },
  { from: 'town', to: 'market', via: { x: 7, y: 25.4 } },
  { from: 'town', to: 'park', via: { x: 22, y: 32.6 } },
  { from: 'home', to: 'town', via: { x: 7, y: 11 } },
  { from: 'gym', to: 'town', via: { x: 11.5, y: 13 } },
  { from: 'market', to: 'town', via: { x: 8, y: 12 } },
  { from: 'park', to: 'town', via: { x: 19, y: 2.5 } },
];

/** Nächster Zwischenschritt von `from` nach `to` (Innenraum → Stadt → Ziel). */
export function nextHop(from: MapId, to: MapId): { x: number; y: number; to: MapId } | null {
  if (from === to) return null;
  const direct = MAP_LINKS.find((l) => l.from === from && l.to === to);
  if (direct) return { ...direct.via, to: direct.to };
  const viaTown = MAP_LINKS.find((l) => l.from === from && l.to === 'town');
  return viaTown ? { ...viaTown.via, to: 'town' } : null;
}
