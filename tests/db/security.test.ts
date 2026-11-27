import { describe, expect, it } from 'vitest';
import { admin, anon, APPEARANCE, createUser, fail, ok, uniqueName } from './helpers';

describe('Sicherheit & Profile', () => {
  it('anonyme Clients können keine API-Funktionen aufrufen', async () => {
    const { error } = await anon().rpc('get_my_account');
    expect(error).toBeTruthy();
    const { error: e2 } = await anon().from('profiles').select('*');
    expect(e2).toBeTruthy();
  });

  it('get_my_account meldet needs_username ohne Profil', async () => {
    const u = await createUser('np', { profile: false });
    const acc = await ok(u.client, 'get_my_account');
    expect(acc.needs_username).toBe(true);
    expect(acc.profile).toBeNull();
    expect(typeof acc.server_time).toBe('string');
  });

  it('Benutzernamen sind case-insensitiv eindeutig und validiert', async () => {
    const a = await createUser('ua', { profile: false });
    const b = await createUser('ub', { profile: false });
    const name = uniqueName('Kim');
    const prof = await ok(a.client, 'claim_username', { p_username: name, p_display_name: 'Kim', p_appearance: APPEARANCE });
    expect(prof.username).toBe(name);
    expect(prof.level).toBe(1);
    expect(prof.career_tier).toBe('rookie');
    expect(prof).not.toHaveProperty('email');
    expect(await fail(b.client, 'claim_username', { p_username: name.toUpperCase(), p_display_name: 'Kim', p_appearance: APPEARANCE })).toContain('username_taken');
    expect(await fail(b.client, 'claim_username', { p_username: 'a b', p_display_name: 'Kim', p_appearance: APPEARANCE })).toContain('invalid_username');
    expect(await fail(b.client, 'claim_username', { p_username: uniqueName('x'), p_display_name: 'K', p_appearance: APPEARANCE })).toContain('invalid_display_name');
    expect(await fail(b.client, 'claim_username', { p_username: uniqueName('x'), p_display_name: 'Kim', p_appearance: { top: 'x' } })).toContain('implausible');
  });

  it('player_saves sind per RLS isoliert', async () => {
    const a = await createUser('sa');
    const b = await createUser('sb');
    const { error } = await a.client.from('player_saves').upsert({ user_id: a.id, data: { secret: 42 }, save_version: 2, saved_at: new Date().toISOString() });
    expect(error).toBeNull();
    const { data: own } = await a.client.from('player_saves').select('*').eq('user_id', a.id);
    expect(own).toHaveLength(1);
    const { data: foreign } = await b.client.from('player_saves').select('*').eq('user_id', a.id);
    expect(foreign).toHaveLength(0);
    const { error: e1 } = await b.client.from('player_saves').insert({ user_id: a.id, data: {}, save_version: 1 });
    expect(e1).toBeTruthy();
    await b.client.from('player_saves').update({ data: { hacked: true } }).eq('user_id', a.id);
    const { data: still } = await admin().from('player_saves').select('data').eq('user_id', a.id).single();
    expect(still?.data).toEqual({ secret: 42 });
    const big = { blob: 'x'.repeat(700_000) };
    const { error: e2 } = await a.client.from('player_saves').upsert({ user_id: a.id, data: big, save_version: 2 });
    expect(e2?.message ?? '').toContain('payload');
  });

  it('Clients können Level/XP/Ranglisten/Belohnungen/Benachrichtigungen nicht direkt schreiben', async () => {
    const a = await createUser('ca');
    const b = await createUser('cb');
    await a.client.from('profiles').update({ level: 99, verified_xp: 999999 }).eq('id', a.id);
    const acc = await ok(a.client, 'get_my_account');
    expect(acc.profile.level).toBe(1);
    expect(acc.profile.verified_xp).toBe(0);
    const writes = await Promise.all([
      a.client.from('player_stats').update({ verified_xp: 5000 }).eq('user_id', a.id),
      a.client.from('leaderboard_entries').insert({ board: 'level', period_key: 'alltime', user_id: a.id, value: 1e9 }),
      a.client.from('reward_transactions').insert({ user_id: a.id, source: 'season', source_key: '1' }),
      a.client.from('notifications').insert({ user_id: b.id, kind: 'system', payload: {} }),
      a.client.from('season_scores').insert({ season_id: 1, user_id: a.id, points: 99999 }),
      a.client.from('game_config').update({ value: 1000 }).eq('key', 'room_capacity'),
    ]);
    for (const w of writes) expect(w.error).toBeTruthy();
    const { data: stats } = await admin().from('player_stats').select('verified_xp').eq('user_id', a.id).single();
    expect(stats?.verified_xp).toBe(0);
    // Fremde Profile nicht direkt lesbar (nur gefiltert per RPC)
    const { data: foreign } = await a.client.from('profiles').select('*').eq('id', b.id);
    expect(foreign).toHaveLength(0);
    // Interne Funktionen nicht aufrufbar
    const { error: internal } = await a.client.rpc('_add_verified_xp', { p_user: a.id, p_xp: 100000 });
    expect(internal).toBeTruthy();
  });

  it('update_profile validiert Anzeige, Privatsphäre, Status und Titel', async () => {
    const a = await createUser('up');
    const p = await ok(a.client, 'update_profile', { p_display_name: 'Neuer Name', p_privacy: { online_status: 'nobody' }, p_status: 'gym' });
    expect(p.display_name).toBe('Neuer Name');
    expect(p.privacy.online_status).toBe('nobody');
    expect(p.privacy.show_on_leaderboards).toBe(true);
    expect(p.status).toBe('gym');
    expect(await fail(a.client, 'update_profile', { p_privacy: { online_status: 'alle' } })).toContain('implausible');
    expect(await fail(a.client, 'update_profile', { p_title: 'fittown_legend' })).toContain('not_eligible');
    const t = await ok(a.client, 'update_profile', { p_title: 'rookie' });
    expect(t.title).toBe('rookie');
    // Kosmetische Titel dürfen synchronisiert werden, kompetitive nicht ohne Leistung
    const s = await ok(a.client, 'sync_titles', { p_titles: ['master_chef', 'fittown_legend', 'season_champion'] });
    expect(s.granted).toEqual(['master_chef']);
    const cleared = await ok(a.client, 'update_profile', { p_title: '' });
    expect(cleared.title).toBeNull();
  });

  it('Rate Limits greifen', async () => {
    const a = await createUser('rl');
    let limited = false;
    for (let i = 0; i < 35; i++) {
      const { error } = await a.client.rpc('search_players', { p_query: 'zz' + i, p_limit: 5 });
      if (error?.message.includes('rate_limited')) {
        limited = true;
        break;
      }
    }
    expect(limited).toBe(true);
  });

  it('delete_my_account löscht Account und Daten', async () => {
    const a = await createUser('del');
    await a.client.from('player_saves').upsert({ user_id: a.id, data: { x: 1 }, save_version: 2 });
    await ok(a.client, 'delete_my_account');
    const { data } = await admin().auth.admin.getUserById(a.id);
    expect(data.user).toBeNull();
    const { data: prof } = await admin().from('profiles').select('id').eq('id', a.id);
    expect(prof).toHaveLength(0);
    const { data: saves } = await admin().from('player_saves').select('user_id').eq('user_id', a.id);
    expect(saves).toHaveLength(0);
  });
});
