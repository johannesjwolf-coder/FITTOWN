import { describe, expect, it } from 'vitest';
import { MAPS } from '../../src/data/maps';
import { OBJECT_MAP } from '../../src/data/objects';
import { TILE_BY_CHAR } from '../../src/data/tiles';
import { resolveSchedule } from '../../src/data/ambient';
import { NPC_SCHEDULES, NPCS } from '../../src/data/npcs';
import { CollisionWorld } from '../../src/game/systems/Collision';
import { NavGrid } from '../../src/game/world/NavGrid';
import { nextHop, placesAt } from '../../src/data/places';
import type { MapId } from '../../src/types/game';

/** Kollision einer Karte ohne Phaser aufbauen (gleiche Regeln wie MapBuilder). */
function collisionFor(mapId: MapId): CollisionWorld {
  const def = MAPS[mapId];
  const c = new CollisionWorld(def.width, def.height, 32);
  def.ground.forEach((row, y) => [...row].forEach((ch, x) => c.setSolidTile(x, y, TILE_BY_CHAR[ch]?.collides ?? true)));
  for (const o of def.objects) {
    if (o.requires) continue;
    const od = OBJECT_MAP[o.type];
    const ox = o.x * 32 + (o.ox ?? 0);
    const oy = o.y * 32 + (o.oy ?? 0);
    for (const r of od.colliders) c.addRect({ x: ox + (o.flip ? od.w - r.x - r.w : r.x), y: oy + r.y, w: r.w, h: r.h });
  }
  return c;
}

const tile = (x: number, y: number) => ({ x: (x + 0.5) * 32, y: (y + 0.5) * 32 + 8 });

describe('Wegfindung (NavGrid + A*)', () => {
  const town = collisionFor('town');
  const grid = NavGrid.fromCollision(town);

  it('findet einen Weg von der Haustür zum Fitnessstudio, nur über begehbare Zellen', () => {
    const a = tile(9, 9);
    const b = tile(33.5, 11);
    const path = grid.findPath(a.x, a.y, b.x, b.y);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(2);
    for (const p of path!) expect(grid.isWalkableAt(p.x, p.y)).toBe(true);
    const last = path![path!.length - 1];
    expect(Math.hypot(last.x - b.x, last.y - b.y)).toBeLessThan(24);
  });

  it('läuft nicht durch Wasser (Teich) und nicht durch Gebäude', () => {
    expect(grid.isWalkableAt((38 + 0.5) * 32, (25 + 0.5) * 32)).toBe(false);
    expect(grid.isWalkableAt((9 + 0.5) * 32, (5 + 0.5) * 32)).toBe(false);
  });

  it('findet zu einem unerreichbaren Punkt eine nahe begehbare Alternative', () => {
    const near = grid.nearestWalkable((9 + 0.5) * 32, (5 + 0.5) * 32);
    expect(near).not.toBeNull();
    expect(grid.isWalkableAt(near!.x, near!.y)).toBe(true);
  });

  it('Park und Innenräume sind durchgängig begehbar (Tür ↔ Hauptbereich)', () => {
    for (const [mapId, from, to] of [
      ['park', tile(19, 4), tile(21, 24)],
      ['gym', tile(11.5, 12), tile(18, 8)],
      ['market', tile(8, 11), tile(10, 4)],
      ['home', tile(7, 10), tile(3, 5)],
    ] as const) {
      const g = NavGrid.fromCollision(collisionFor(mapId as MapId));
      expect(g.findPath(from.x, from.y, to.x, to.y), mapId).not.toBeNull();
    }
  });
});

describe('Tagesabläufe wichtiger NPCs', () => {
  it('jeder Tagesablauf-Eintrag liegt auf einer existierenden Karte, ohne Überschneidungen', () => {
    for (const [id, entries] of Object.entries(NPC_SCHEDULES)) {
      expect(NPCS.some((n) => n.id === id), id).toBe(true);
      const sorted = [...entries].sort((a, b) => a.from - b.from);
      for (let i = 1; i < sorted.length; i++) expect(sorted[i].from, `${id} überlappt`).toBeGreaterThanOrEqual(sorted[i - 1].to);
      for (const e of entries) expect(MAPS[e.mapId], id).toBeDefined();
    }
  });

  it('resolveSchedule wählt den Eintrag zur Uhrzeit (auch nach Mitternacht)', () => {
    const entries = [
      { from: 7, to: 12, mapId: 'gym' as MapId, activity: { kind: 'work' as const, x: 1, y: 1, facing: 'down' as const } },
      { from: 22, to: 26, mapId: 'town' as MapId, activity: { kind: 'wander' as const, x: 1, y: 1, radius: 1 } },
    ];
    expect(resolveSchedule(entries, 8 * 60)?.mapId).toBe('gym');
    expect(resolveSchedule(entries, 13 * 60)).toBeNull();
    expect(resolveSchedule(entries, 23 * 60)?.mapId).toBe('town');
    expect(resolveSchedule(entries, 25 * 60)?.mapId).toBe('town');
  });
});

describe('Orte & Navigation über Kartengrenzen', () => {
  it('erkennt Orte an Kachelpositionen', () => {
    expect(placesAt('town', 28, 21).map((p) => p.id)).toContain('fountain');
    expect(placesAt('park', 10, 13).map((p) => p.id)).toContain('stretch_meadow');
  });

  it('nächster Schritt: Innenraum → Stadt → Ziel', () => {
    expect(nextHop('gym', 'park')?.to).toBe('town');
    expect(nextHop('town', 'park')?.to).toBe('park');
    expect(nextHop('town', 'town')).toBeNull();
  });
});
