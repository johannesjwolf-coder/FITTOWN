import { describe, expect, it } from 'vitest';
import { admin, benchSet, createUser, fail, jogLap, makeFriends, ok } from './helpers';

describe('Events, gemeinsame Aktivitäten, Freundschafts-Challenges, Community-Ziele', () => {
  it('Events: Kalender, Teilnahme, Ergebnis, Belohnung genau einmal', async () => {
    const u = await createUser('ev');
    const v = await createUser('ev2');
    const events = await ok(u.client, 'get_events', { p_days: 14 });
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events[0]).toHaveProperty('location.map');
    expect(events.map((e: any) => e.definition_id)).toEqual(expect.arrayContaining(['fittown_marathon', 'bench_championship']));
    // Aktive Instanz für den Test erzeugen
    const a = admin();
    const { data: inst } = await a
      .from('event_instances')
      .insert({ definition_id: 'fittown_marathon', starts_at: new Date(Date.now() - 3600e3).toISOString(), ends_at: new Date(Date.now() + 3600e3).toISOString() })
      .select()
      .single();
    await ok(u.client, 'join_event', { p_instance: inst.id });
    await ok(v.client, 'join_event', { p_instance: inst.id });
    const r1 = await jogLap(u, 16);
    expect(r1.event).toMatchObject({ instance_id: inst.id, improved: true });
    expect(Number(r1.event.best)).toBe(400);
    await jogLap(u, 17);
    await jogLap(v, 15);
    const res = await ok(u.client, 'get_event_results', { p_instance: inst.id, p_limit: 10 });
    expect(res.entries[0].player.id).toBe(u.id);
    expect(Number(res.entries[0].score)).toBe(800);
    expect(res.me.rank).toBe(1);
    expect(await fail(u.client, 'claim_event_reward', { p_instance: inst.id })).toContain('not_finished');
    await a.from('event_instances').update({ ends_at: new Date(Date.now() - 1000).toISOString() }).eq('id', inst.id);
    const claim = await ok(u.client, 'claim_event_reward', { p_instance: inst.id });
    expect(claim.rank).toBe(1);
    expect(claim.reward.coins).toBe(300);
    expect(claim.reward.unlocks).toContain('title:champion');
    expect(await fail(u.client, 'claim_event_reward', { p_instance: inst.id })).toContain('already_claimed');
    const c2 = await ok(v.client, 'claim_event_reward', { p_instance: inst.id });
    expect(c2.rank).toBe(2);
    expect(c2.reward.coins).toBe(150);
    const counters = await ok(u.client, 'get_online_counters');
    expect(counters.eventPodiums).toBe(1);
    expect(counters.eventsJoined).toBe(1);
    const t = await ok(u.client, 'update_profile', { p_title: 'champion' });
    expect(t.title).toBe('champion');
    expect(await fail(u.client, 'join_event', { p_instance: inst.id })).toContain('event_not_active');
  });

  it('Gemeinsames Training: Lobby, Start, Fortschritt, Anti-Idle, Belohnung genau einmal', async () => {
    await admin().from('room_members').delete().neq('user_id', '00000000-0000-0000-0000-000000000000');
    const host = await createUser('ah');
    const p2 = await createUser('ap');
    const idle = await createUser('ai');
    const outsider = await createUser('ao');
    for (const u of [host, p2, idle]) await ok(u.client, 'join_world', {});
    expect(await fail(outsider.client, 'create_activity', { p_kind: 'training', p_params: {} })).toContain('not_allowed');
    const act = await ok(host.client, 'create_activity', { p_kind: 'training', p_params: { target_sets: 2 } });
    expect(act.status).toBe('lobby');
    await ok(p2.client, 'join_activity', { p_activity: act.id });
    await ok(idle.client, 'join_activity', { p_activity: act.id });
    expect(await fail(p2.client, 'start_activity', { p_activity: act.id })).toContain('not_allowed');
    const running = await ok(host.client, 'start_activity', { p_activity: act.id });
    expect(running.status).toBe('running');
    expect(running.group_target).toBe(6);
    expect(await fail(outsider.client, 'join_activity', { p_activity: act.id })).toContain('activity_not_open');
    for (const u of [host, p2]) {
      for (let i = 0; i < 3; i++) {
        const r = await benchSet(u, 8, { params: { activity_id: act.id } });
        expect(r.activity.activity_id).toBe(act.id);
      }
    }
    const done = await ok(host.client, 'get_activity', { p_activity: act.id });
    expect(done.group_progress).toBe(6);
    expect(done.status).toBe('finished');
    expect(done.participants).toHaveLength(3);
    expect(await fail(idle.client, 'claim_activity_reward', { p_activity: act.id })).toContain('not_eligible');
    const claim = await ok(host.client, 'claim_activity_reward', { p_activity: act.id });
    expect(claim.reward.coins).toBe(60);
    expect(await fail(host.client, 'claim_activity_reward', { p_activity: act.id })).toContain('already_claimed');
    await ok(p2.client, 'claim_activity_reward', { p_activity: act.id });
    expect((await ok(host.client, 'get_online_counters')).sharedActivities).toBe(1);
  });

  it('Rennen: jede Person eine Runde, Ergebnis nach Zeit', async () => {
    const a = await createUser('ra');
    const b = await createUser('rb');
    for (const u of [a, b]) await ok(u.client, 'join_world', {});
    const race = await ok(a.client, 'create_activity', { p_kind: 'race', p_params: {} });
    await ok(b.client, 'join_activity', { p_activity: race.id });
    await ok(a.client, 'start_activity', { p_activity: race.id });
    await jogLap(a, 18, { activity_id: race.id });
    await jogLap(b, 16, { activity_id: race.id });
    const fin = await ok(a.client, 'get_activity', { p_activity: race.id });
    expect(fin.status).toBe('finished');
    const best = fin.participants.map((p: any) => Number(p.progress.best_lap)).sort();
    expect(best).toEqual([16, 18]);
    await ok(b.client, 'claim_activity_reward', { p_activity: race.id });
  });

  it('Freundschafts-Challenge: annehmen, werten, Gewinner, Belohnung genau einmal', async () => {
    const a = await createUser('ca');
    const b = await createUser('cb');
    const stranger = await createUser('cs');
    expect(await fail(a.client, 'create_friend_challenge', { p_opponent: stranger.id, p_metric: 'reps', p_hours: 1 })).toContain('not_friends');
    await makeFriends(a, b);
    const ch = await ok(a.client, 'create_friend_challenge', { p_opponent: b.id, p_metric: 'reps', p_hours: 2 });
    expect(ch.status).toBe('pending');
    const notes = await ok(b.client, 'get_notifications', {});
    expect(notes.some((n: any) => n.kind === 'challenge' && n.payload.challenge_id === ch.id)).toBe(true);
    expect(await fail(a.client, 'respond_friend_challenge', { p_challenge: ch.id, p_accept: true })).toContain('not_found');
    const active = await ok(b.client, 'respond_friend_challenge', { p_challenge: ch.id, p_accept: true });
    expect(active.status).toBe('active');
    await benchSet(a, 8);
    await benchSet(a, 7);
    await benchSet(b, 6);
    await admin().from('friend_challenges').update({ ends_at: new Date(Date.now() - 1000).toISOString() }).eq('id', ch.id);
    const list = await ok(a.client, 'get_friend_challenges');
    const fin = list.find((c: any) => c.id === ch.id);
    expect(fin.status).toBe('finished');
    expect(Number(fin.creator_score)).toBe(15);
    expect(Number(fin.opponent_score)).toBe(6);
    expect(fin.winner_id).toBe(a.id);
    const ra = await ok(a.client, 'claim_friend_challenge_reward', { p_challenge: ch.id });
    expect(ra.reward.coins).toBe(100);
    const rb = await ok(b.client, 'claim_friend_challenge_reward', { p_challenge: ch.id });
    expect(rb.reward.coins).toBe(25);
    expect(await fail(a.client, 'claim_friend_challenge_reward', { p_challenge: ch.id })).toContain('already_claimed');
    expect((await ok(a.client, 'get_online_counters')).challengesWon).toBe(1);
  });

  it('Community-Ziele: serverseitiger Fortschritt und Belohnung', async () => {
    const u = await createUser('co');
    const before = await ok(u.client, 'get_community_goals');
    const garden = before.find((g: any) => g.unlock_key === 'community:garden');
    expect(garden).toBeTruthy();
    await benchSet(u, 8);
    const after = await ok(u.client, 'get_community_goals');
    const g2 = after.find((g: any) => g.id === garden.id);
    expect(Number(g2.progress)).toBe(Number(garden.progress) + 1);
    expect(Number(g2.my_contribution)).toBe(1);
    expect(await fail(u.client, 'claim_community_reward', { p_goal: garden.id })).toContain('not_finished');
    await admin().from('community_goals').update({ completed_at: new Date().toISOString() }).eq('id', garden.id);
    const claim = await ok(u.client, 'claim_community_reward', { p_goal: garden.id });
    expect(claim.reward.unlocks).toContain('title:community_hero');
    expect(await fail(u.client, 'claim_community_reward', { p_goal: garden.id })).toContain('already_claimed');
    const nobody = await createUser('cn');
    expect(await fail(nobody.client, 'claim_community_reward', { p_goal: garden.id })).toContain('not_eligible');
    await admin().from('community_goals').update({ completed_at: null }).eq('id', garden.id);
  });
});
