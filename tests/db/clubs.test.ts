import { describe, expect, it } from 'vitest';
import { benchSet, createUser, fail, ok, uniqueName } from './helpers';

const LOGO = { icon: 'club_dumbbell', color: '#D0573F' };

describe('Clubs', () => {
  it('Gründen, öffentlich beitreten, Rollen, Rechte, Übergabe, Auflösen', async () => {
    const owner = await createUser('co');
    const m1 = await createUser('cm');
    const m2 = await createUser('cn');
    const name = uniqueName('Iron');
    const tag = ('T' + Math.random().toString(36).slice(2, 5)).toUpperCase();
    const club = await ok(owner.client, 'create_club', { p_name: name, p_tag: tag.toLowerCase(), p_logo: LOGO, p_description: 'Wir heben!', p_visibility: 'public' });
    expect(club.club.tag).toBe(tag);
    expect(club.club.logo.color).toBe('#d0573f');
    expect(club.my_role).toBe('owner');
    expect(club.club.members).toBe(1);
    expect(await fail(m1.client, 'create_club', { p_name: name.toUpperCase(), p_tag: 'ZZ9', p_logo: LOGO, p_description: '', p_visibility: 'public' })).toContain('club_name_taken');
    expect(await fail(m1.client, 'create_club', { p_name: uniqueName('Other'), p_tag: tag, p_logo: LOGO, p_description: '', p_visibility: 'public' })).toContain('club_tag_taken');
    expect(await fail(m1.client, 'create_club', { p_name: 'ab', p_tag: 'X', p_logo: LOGO, p_description: '', p_visibility: 'public' })).toContain('invalid_club');
    expect(await fail(owner.client, 'create_club', { p_name: uniqueName('Second'), p_tag: 'QQ7', p_logo: LOGO, p_description: '', p_visibility: 'public' })).toContain('already_in_club');

    const found = await ok(m1.client, 'search_clubs', { p_query: name.slice(0, 6), p_limit: 10 });
    expect(found.map((c: any) => c.id)).toContain(club.club.id);
    expect((await ok(m1.client, 'join_club', { p_club: club.club.id })).status).toBe('joined');
    expect((await ok(m2.client, 'join_club', { p_club: club.club.id })).status).toBe('joined');
    expect(await fail(m1.client, 'join_club', { p_club: club.club.id })).toContain('already_in_club');

    // Mitglieder dürfen nicht verwalten
    expect(await fail(m1.client, 'kick_club_member', { p_user: m2.id })).toContain('not_club_admin');
    expect(await fail(m1.client, 'set_club_role', { p_user: m2.id, p_role: 'admin' })).toContain('not_club_admin');
    expect(await fail(m1.client, 'disband_club')).toContain('not_club_admin');
    expect(await fail(m1.client, 'update_club', { p_description: 'gehackt', p_logo: null, p_visibility: null })).toContain('not_club_admin');
    await ok(owner.client, 'set_club_role', { p_user: m1.id, p_role: 'admin' });
    const upd = await ok(m1.client, 'update_club', { p_description: 'Neu', p_logo: null, p_visibility: null });
    expect(upd.club.description).toBe('Neu');
    // Admin darf Mitglied entfernen, aber nicht den Owner
    expect(await fail(m1.client, 'kick_club_member', { p_user: owner.id })).toContain('not_club_admin');
    await ok(m1.client, 'kick_club_member', { p_user: m2.id });
    const after = await ok(owner.client, 'get_club', { p_club: club.club.id });
    expect(after.members.map((m: any) => m.player.id).sort()).toEqual([owner.id, m1.id].sort());
    expect(after.members[0].role).toBe('owner');
    expect(after.members[0].player.club_tag).toBe(tag);

    // Club-Punkte durch Training
    await benchSet(m1, 8);
    const withPts = await ok(owner.client, 'get_club', { p_club: club.club.id });
    expect(withPts.weekly.progress).toBe(15);
    expect(withPts.members.find((m: any) => m.player.id === m1.id).weekly_points).toBe(15);
    expect(withPts.club.xp).toBe(15);
    const lb = await ok(owner.client, 'get_club_leaderboard', { p_period: 'week', p_offset: 0, p_limit: 50 });
    expect(lb.me.club.id).toBe(club.club.id);
    expect(Number(lb.me.score)).toBe(7.5);

    // Owner kann nicht einfach gehen
    expect(await fail(owner.client, 'leave_club')).toContain('owner_must_transfer');
    await ok(owner.client, 'transfer_club_ownership', { p_user: m1.id });
    const t = await ok(m1.client, 'get_club', { p_club: club.club.id });
    expect(t.my_role).toBe('owner');
    expect(t.owner_id).toBe(m1.id);
    await ok(owner.client, 'leave_club');
    await ok(m1.client, 'disband_club');
    expect(await fail(m1.client, 'get_club', { p_club: club.club.id })).toContain('not_found');
    expect((await ok(m1.client, 'get_online_counters')).clubMember).toBe(0);
    expect((await ok(owner.client, 'get_online_counters')).clubFounded).toBe(1);
  });

  it('Private Clubs: Beitrittsanfrage, Annahme durch Admin, Einladung', async () => {
    const owner = await createUser('po');
    const req = await createUser('pr');
    const inv = await createUser('pi');
    const club = await ok(owner.client, 'create_club', {
      p_name: uniqueName('Priv'),
      p_tag: ('P' + Math.random().toString(36).slice(2, 5)).toUpperCase(),
      p_logo: { icon: 'club_leaf', color: '#3f7a52' },
      p_description: '',
      p_visibility: 'private',
    });
    expect((await ok(req.client, 'join_club', { p_club: club.club.id })).status).toBe('requested');
    expect(await fail(req.client, 'join_club', { p_club: club.club.id })).toContain('request_exists');
    const details = await ok(owner.client, 'get_club', { p_club: club.club.id });
    expect(details.pending_requests).toHaveLength(1);
    const asMember = await ok(req.client, 'get_club', { p_club: club.club.id });
    expect(asMember.pending_requests).toHaveLength(0);
    expect(await fail(req.client, 'respond_club_request', { p_request: details.pending_requests[0].id, p_accept: true })).toContain('not_club_admin');
    await ok(owner.client, 'respond_club_request', { p_request: details.pending_requests[0].id, p_accept: true });
    expect((await ok(owner.client, 'get_club', { p_club: club.club.id })).members).toHaveLength(2);
    // Einladung respektiert Privatsphäre (Standard: nur Freunde)
    expect(await fail(owner.client, 'invite_to_club', { p_user: inv.id })).toContain('not_allowed');
    await ok(inv.client, 'update_profile', { p_privacy: { invites: 'everyone' } });
    const invitation = await ok(owner.client, 'invite_to_club', { p_user: inv.id });
    const notes = await ok(inv.client, 'get_notifications', {});
    expect(notes.some((n: any) => n.kind === 'club_invitation' && n.payload.invitation_id === invitation.invitation_id)).toBe(true);
    const res = await ok(inv.client, 'respond_invitation', { p_invitation: invitation.invitation_id, p_accept: true });
    expect(res.kind).toBe('club');
    const acc = await ok(inv.client, 'get_my_account');
    expect(acc.club.id).toBe(club.club.id);
    expect(acc.profile.club_tag).toBe(club.club.tag);
  });
});
