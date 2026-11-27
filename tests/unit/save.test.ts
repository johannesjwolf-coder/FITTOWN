import { describe, expect, it } from 'vitest';
import { KEYS, parseSave, SaveService, serializeSave, repairState } from '../../src/services/saveService';
import { MemoryStorageAdapter } from '../../src/services/storage/StorageAdapter';
import { freshGame, withItems } from './helpers';

describe('Speicherstände', () => {
  it('Serialisieren und Laden ergibt denselben Zustand', () => {
    const g = withItems(freshGame(), { omelette: 2 });
    const r = parseSave(serializeSave(g));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state).toEqual(g);
    expect(r.repaired).toHaveLength(0);
  });

  it('ungültiges JSON und fremde Formate werden abgelehnt', () => {
    expect(parseSave('{kaputt').ok).toBe(false);
    expect(parseSave(JSON.stringify({ hello: 1 })).ok).toBe(false);
    expect(parseSave(JSON.stringify({ format: 'fittown-save', version: 999, state: {} })).ok).toBe(false);
  });

  it('repariert beschädigte Felder statt abzustürzen', () => {
    const g = freshGame();
    const raw = JSON.parse(JSON.stringify(g));
    raw.player.coins = -500;
    raw.needs.energy = 9999;
    raw.inventory.slots[0] = { itemId: 'gibtsnicht', qty: 5 };
    raw.inventory.slots[1] = { itemId: 'fruit', qty: -3 };
    raw.inventory.slots[2] = { itemId: 'gym_gloves', qty: 1 };
    raw.inventory.slots[3] = { itemId: 'gym_gloves', qty: 1 };
    raw.quests.q_shopping = { status: 'unsinn', progress: 'x' };
    raw.world = { mapId: 'mond', x: 1, y: 1 };
    const r = repairState(raw);
    expect(r).not.toBeNull();
    const s = r!.state;
    expect(s.player.coins).toBe(0);
    expect(s.needs.energy).toBe(100);
    expect(s.inventory.slots[0]).toBeNull();
    expect(s.inventory.slots[1]).toBeNull();
    expect(s.inventory.slots.filter((x) => x?.itemId === 'gym_gloves')).toHaveLength(1);
    expect(s.quests.q_shopping.status).toBe('active');
    expect(s.world.mapId).toBe('home');
    expect(r!.repaired.length).toBeGreaterThan(0);
  });

  it('fällt bei beschädigtem Hauptstand auf das Backup zurück', async () => {
    const storage = new MemoryStorageAdapter();
    const svc = new SaveService(storage);
    const g = freshGame();
    await svc.save(g);
    await svc.save({ ...g, player: { ...g.player, coins: 999 } });
    await storage.write(KEYS.main, '{defekt');
    const r = await svc.load();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.fromBackup).toBe(true);
    expect(r.state.player.coins).toBe(g.player.coins);
  });

  it('Export/Import und Löschen', async () => {
    const svc = new SaveService(new MemoryStorageAdapter());
    const g = freshGame();
    const { content, filename } = svc.exportSave(g);
    expect(filename).toMatch(/^fittown-Testi-tag1-/);
    const imp = await svc.importSave(content);
    expect(imp.ok).toBe(true);
    expect((await svc.peek())?.valid).toBe(true);
    await svc.deleteSave();
    expect(await svc.peek()).toBeNull();
    expect((await svc.importSave('nicht json')).ok).toBe(false);
  });
});
