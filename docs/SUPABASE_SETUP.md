# FitTown – Supabase einrichten

FitTown funktioniert ohne Backend vollständig offline (Gastmodus). Für Accounts, Cloud-Speicherstände, Multiplayer,
Ranglisten, Saisons, Events und Clubs wird ein Supabase-Projekt benötigt.

## A. Lokal entwickeln (Docker)

Voraussetzungen: Docker, Node 20+.

```bash
npx supabase start
```

```bash
npx supabase status -o env
```

Für den Vite-Dev-Server eine `.env.local` anlegen (wird nicht committet):

```bash
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY aus "supabase status">
```

* Migrationen neu einspielen: `npx supabase db reset`
* Spieldaten nach Änderungen in `src/data/*` neu erzeugen: `npm run db:gen`
* Backend-Tests: `npm run test:db`
* E-Mails (Bestätigung, Passwort-Reset) landen in Mailpit: http://127.0.0.1:54324

`supabase/config.jsonc` ist für lokale Entwicklung vorkonfiguriert (E-Mail-Bestätigung an, Passwort ≥ 8 Zeichen,
Redirect-URLs für `localhost:5173/4173` und die Netlify-Domain).

## B. Produktion

### 1. Projekt anlegen

1. https://supabase.com/dashboard → **New project** (Region nahe den Spielern, z. B. Frankfurt `eu-central-1`).
2. Ein starkes Datenbank-Passwort vergeben und sicher aufbewahren.

### 2. Datenbank-Migrationen einspielen

Variante CLI (empfohlen):

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <PROJECT_REF>
```

```bash
npx supabase db push
```

Variante Dashboard: **SQL Editor** → alle Dateien aus `supabase/migrations/` **in Dateinamen-Reihenfolge** ausführen
(`…_grants.sql` zuletzt).

### 3. Authentifizierung

Dashboard → **Authentication**:

* **Sign In / Providers → Email:** aktiviert, „Confirm email“ **an**, minimale Passwortlänge **8**.
* **URL Configuration:**
  * Site URL: `https://fittown.netlify.app`
  * Redirect URLs: `https://fittown.netlify.app/**`, `https://*--fittown.netlify.app/**` (Deploy-Previews),
    `http://localhost:5173/**`, `http://localhost:4173/**`
* **SMTP:** eigenen SMTP-Server eintragen. Der integrierte Versand schickt nur an Mitglieder des Supabase-Teams
  (2 Mails/Stunde). Beispiel Resend (Domain bei Resend bestätigt, DNS-Einträge beim Domain-Anbieter gesetzt):
  Host `smtp.resend.com`, Port `465`, Benutzer `resend`, Passwort = Resend-API-Key mit „Sending access“,
  Absender z. B. `noreply@<bestätigte-domain>`, Name `FitTown`. Danach unter **Rate Limits** das Mail-Limit anheben.
* **E-Mail-Templates:** deutsche Vorlagen liegen in `supabase/templates/` (Betreff in `supabase/config.jsonc`) und
  werden für den lokalen Stack automatisch genutzt. Für ein gehostetes Projekt (erst **nach** dem SMTP-Schritt
  möglich): `SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=… node scripts/apply-auth-templates.mjs`.
* Optional: Leaked Password Protection, Captcha (Turnstile/hCaptcha) gegen Bot-Registrierungen.

### 4. Realtime

Dashboard → **Realtime → Settings**:

* **„Allow public access“ deaktivieren** – FitTown nutzt ausschliesslich private Kanäle: `room:<id>` und
  `room:<id>:<map>` (nur Mitglieder des Raums, RLS auf `realtime.messages`) sowie `notifications:<user_id>`
  (nur der eigene Kanal, nur lesen; Migration `20261127101000_notifications_channel`).
* Die Tabelle `public.notifications` ist bereits per Migration in der Publication `supabase_realtime`.

### 5. API-Schlüssel ins Frontend (Netlify)

Dashboard → **Project Settings → API Keys**: den **Publishable key** (`sb_publishable_…`) kopieren
(alternativ den Legacy-„anon“-Key). **Niemals** den Secret-/Service-Role-Key verwenden.

Netlify → Site configuration → **Environment variables** (Scope „Builds“):

| Variable | Wert |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` |

Danach neu deployen (Vite liest die Variablen beim Build).

### 6. Admins (Moderation)

Im SQL Editor die eigene Benutzer-ID (Authentication → Users) eintragen:

```sql
insert into public.app_admins (user_id) values ('<USER_UUID>');
```

Admins können über `admin_list_reports` / `admin_resolve_report` Meldungen bearbeiten (verwarnen, sperren).

### 7. Optional: Aufräum-Jobs mit pg_cron

Saisons und Event-Instanzen werden **lazy** erzeugt – ein Scheduler ist nicht nötig. Für Speicherhygiene können
optional (Database → Extensions → `pg_cron` aktivieren) Jobs angelegt werden:

```sql
select cron.schedule('fittown-cleanup', '17 3 * * *', $$
  delete from public.game_sessions where started_at < now() - interval '60 days';
  delete from public.player_daily where day_key < to_char(now() - interval '14 days', 'YYYY-MM-DD');
  delete from public.notifications where created_at < now() - interval '90 days';
  update public.invitations set status = 'expired' where status = 'pending' and expires_at < now();
  delete from public.room_members where last_seen < now() - interval '1 hour';
$$);
```

### 8. Kontrolle

* Dashboard → **Advisors → Security**: keine Warnungen zu RLS/Exposed Functions.
* Mit zwei Testkonten registrieren, E-Mail bestätigen, Benutzernamen wählen, sich gegenseitig als Freunde
  hinzufügen und in derselben Welt sehen.

## Konfigurationswerte (`public.game_config`)

| Schlüssel | Standard | Bedeutung |
| --- | --- | --- |
| `room_capacity` | 20 | Spieler pro Stadtinstanz |
| `season_length_days` | 30 | Saisonlänge |
| `season_epoch` | `2026-01-05T00:00:00Z` | Start von Saison 1 |
| `min_lap_seconds` | 12 | Schnellste plausible Runde |
| `session_ttl_minutes` | 20 | Ablauf offener Sessions |
| `activity_max_participants` | 6 | Teilnehmer pro gemeinsamer Aktivität |
| `club_max_members` | 30 | Clubgrösse |

Änderung per SQL, z. B. `update public.game_config set value = '30' where key = 'room_capacity';`

## Fehlerbehebung

| Symptom | Ursache / Lösung |
| --- | --- |
| „Online-Funktionen sind nicht konfiguriert“ | `VITE_SUPABASE_URL`/`…_PUBLISHABLE_KEY` beim Build nicht gesetzt |
| Bestätigungslink führt auf falsche Seite | Site URL/Redirect URLs prüfen |
| Realtime-Kanal `CHANNEL_ERROR` | Spieler ist nicht (mehr) Mitglied des Raums → `join_world` erneut aufrufen; `realtime.setAuth()` vor dem Abonnieren |
| `permission denied for function …` | Neue Funktion ohne `grant execute … to authenticated` (Default-Rechte sind entzogen) |
| `rate_limited` | Gewollte Drosselung; kurz warten |
