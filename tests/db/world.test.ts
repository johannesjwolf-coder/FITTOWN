import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { admin, createUser, fail, makeFriends, ok, setConfig, type TestUser } from './helpers';

function subscribe(client: SupabaseClient, topic: string): Promise<{ status: string; channel: RealtimeChannel }> {
  return new Promise((resolve) => {
    const channel = client.channel(topic, { config: { private: true, broadcast: { self: false } } });
    const timer = setTimeout(() => resolve({ status: 'TIMEOUT', channel }), 15000);
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(timer);
        resolve({ status, channel });
      }
    });
  });
}

describe('Welt-Instanzen & Realtime-Autorisierung', () => {
  beforeAll(async () => {
    await admin().from('room_members').delete().neq('user_id', '00000000-0000-0000-0000-000000000000');
    await setConfig('room_capacity', 2);
  });
  afterAll(async () => {
    await setConfig('room_capacity', 20);
  });

  it('verteilt Spieler bei voller Instanz auf neue Instanzen; Freunde können nachkommen, wenn Platz ist', async () => {
    const a = await createUser('wa');
    const b = await createUser('wb');
    const c = await createUser('wc');
    const ra = await ok(a.client, 'join_world', {});
    const rb = await ok(b.client, 'join_world', {});
    expect(rb.room_id).toBe(ra.room_id);
    expect(rb.members).toBe(2);
    const rc = await ok(c.client, 'join_world', {});
    expect(rc.room_id).not.toBe(ra.room_id);
    expect(rc.instance_no).toBeGreaterThan(ra.instance_no);
    // Erneutes Beitreten behält die eigene Instanz
    const ra2 = await ok(a.client, 'join_world', {});
    expect(ra2.room_id).toBe(ra.room_id);
    // Freund von c will zu c (Platz frei)
    const d = await createUser('wd');
    await makeFriends(c, d);
    const rd = await ok(d.client, 'join_world', { p_friend: c.id });
    expect(rd.room_id).toBe(rc.room_id);
    // Freund von a will zu a, aber Instanz ist voll → andere Instanz
    const e = await createUser('we');
    await makeFriends(a, e);
    const re = await ok(e.client, 'join_world', { p_friend: a.id });
    expect(re.room_id).not.toBe(ra.room_id);
    // Ohne Freundschaft nicht nachreisen
    expect(await fail(b.client, 'join_world', { p_friend: c.id })).toContain('not_friends');
    // Heartbeat
    const hb = await ok(a.client, 'world_heartbeat', { p_room: ra.room_id, p_map: 'gym', p_status: 'gym', p_activity: 'train:bench_press' });
    expect(hb.ok).toBe(true);
    const wrong = await ok(c.client, 'world_heartbeat', { p_room: ra.room_id, p_map: 'gym', p_status: 'gym', p_activity: null });
    expect(wrong.ok).toBe(false);
    expect(await fail(a.client, 'world_heartbeat', { p_room: ra.room_id, p_map: 'mond', p_status: 'gym', p_activity: null })).toContain('implausible');
    // Freundesstatus: Freund e sieht a (online_status = friends)
    const social = await ok(e.client, 'get_social');
    const fa = social.friends.find((f: any) => f.id === a.id);
    expect(fa.presence.online).toBe(true);
    expect(fa.presence.map).toBe('gym');
    expect(fa.presence.room_id).toBe(ra.room_id);
    await ok(a.client, 'leave_world');
    const social2 = await ok(e.client, 'get_social');
    expect(social2.friends.find((f: any) => f.id === a.id).presence.online).toBe(false);
  });

  it('nur Mitglieder eines Raums dürfen dessen private Kanäle abonnieren und senden', async () => {
    await setConfig('room_capacity', 20);
    await admin().from('room_members').delete().neq('user_id', '00000000-0000-0000-0000-000000000000');
    const a: TestUser = await createUser('rta');
    const b: TestUser = await createUser('rtb');
    const outsider: TestUser = await createUser('rto');
    const room = await ok(a.client, 'join_world', {});
    const roomB = await ok(b.client, 'join_world', {});
    expect(roomB.room_id).toBe(room.room_id);
    // Outsider in eine eigene Instanz zwingen
    await setConfig('room_capacity', 2);
    const roomO = await ok(outsider.client, 'join_world', {});
    expect(roomO.room_id).not.toBe(room.room_id);
    await setConfig('room_capacity', 20);

    for (const u of [a, b, outsider]) await u.client.realtime.setAuth();
    const topic = `room:${room.room_id}:town`;
    const subA = await subscribe(a.client, topic);
    const subB = await subscribe(b.client, topic);
    expect(subA.status).toBe('SUBSCRIBED');
    expect(subB.status).toBe('SUBSCRIBED');
    const received = new Promise<any>((resolve) => {
      subB.channel.on('broadcast', { event: 'pos' }, (msg) => resolve(msg.payload));
    });
    await new Promise((r) => setTimeout(r, 300));
    const sendRes = await subA.channel.send({ type: 'broadcast', event: 'pos', payload: { u: a.id, x: 10, y: 20, f: 0, a: 'w', t: Date.now() } });
    expect(sendRes).toBe('ok');
    const payload = await Promise.race([received, new Promise((r) => setTimeout(() => r(null), 8000))]);
    expect(payload).toMatchObject({ u: a.id, x: 10, y: 20 });

    const subOut = await subscribe(outsider.client, topic);
    expect(subOut.status).not.toBe('SUBSCRIBED');
    // Eigener Raum geht
    const own = await subscribe(outsider.client, `room:${roomO.room_id}`);
    expect(own.status).toBe('SUBSCRIBED');
    for (const u of [a, b, outsider]) await u.client.removeAllChannels();
  });
});
