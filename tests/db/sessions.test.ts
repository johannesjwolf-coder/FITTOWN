import { describe, expect, it } from 'vitest';
import { admin, backdate, benchSet, createUser, fail, jogLap, makeFriends, ok } from './helpers';

describe('Servervalidierte Ergebnisse, Ranglisten, Saisons, Online-Challenges', () => {
  it('zu schnelle, unplausible und doppelte Einreichungen werden abgelehnt', async () => {
    const u = await createUser('sv');
    const s1 = await ok(u.client, 'start_session', { p_kind: 'training_set', p_params: { exercise_id: 'bench_press', load_index: 0 } });
    expect(s1.verifiable).toBe(true);
    const fast = await ok(u.client, 'submit_session', { p_session: s1.session_id, p_result: { reps: 8, perfect: 8, misses: 0 } });
    expect(fast.accepted).toBe(false);
    expect(fast.reason).toBe('too_fast');
    expect(fast.xp).toBe(0);
    expect(await fail(u.client, 'submit_session', { p_session: s1.session_id, p_result: { reps: 8 } })).toContain('session_invalid');

    const s2 = await ok(u.client, 'start_session', { p_kind: 'training_set', p_params: { exercise_id: 'bench_press', load_index: 0 } });
    await backdate(s2.session_id, 60);
    const bad = await ok(u.client, 'submit_session', { p_session: s2.session_id, p_result: { reps: 50, perfect: 0, misses: 0 } });
    expect(bad.accepted).toBe(false);
    expect(bad.reason).toBe('implausible');

    const s3 = await ok(u.client, 'start_session', { p_kind: 'training_set', p_params: { exercise_id: 'bench_press', load_index: 0 } });
    await backdate(s3.session_id, 60);
    const wrongType = await ok(u.client, 'submit_session', { p_session: s3.session_id, p_result: { reps: '8' } });
    expect(wrongType.accepted).toBe(false);

    expect(await fail(u.client, 'start_session', { p_kind: 'training_set', p_params: { exercise_id: 'bench_press', load_index: 99 } })).toContain('implausible');
    expect(await fail(u.client, 'start_session', { p_kind: 'cheat', p_params: {} })).toContain('implausible');
    // Fremde Session nicht einreichbar
    const other = await createUser('sv2');
    const s4 = await ok(u.client, 'start_session', { p_kind: 'jog_lap', p_params: {} });
    expect(await fail(other.client, 'submit_session', { p_session: s4.session_id, p_result: { seconds: 20 } })).toContain('session_invalid');
    // Runde unter Mindestzeit
    await backdate(s4.session_id, 30);
    const tooFastLap = await ok(u.client, 'submit_session', { p_session: s4.session_id, p_result: { seconds: 5 } });
    expect(tooFastLap.reason).toBe('too_fast');
    // Behauptete Rundenzeit kürzer als vergangene Serverzeit ist ok, länger nicht
    const s5 = await ok(u.client, 'start_session', { p_kind: 'jog_lap', p_params: {} });
    await backdate(s5.session_id, 14);
    const lie = await ok(u.client, 'submit_session', { p_session: s5.session_id, p_result: { seconds: 40 } });
    expect(lie.reason).toBe('too_fast');
  });

  it('gültige Sätze aktualisieren verifizierte Statistiken, Rekorde und Ranglisten', async () => {
    const u = await createUser('st');
    const r = await benchSet(u, 8, { perfect: 4 });
    expect(r.accepted).toBe(true);
    expect(r.verified).toBe(true);
    // (8 + 2) * 3 * 1 * 1 = 30
    expect(r.xp).toBe(30);
    expect(r.season_points).toBe(15);
    expect(r.new_records.map((x: any) => x.key)).toEqual(expect.arrayContaining(['bench_load', 'bench_1rm', 'minigame_score']));
    const acc = await ok(u.client, 'get_my_account');
    expect(acc.stats.total_sets).toBe(1);
    expect(acc.stats.verified_xp).toBe(30);
    expect(Number(acc.stats.best_bench)).toBe(20);
    expect(acc.profile.verified_xp).toBe(30);
    const lb = await ok(u.client, 'get_leaderboard', { p_board: 'strength', p_period: 'alltime', p_scope: 'global', p_offset: 0, p_limit: 100, p_search: null });
    expect(lb.me.player.id).toBe(u.id);
    expect(Number(lb.me.value)).toBeCloseTo(25.3, 1);
    expect(lb.me.detail).toMatchObject({ load: 20, reps: 8 });
    // Nicht verifizierte Last (zu schwer für das verifizierte Skill-Level) zählt nicht für Rekorde
    const s = await ok(u.client, 'start_session', { p_kind: 'training_set', p_params: { exercise_id: 'bench_press', load_index: 7 } });
    expect(s.verifiable).toBe(false);
    await backdate(s.session_id, 30);
    const unv = await ok(u.client, 'submit_session', { p_session: s.session_id, p_result: { reps: 8, perfect: 0, misses: 0 } });
    expect(unv.accepted).toBe(true);
    expect(unv.verified).toBe(false);
    expect(unv.reason).toBe('load_not_verified');
    const acc2 = await ok(u.client, 'get_my_account');
    expect(Number(acc2.stats.best_bench)).toBe(20);
  });

  it('Anti-Farming: abnehmende XP und gedeckelte Saisonpunkte', async () => {
    const u = await createUser('af');
    const xps: number[] = [];
    const pts: number[] = [];
    for (let i = 0; i < 9; i++) {
      const r = await benchSet(u, 8, { exercise: 'bicep_curls' });
      xps.push(r.xp);
      pts.push(r.season_points);
    }
    // curls: 8 Wdh * 2 XP = 16; ab Satz 5: 8, ab Satz 9: 2
    expect(xps.slice(0, 4)).toEqual([16, 16, 16, 16]);
    expect(xps[4]).toBe(8);
    expect(xps[8]).toBe(2);
    expect(pts[0]).toBe(15);
    expect(pts[1]).toBe(10);
    for (let i = 0; i < 5; i++) await benchSet(u, 8, { exercise: 'lat_pulldown' });
    const capped = await benchSet(u, 8, { exercise: 'lat_pulldown' });
    expect(capped.season_points).toBe(3);
  });

  it('schnellste Runde sortiert aufsteigend; Freundes-Scope filtert; Suche behält Rang', async () => {
    const a = await createUser('la');
    const b = await createUser('lb');
    const c = await createUser('lc');
    await jogLap(a, 20);
    await jogLap(b, 15);
    await jogLap(c, 30);
    await makeFriends(a, b);
    const global = await ok(a.client, 'get_leaderboard', { p_board: 'fastest_lap', p_period: 'week', p_scope: 'global', p_offset: 0, p_limit: 100, p_search: null });
    const ids = global.entries.map((e: any) => e.player.id);
    expect(ids.indexOf(b.id)).toBeLessThan(ids.indexOf(a.id));
    expect(ids.indexOf(a.id)).toBeLessThan(ids.indexOf(c.id));
    const friends = await ok(a.client, 'get_leaderboard', { p_board: 'fastest_lap', p_period: 'week', p_scope: 'friends', p_offset: 0, p_limit: 100, p_search: null });
    expect(friends.entries.map((e: any) => e.player.id).sort()).toEqual([a.id, b.id].sort());
    expect(friends.entries[0].player.id).toBe(b.id);
    expect(friends.me.rank).toBe(2);
    const search = await ok(a.client, 'get_leaderboard', { p_board: 'fastest_lap', p_period: 'week', p_scope: 'global', p_offset: 0, p_limit: 100, p_search: c.username });
    expect(search.entries).toHaveLength(1);
    expect(search.entries[0].rank).toBe(global.entries.find((e: any) => e.player.id === c.id).rank);
    // Ausblenden aus globalen Ranglisten
    await ok(c.client, 'update_profile', { p_privacy: { show_on_leaderboards: false } });
    const hidden = await ok(a.client, 'get_leaderboard', { p_board: 'fastest_lap', p_period: 'week', p_scope: 'global', p_offset: 0, p_limit: 100, p_search: null });
    expect(hidden.entries.map((e: any) => e.player.id)).not.toContain(c.id);
    const ownView = await ok(c.client, 'get_leaderboard', { p_board: 'fastest_lap', p_period: 'week', p_scope: 'global', p_offset: 0, p_limit: 100, p_search: null });
    expect(ownView.me.player.id).toBe(c.id);
    // Level-Rangliste
    const lvl = await ok(a.client, 'get_leaderboard', { p_board: 'level', p_period: 'alltime', p_scope: 'global', p_offset: 0, p_limit: 10, p_search: null });
    expect(lvl.me.detail.level).toBeGreaterThanOrEqual(1);
    expect(await fail(a.client, 'get_leaderboard', { p_board: 'coins', p_period: 'alltime', p_scope: 'global', p_offset: 0, p_limit: 10, p_search: null })).toContain('implausible');
  });

  it('Saisonbelohnungen nur für beendete Saisons und genau einmal', async () => {
    const u = await createUser('se');
    const season = await ok(u.client, 'get_season');
    const cur = season.season.id as number;
    await benchSet(u, 8);
    const now = await ok(u.client, 'get_season');
    expect(now.me.points).toBe(15);
    expect(now.me.league).toBe('bronze');
    expect(now.me.next_league).toBe('silver');
    expect(now.me.next_league_points).toBe(300);
    expect((await ok(u.client, 'claim_season_rewards')).claimed).toHaveLength(0);
    // Vergangene Saison simulieren
    const prev = cur - 1;
    const a = admin();
    await a.from('seasons').upsert({ id: prev, name: 'Saison ' + prev, starts_at: new Date(Date.now() - 60 * 86400e3).toISOString(), ends_at: new Date(Date.now() - 30 * 86400e3).toISOString() });
    const { error } = await a.from('season_scores').insert({ season_id: prev, user_id: u.id, points: 900 });
    expect(error).toBeNull();
    const info = await ok(u.client, 'get_season');
    expect(info.unclaimed_rewards).toBe(1);
    expect(info.history[0]).toMatchObject({ season_id: prev, points: 900, league: 'gold', reward_claimed: false });
    const claim = await ok(u.client, 'claim_season_rewards');
    expect(claim.claimed).toHaveLength(1);
    expect(claim.claimed[0]).toMatchObject({ season_id: prev, league: 'gold', reward: { coins: 200, unlocks: ['frame:season_gold'] } });
    expect((await ok(u.client, 'claim_season_rewards')).claimed).toHaveLength(0);
    const info2 = await ok(u.client, 'get_season');
    expect(info2.history[0].reward_claimed).toBe(true);
    // Master → Titel serverseitig
    const m = await createUser('sm');
    await a.from('season_scores').insert({ season_id: prev, user_id: m.id, points: 5000 });
    const mc = await ok(m.client, 'claim_season_rewards');
    expect(['master', 'champion']).toContain(mc.claimed[0].league);
    const t = await ok(m.client, 'update_profile', { p_title: 'season_champion' });
    expect(t.title).toBe('season_champion');
  });

  it('Online-Challenges: Fortschritt, Abholen genau einmal', async () => {
    const u = await createUser('oc');
    const ch = await ok(u.client, 'get_online_challenges');
    expect(ch.daily).toHaveLength(3);
    expect(ch.weekly).toHaveLength(3);
    const first = ch.daily[0];
    expect(await fail(u.client, 'claim_online_challenge', { p_template: first.template_id, p_period: first.period_key })).toContain('not_finished');
    await admin()
      .from('challenge_progress')
      .upsert({ user_id: u.id, template_id: first.template_id, period_key: first.period_key, progress: first.target, completed_at: new Date().toISOString() });
    const claim = await ok(u.client, 'claim_online_challenge', { p_template: first.template_id, p_period: first.period_key });
    expect(claim.reward.coins).toBe(25);
    expect(claim.xp).toBe(40);
    expect(await fail(u.client, 'claim_online_challenge', { p_template: first.template_id, p_period: first.period_key })).toContain('already_claimed');
    expect(await fail(u.client, 'claim_online_challenge', { p_template: first.template_id, p_period: '2000-01-01' })).toContain('not_eligible');
    const after = await ok(u.client, 'get_online_challenges');
    expect(after.daily.find((c: any) => c.template_id === first.template_id).claimed).toBe(true);
    const counters = await ok(u.client, 'get_online_counters');
    expect(counters.onlineChallenges).toBe(1);
    // Echter Fortschritt durch Ergebnisse (Abwechslung zählt in distinct_* Challenges)
    await benchSet(u, 8);
    const prog = await admin().from('challenge_progress').select('template_id, progress').eq('user_id', u.id);
    const byId = Object.fromEntries((prog.data ?? []).map((r: any) => [r.template_id, r.progress]));
    expect(byId.d_sets).toBe(1);
    expect(byId.d_variety).toBe(1);
    expect(byId.w_variety).toBe(1);
  });

  it('Achievements: verifizierbare nur mit Serverleistung, andere werden protokolliert', async () => {
    const u = await createUser('ac');
    const r0 = await ok(u.client, 'sync_achievements', { p_ids: ['first_steps', 'master_chef', 'centurion', 'gibtsnicht'] });
    expect(r0.verified).toEqual([]);
    expect(r0.recorded).toEqual(['master_chef']);
    await benchSet(u, 8);
    const r1 = await ok(u.client, 'sync_achievements', { p_ids: ['first_steps', 'centurion'] });
    expect(r1.verified).toEqual(['first_steps']);
    const acc = await ok(u.client, 'get_my_account');
    expect(acc.stats.achievements_verified).toBe(1);
  });
});
