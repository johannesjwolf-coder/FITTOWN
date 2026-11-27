import { describe, expect, it } from 'vitest';
import { createUser, fail, makeFriends, ok } from './helpers';

describe('Freunde, Blockieren, Einladungen, Benachrichtigungen', () => {
  it('Freundschaftsanfrage: senden, Duplikat verhindern, annehmen, Benachrichtigung', async () => {
    const a = await createUser('fa');
    const b = await createUser('fb');
    const r = await ok(a.client, 'send_friend_request', { p_to: b.id });
    expect(r.friendship).toBe(false);
    expect(await fail(a.client, 'send_friend_request', { p_to: b.id })).toContain('request_exists');
    expect(await fail(a.client, 'send_friend_request', { p_to: a.id })).toContain('self_action');
    const notes = await ok(b.client, 'get_notifications', { p_limit: 10 });
    expect(notes.some((n: any) => n.kind === 'friend_request' && n.payload.request_id === r.request_id)).toBe(true);
    const social = await ok(b.client, 'get_social');
    expect(social.incoming).toHaveLength(1);
    expect(social.incoming[0].from.id).toBe(a.id);
    expect(social.incoming[0].from.relation).toBe('request_received');
    const outgoing = await ok(a.client, 'get_social');
    expect(outgoing.outgoing[0].to.relation).toBe('request_sent');
    // Fremde können die Anfrage nicht beantworten
    const c = await createUser('fc');
    expect(await fail(c.client, 'respond_friend_request', { p_request: r.request_id, p_accept: true })).toContain('not_found');
    await ok(b.client, 'respond_friend_request', { p_request: r.request_id, p_accept: true });
    const after = await ok(a.client, 'get_social');
    expect(after.friends.map((f: any) => f.id)).toContain(b.id);
    expect(after.friends[0].relation).toBe('friend');
    expect(await fail(a.client, 'send_friend_request', { p_to: b.id })).toContain('already_friends');
    const na = await ok(a.client, 'get_notifications', {});
    expect(na.some((n: any) => n.kind === 'friend_accepted')).toBe(true);
    await ok(a.client, 'mark_notifications_read', { p_ids: null });
    const acc = await ok(a.client, 'get_my_account');
    expect(acc.unread_notifications).toBe(0);
    await ok(a.client, 'remove_friend', { p_user: b.id });
    expect((await ok(a.client, 'get_social')).friends).toHaveLength(0);
  });

  it('Gegenseitige Anfrage wird automatisch angenommen; Zurückziehen funktioniert', async () => {
    const a = await createUser('ma');
    const b = await createUser('mb');
    await ok(a.client, 'send_friend_request', { p_to: b.id });
    const r = await ok(b.client, 'send_friend_request', { p_to: a.id });
    expect(r.friendship).toBe(true);
    expect((await ok(a.client, 'get_social')).friends).toHaveLength(1);
    const c = await createUser('mc');
    const req = await ok(a.client, 'send_friend_request', { p_to: c.id });
    await ok(a.client, 'cancel_friend_request', { p_request: req.request_id });
    expect((await ok(c.client, 'get_social')).incoming).toHaveLength(0);
  });

  it('Blockieren verhindert Anfragen und Einladungen und versteckt in der Suche', async () => {
    const a = await createUser('ba');
    const b = await createUser('bb');
    await makeFriends(a, b);
    const found = await ok(a.client, 'search_players', { p_query: b.username, p_limit: 10 });
    expect(found.map((p: any) => p.id)).toContain(b.id);
    await ok(b.client, 'block_player', { p_user: a.id });
    expect((await ok(a.client, 'get_social')).friends).toHaveLength(0);
    expect(await fail(a.client, 'send_friend_request', { p_to: b.id })).toContain('blocked');
    expect(await fail(a.client, 'send_invitation', { p_to: b.id, p_kind: 'join_world', p_payload: {} })).toContain('blocked');
    const hidden = await ok(a.client, 'search_players', { p_query: b.username, p_limit: 10 });
    expect(hidden.map((p: any) => p.id)).not.toContain(b.id);
    expect(await fail(a.client, 'get_public_profile', { p_user_id: b.id })).toContain('not_found');
    const blockedList = (await ok(b.client, 'get_social')).blocked;
    expect(blockedList[0].id).toBe(a.id);
    expect(blockedList[0].relation).toBe('blocked');
    await ok(b.client, 'unblock_player', { p_user: a.id });
    const r = await ok(a.client, 'send_friend_request', { p_to: b.id });
    expect(r.request_id).toBeTruthy();
  });

  it('Privatsphäre: Freundschaftsanfragen und Einladungen nur wie erlaubt, Online-Status gefiltert', async () => {
    const a = await createUser('pa');
    const b = await createUser('pb');
    await ok(b.client, 'update_profile', { p_privacy: { friend_requests: 'nobody' } });
    expect(await fail(a.client, 'send_friend_request', { p_to: b.id })).toContain('not_allowed');
    // Einladung in die Welt: Standard invites = friends
    await ok(a.client, 'join_world', {});
    expect(await fail(a.client, 'send_invitation', { p_to: b.id, p_kind: 'join_world', p_payload: {} })).toContain('not_allowed');
    await ok(b.client, 'update_profile', { p_privacy: { invites: 'everyone' } });
    const inv = await ok(a.client, 'send_invitation', { p_to: b.id, p_kind: 'join_world', p_payload: { room_id: 'ignored' } });
    expect(await fail(a.client, 'send_invitation', { p_to: b.id, p_kind: 'join_world', p_payload: {} })).toContain('request_exists');
    const notes = await ok(b.client, 'get_notifications', {});
    const n = notes.find((x: any) => x.payload.invitation_id === inv.invitation_id);
    expect(n.kind).toBe('invitation');
    expect(n.payload.room_id).toBeTruthy();
    const res = await ok(b.client, 'respond_invitation', { p_invitation: inv.invitation_id, p_accept: true });
    expect(res.kind).toBe('join_world');
    expect(res.payload.room_id).toBe(n.payload.room_id);
    expect(await fail(b.client, 'respond_invitation', { p_invitation: inv.invitation_id, p_accept: true })).toContain('not_found');
    // Online-Status: Standard "friends" → Fremde sehen keine Presence
    const pub = await ok(b.client, 'get_public_profile', { p_user_id: a.id });
    expect(pub.presence).toBeNull();
    expect(pub.stats).not.toBeNull();
    await ok(a.client, 'update_profile', { p_privacy: { online_status: 'everyone', profile_public: false } });
    const pub2 = await ok(b.client, 'get_public_profile', { p_user_id: a.id });
    expect(pub2.presence.online).toBe(true);
    expect(pub2.stats).toBeNull();
  });

  it('Melden erzeugt eine Meldung, Admins können sie bearbeiten (Sperre)', async () => {
    const a = await createUser('ra');
    const b = await createUser('rb');
    const mod = await createUser('mod');
    const r = await ok(a.client, 'report_player', { p_user: b.id, p_reason: 'spam', p_details: 'nervt', p_context: { where: 'town' } });
    expect(r.report_id).toBeTruthy();
    expect(await fail(mod.client, 'admin_list_reports', { p_status: 'open', p_limit: 10 })).toContain('not_allowed');
    const { admin } = await import('./helpers');
    await admin().from('app_admins').insert({ user_id: mod.id });
    const list = await ok(mod.client, 'admin_list_reports', { p_status: 'open', p_limit: 200 });
    expect(list.some((x: any) => x.id === r.report_id)).toBe(true);
    await ok(mod.client, 'admin_resolve_report', { p_report: r.report_id, p_action: 'ban' });
    expect(await fail(b.client, 'get_social')).toContain('banned');
    expect(await fail(a.client, 'send_friend_request', { p_to: b.id })).toContain('not_found');
  });
});

describe('Live-Benachrichtigungen', () => {
  it('neue Benachrichtigungen kommen per Realtime (postgres_changes, nur eigene)', async () => {
    const a = await createUser('na');
    const b = await createUser('nb');
    const c = await createUser('nc');
    await b.client.realtime.setAuth();
    await c.client.realtime.setAuth();
    const got: any[] = [];
    const leaked: any[] = [];
    // Wartet auf die Systemmeldung "Subscribed to PostgreSQL" (postgres_changes ist dann bereit).
    // Wie im Client: privater Kanal `notifications:<eigene id>` (Projekt erlaubt nur private Kanäle).
    const subscribe = (u: typeof b, sink: any[], filter?: string) =>
      new Promise<void>((resolve) => {
        u.client
          .channel('notifications:' + u.id, { config: { private: true } })
          .on('system', {}, (m: any) => m?.extension === 'postgres_changes' && m?.status === 'ok' && resolve())
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', ...(filter ? { filter } : {}) }, (p) => sink.push(p.new))
          .subscribe();
      });
    await subscribe(b, got, `user_id=eq.${b.id}`);
    // c lauscht ohne Filter – darf trotzdem nur eigene Zeilen sehen (RLS)
    await subscribe(c, leaked);
    await ok(a.client, 'send_friend_request', { p_to: b.id });
    for (let i = 0; i < 40 && got.length === 0; i++) await new Promise((r) => setTimeout(r, 200));
    expect(got).toHaveLength(1);
    expect(got[0].kind).toBe('friend_request');
    expect(leaked).toHaveLength(0);
    // Fremden Benachrichtigungskanal darf c nicht abonnieren
    const foreign = await new Promise<string>((resolve) => {
      c.client.channel('notifications:' + b.id, { config: { private: true } }).subscribe((status) => {
        if (status !== 'SUBSCRIBED' && status !== 'CHANNEL_ERROR' && status !== 'TIMED_OUT') return;
        resolve(status);
      });
    });
    expect(foreign).not.toBe('SUBSCRIBED');
    await b.client.removeAllChannels();
    await c.client.removeAllChannels();
  });
});
