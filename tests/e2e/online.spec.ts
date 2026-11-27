/**
 * Echter Multiplayer-Test: zwei unabhängige Browser-Kontexte, zwei Accounts, lokaler Supabase-Stack.
 * Start: `npm run test:e2e:online` (setzt `npx supabase start` voraus).
 */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Standard: lokaler Stack (scripts/prepare-online-e2e.mjs). Für einen Smoke-Test gegen ein anderes Projekt kann
// FITTOWN_E2E_SUPABASE_JSON auf eine (nicht eingecheckte) Datei mit { url, secret } zeigen.
const configPath = process.env.FITTOWN_E2E_SUPABASE_JSON ?? new URL('./.supabase-local.json', import.meta.url);
const local = JSON.parse(readFileSync(configPath, 'utf-8')) as { url: string; secret: string };

async function createUser(email: string, password: string): Promise<string> {
  const res = await fetch(`${local.url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: local.secret, Authorization: `Bearer ${local.secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`createUser ${res.status} ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

const F = (page: Page) => page.evaluate(() => Boolean((window as any).__fittown?.auth));

async function startPlayer(browser: Browser, name: string, email: string, password: string) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?debug');
  await page.getByRole('button', { name: /Neues Spiel/ }).click();
  await page.getByPlaceholder('Alex').fill(name);
  await page.getByRole('button', { name: /Los geht/ }).click();
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__fittown?.bridge.getPosition())), { timeout: 20_000 }).toBe(true);
  const skip = page.getByRole('button', { name: 'Überspringen' });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect.poll(() => F(page)).toBe(true);
  const r = await page.evaluate(([e, p]) => (window as any).__fittown.auth.signIn(e, p), [email, password]);
  expect(r.ok, r.message).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__fittown.online.getState().status)).toBe('needs_username');
  const username = name.toLowerCase() + Math.floor(Math.random() * 1e6);
  const c = await page.evaluate(([u, d]) => (window as any).__fittown.auth.claimUsername(u, d), [username, name]);
  expect(c.ok, c.message).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__fittown.online.getState().status)).toBe('ready');
  const uid: string = await page.evaluate(() => (window as any).__fittown.online.getState().user.id);
  return { ctx, page, uid, username, errors };
}

const travel = async (page: Page, map: string, spawn: string) => {
  await page.evaluate(([m, s]) => (window as any).__fittown.bridge.requestTravel(m, s), [map, spawn]);
  await expect.poll(() => page.evaluate(() => (window as any).__fittown.bridge.getPosition()?.mapId), { timeout: 15_000 }).toBe(map);
};

test('Zwei Spieler sehen sich, bewegen sich, senden Emotes, werden Freunde, Ergebnisse werden servervalidiert', async ({ browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now();
  const pw = 'Test-Passwort-123';
  await createUser(`alice${stamp}@example.test`, pw);
  await createUser(`bob${stamp}@example.test`, pw);
  const A = await startPlayer(browser, 'Alice', `alice${stamp}@example.test`, pw);
  const B = await startPlayer(browser, 'Bob', `bob${stamp}@example.test`, pw);

  // Beide in die Stadt – gleiche Instanz (Bob folgt Alice als Freund später; zunächst normale Zuweisung)
  await travel(A.page, 'town', 'homeDoor');
  await travel(B.page, 'town', 'homeDoor');
  await expect.poll(() => A.page.evaluate(() => (window as any).__fittown.online.getState().connection), { timeout: 20_000 }).toBe('online');
  await expect.poll(() => B.page.evaluate(() => (window as any).__fittown.online.getState().connection), { timeout: 20_000 }).toBe('online');
  const roomA = await A.page.evaluate(() => (window as any).__fittown.online.getState().room.roomId);
  const roomB = await B.page.evaluate(() => (window as any).__fittown.online.getState().room.roomId);
  expect(roomB).toBe(roomA);

  // Presence: jeder sieht den anderen
  await expect.poll(() => A.page.evaluate((uid) => Boolean((window as any).__fittown.online.getState().players[uid]), B.uid), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => B.page.evaluate((uid) => Boolean((window as any).__fittown.online.getState().players[uid]), A.uid), { timeout: 20_000 }).toBe(true);

  // Bewegung von Alice kommt bei Bob an (Positions-Broadcast + Interpolationspuffer)
  const lastX = (page: Page, uid: string) =>
    page.evaluate((u) => {
      const e = (window as any).__fittown.remote.players.get(u);
      return e && e.snapshots.length ? e.snapshots[e.snapshots.length - 1].x : null;
    }, uid);
  await expect.poll(() => lastX(B.page, A.uid), { timeout: 15_000 }).not.toBeNull();
  const x0 = (await lastX(B.page, A.uid)) as number;
  await A.page.keyboard.down('KeyD');
  await A.page.waitForTimeout(900);
  await A.page.keyboard.up('KeyD');
  await expect.poll(async () => ((await lastX(B.page, A.uid)) as number) - x0, { timeout: 10_000 }).toBeGreaterThan(20);
  // Bob sieht Alice auch auf der Minimap
  await expect.poll(() => B.page.evaluate((uid) => (window as any).__fittown.radar.list('town').some((m: any) => m.id === `p_${uid}`), A.uid), { timeout: 10_000 }).toBe(true);
  await B.page.screenshot({ path: 'test-results/online-bob-sees-alice.png' });

  // Emote
  await A.page.evaluate(() => (window as any).__fittown.game.getState().useEmote('wave'));
  await expect.poll(() => B.page.evaluate((uid) => (window as any).__fittown.remote.emotes.some((e: any) => e.uid === uid && e.emote === 'wave'), A.uid), { timeout: 10_000 }).toBe(true);

  // Freundschaft: Suche → Anfrage → Annahme → beide Freunde
  const found = await A.page.evaluate((q) => (window as any).__fittown.api.searchPlayers(q), B.username);
  expect(found.some((p: any) => p.id === B.uid)).toBe(true);
  await A.page.evaluate((uid) => (window as any).__fittown.api.sendFriendRequest(uid), B.uid);
  const social = await B.page.evaluate(() => (window as any).__fittown.api.getSocial());
  const req = social.incoming.find((r: any) => r.from.id === A.uid);
  expect(req).toBeTruthy();
  await B.page.evaluate((id) => (window as any).__fittown.api.respondFriendRequest(id, true), req.id);
  const socialA = await A.page.evaluate(() => (window as any).__fittown.api.getSocial());
  expect(socialA.friends.some((f: any) => f.id === B.uid)).toBe(true);

  // Servervalidierter Trainingssatz (Mindestdauer eingehalten) wird verifiziert und erscheint in der Rangliste
  await travel(A.page, 'gym', 'door');
  await A.page.evaluate(() => {
    const s = (window as any).__fittown.game.getState();
    s.openTraining('bench_press');
    s.prepareSet();
  });
  await A.page.waitForTimeout(8500);
  await A.page.evaluate(() => (window as any).__fittown.game.getState().finishSet({ exerciseId: 'bench_press', loadIndex: 0, reps: 8, perfect: 3, misses: 0 }));
  await expect.poll(() => A.page.evaluate(() => (window as any).__fittown.online.getState().lastVerified?.verified ?? null), { timeout: 15_000 }).toBe(true);
  const board = await A.page.evaluate(() => (window as any).__fittown.api.getLeaderboard({ board: 'level', scope: 'friends' }));
  expect(board.entries.some((e: any) => e.player.id === A.uid && e.value > 0)).toBe(true);

  // Wiederverbindung nach Verbindungsabbruch: Bob offline → online, sieht Alice weiterhin (Alice ist im Studio)
  await B.ctx.setOffline(true);
  await B.page.waitForTimeout(3000);
  await B.ctx.setOffline(false);
  await expect.poll(() => B.page.evaluate(() => (window as any).__fittown.online.getState().connection), { timeout: 45_000 }).toBe('online');
  await expect.poll(() => B.page.evaluate((uid) => (window as any).__fittown.online.getState().players[uid]?.map ?? null, A.uid), { timeout: 45_000 }).toBe('gym');

  // Cloud-Speicherstand von Alice ist in der Datenbank
  await A.page.evaluate(() => (window as any).__fittown.game.getState().saveNow());
  await expect.poll(() => A.page.evaluate(async () => Boolean(await (window as any).__fittown.api.fetchCloudSave())), { timeout: 30_000 }).toBe(true);

  expect(A.errors).toEqual([]);
  expect(B.errors).toEqual([]);
  await A.ctx.close();
  await B.ctx.close();
});
