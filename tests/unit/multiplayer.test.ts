import { describe, expect, it, beforeEach } from 'vitest';
import { interpolate, remoteRegistry, type Snapshot } from '../../src/online/multiplayer/remoteRegistry';
import { DEFAULT_APPEARANCE } from '../../src/data/appearance';
import type { PresenceState } from '../../src/online/types';

const snap = (t: number, x: number, y = 0): Snapshot => ({ t, x, y, f: 0, a: 'w' });
const presence = (uid: string, map: PresenceState['map'] = 'town'): PresenceState => ({
  uid,
  username: uid,
  name: uid,
  appearance: DEFAULT_APPEARANCE,
  level: 1,
  tier: 'rookie',
  title: null,
  club_tag: null,
  prestige: 0,
  map,
  status: 'online',
  activity: null,
  joined_at: 0,
});

describe('Interpolation anderer Spieler', () => {
  it('liefert null ohne Daten und hält die erste Position vor dem ersten Snapshot', () => {
    expect(interpolate([], 100)).toBeNull();
    expect(interpolate([snap(100, 10)], 50)?.x).toBe(10);
  });

  it('interpoliert linear zwischen zwei Snapshots', () => {
    const p = interpolate([snap(0, 0), snap(100, 50)], 50);
    expect(p?.x).toBeCloseTo(25);
  });

  it('extrapoliert nicht über den letzten Snapshot hinaus', () => {
    expect(interpolate([snap(0, 0), snap(100, 50)], 500)?.x).toBe(50);
  });

  it('springt bei grossen Distanzen (Teleport/Kartenwechsel) statt zu gleiten', () => {
    const p = interpolate([snap(0, 0), snap(100, 400)], 10);
    expect(p?.x).toBe(400);
  });
});

describe('Remote-Registry', () => {
  beforeEach(() => remoteRegistry.clear());

  it('Positionen nur für bekannte Spieler, Kartenwechsel leert den Puffer', () => {
    remoteRegistry.pushPos({ u: 'a', x: 1, y: 1, f: 0, a: 'i', t: 0 }, 'town');
    expect(remoteRegistry.players.size).toBe(0);
    remoteRegistry.upsertPresence(presence('a'));
    remoteRegistry.pushPos({ u: 'a', x: 1, y: 1, f: 0, a: 'i', t: 0 }, 'town');
    expect(remoteRegistry.players.get('a')?.snapshots).toHaveLength(1);
    remoteRegistry.upsertPresence(presence('a', 'gym'));
    expect(remoteRegistry.players.get('a')?.snapshots).toHaveLength(0);
  });

  it('Puffer ist begrenzt und verlassene Spieler werden entfernt', () => {
    remoteRegistry.upsertPresence(presence('a'));
    remoteRegistry.upsertPresence(presence('b'));
    for (let i = 0; i < 50; i++) remoteRegistry.pushPos({ u: 'a', x: i, y: 0, f: 0, a: 'w', t: i }, 'town');
    expect(remoteRegistry.players.get('a')!.snapshots.length).toBeLessThanOrEqual(20);
    remoteRegistry.removeMissing(new Set(['a']));
    expect(remoteRegistry.players.has('b')).toBe(false);
  });

  it('Emotes werden zeitlich gefiltert', () => {
    remoteRegistry.pushEmote({ uid: 'a', emote: 'wave', at: 10 });
    remoteRegistry.pushEmote({ uid: 'a', emote: 'clap', at: 20 });
    expect(remoteRegistry.emotesSince(15).map((e) => e.emote)).toEqual(['clap']);
  });
});
