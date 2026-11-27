import { describe, expect, it } from 'vitest';
import { MAPS, spawnPosition } from '../../src/data/maps';
import { OBJECT_MAP } from '../../src/data/objects';
import { TILE_BY_CHAR } from '../../src/data/tiles';
import { NPCS } from '../../src/data/npcs';
import { EXERCISE_MAP } from '../../src/data/exercises';
import { ITEMS, ITEM_MAP } from '../../src/data/items';
import { RECIPES } from '../../src/data/recipes';
import { QUESTS, DAILY_QUEST_TEMPLATES } from '../../src/data/quests';

describe('Kartendaten', () => {
  for (const map of Object.values(MAPS)) {
    describe(map.id, () => {
      it('hat ein vollständiges Bodenraster mit bekannten Kacheln', () => {
        expect(map.ground).toHaveLength(map.height);
        for (const row of map.ground) {
          expect(row).toHaveLength(map.width);
          for (const ch of row) expect(TILE_BY_CHAR[ch], `Kachel "${ch}"`).toBeDefined();
        }
      });

      it('verwendet nur bekannte Objekte', () => {
        for (const o of map.objects) expect(OBJECT_MAP[o.type], o.type).toBeDefined();
      });

      it('Spawnpunkte liegen auf begehbaren Kacheln', () => {
        for (const [id, s] of Object.entries(map.spawns)) {
          const ch = map.ground[Math.floor(s.y)]?.[Math.floor(s.x)];
          expect(TILE_BY_CHAR[ch!]?.collides, `${map.id}:${id}`).toBe(false);
        }
      });

      it('Türen und Portale führen zu existierenden Spawnpunkten', () => {
        for (const o of map.objects) if (o.to) expect(MAPS[o.to.map].spawns[o.to.spawn], `${o.type} → ${o.to.map}:${o.to.spawn}`).toBeDefined();
        for (const p of map.portals) expect(MAPS[p.to].spawns[p.spawn], `${p.to}:${p.spawn}`).toBeDefined();
      });
    });
  }

  it('jedes Gebäude ist erreichbar und hat einen Rückweg', () => {
    const targets = MAPS.town.objects.filter((o) => o.to).map((o) => o.to!.map);
    expect(new Set(targets)).toEqual(new Set(['home', 'gym', 'market', 'park']));
    for (const id of ['home', 'gym', 'market'] as const) expect(MAPS[id].portals.some((p) => p.to === 'town')).toBe(true);
    expect(MAPS.park.objects.some((o) => o.to?.map === 'town')).toBe(true);
  });

  it('NPCs stehen auf begehbarem Boden ihrer Karte', () => {
    expect(NPCS.length).toBeGreaterThanOrEqual(3);
    for (const n of NPCS) {
      const ch = MAPS[n.mapId].ground[n.y]?.[n.x];
      expect(TILE_BY_CHAR[ch!]?.collides, n.id).toBe(false);
    }
  });

  it('Park hat vier Laufbahn-Checkpoints auf der Bahn', () => {
    const cps = MAPS.park.jogCheckpoints!;
    expect(cps).toHaveLength(4);
    for (const c of cps) expect(MAPS.park.ground[c.y][c.x]).toBe('t');
  });

  it('spawnPosition liefert Pixelkoordinaten', () => {
    const p = spawnPosition('home', 'bed');
    expect(p.x).toBeGreaterThan(0);
    expect(p.y).toBeGreaterThan(0);
  });
});

describe('Spieldaten', () => {
  it('alle Interaktionen verweisen auf gültige Übungen', () => {
    for (const map of Object.values(MAPS))
      for (const o of map.objects) {
        const it = o.interaction ?? OBJECT_MAP[o.type]?.interaction;
        if (it?.kind === 'exercise') expect(EXERCISE_MAP[it.exerciseId]).toBeDefined();
      }
  });

  it('Rezepte verwenden existierende Zutaten und Ergebnisse', () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(5);
    for (const r of RECIPES) {
      expect(ITEM_MAP[r.resultItemId]?.category).toBe('meal');
      for (const ing of r.ingredients) for (const id of ing.oneOf) expect(ITEM_MAP[id], id).toBeDefined();
    }
  });

  it('Quest-Belohnungen verweisen auf existierende Items', () => {
    expect(QUESTS.length).toBeGreaterThanOrEqual(5);
    for (const q of [...QUESTS, ...DAILY_QUEST_TEMPLATES]) for (const it of q.reward.items ?? []) expect(ITEM_MAP[it.itemId], it.itemId).toBeDefined();
  });

  it('Items haben eindeutige IDs und gültige Preise', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const i of ITEMS) expect(i.price).toBeGreaterThanOrEqual(0);
  });
});
