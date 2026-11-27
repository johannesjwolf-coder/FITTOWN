# FitTown – Datenbank (Supabase / PostgreSQL)

Das Backend besteht ausschliesslich aus SQL-Migrationen in `supabase/migrations/` (Tabellen, RLS, Funktionen,
Realtime-Autorisierung). Es gibt **keine Edge Functions** – alle vertrauenswürdigen Aktionen laufen als
`SECURITY DEFINER`-Postgres-Funktionen (RPC). Verbindlicher Vertrag: `supabase/CONTRACT.md`,
`src/online/types.ts` (JSON-Formen) und `src/online/api.ts` (Funktionsnamen/Parameter).

## Migrationen

| Datei | Inhalt |
| --- | --- |
| `20261127100000_core.sql` | `game_config`, Zeit-/Level-Hilfen, `profiles`, `player_stats`, `player_records`, `player_daily`, `player_saves`, `reward_transactions`, `rate_limits`, `app_admins`, Identitäts-Hilfen (`_uid`, `_me`) |
| `20261127100100_social.sql` | `friend_requests`, `friendships`, `player_blocks`, `player_reports`, `invitations`, `notifications`, Club-Tabellen, `game_rooms`, `room_members`, JSON-Bausteine, Account- und Social-API |
| `20261127100200_world_realtime.sql` | `join_world`, `world_heartbeat`, `leave_world`, RLS-Policies auf `realtime.messages` |
| `20261127100300_sessions_leaderboards_seasons.sql` | `game_exercises`, `game_recipes`, `game_titles`/`player_titles`, `achievements_server`/`player_achievements`, `game_sessions`, `leaderboard_entries`, `seasons`, `season_scores`, `challenge_templates`/`challenge_progress`, Session-/Ranglisten-/Saison-/Challenge-API |
| `20261127100400_events_activities_community.sql` | Events, gemeinsame Aktivitäten, Freundschafts-Challenges, Community-Ziele |
| `20261127100500_clubs.sql` | Club-API, faire Club-Rangliste |
| `20261127100600_moderation.sql` | `admin_list_reports`, `admin_resolve_report` |
| `20261127100900_game_data.sql` | **generiert** (`npm run db:gen`): Übungen, Rezepte, Titel, Achievements, Challenge-Vorlagen, Event-Definitionen, Community-Ziele |
| `20261127109000_grants.sql` | Entzieht Supabase-Standardrechte, erlaubt gezielt (muss immer zuletzt laufen) |

**Spieldaten ändern:** `src/data/*` anpassen → `npm run db:gen` (lokal; überschreibt `…_game_data.sql`) →
`npx supabase db reset`. Für ein bereits produktives Projekt eine **neue** Migration erzeugen, damit sie angewendet
wird: `npm run db:gen -- supabase/migrations/$(date -u +%Y%m%d%H%M%S)_game_data_update.sql`.
Neue Migrationen nach `…_grants.sql` müssen ihre Rechte selbst setzen (Default-Privilegien sind entzogen).

## Tabellen (Überblick)

| Bereich | Tabellen | Schreibzugriff |
| --- | --- | --- |
| Konfiguration | `game_config`, `game_exercises`, `game_recipes`, `game_titles`, `achievements_server`, `challenge_templates`, `event_definitions` | nur Migrationen/Service-Role |
| Profil | `profiles` (öffentliche Daten, eindeutiger Benutzername via `lower(username)`), `player_stats` (verifiziert), `player_records`, `player_daily`, `player_titles`, `player_achievements` | nur RPC |
| Speicherstand | `player_saves` (eine Zeile pro Spieler, ≤ 600 kB) | Client direkt, RLS: nur eigene Zeile |
| Social | `friend_requests` (partieller Unique-Index für offene Paare), `friendships` (`user_a < user_b`), `player_blocks`, `player_reports`, `invitations`, `notifications` | nur RPC |
| Welt | `game_rooms`, `room_members` (eine Zeile pro Spieler) | nur RPC |
| Wettbewerb | `game_sessions`, `leaderboard_entries (board, period_key, user_id)`, `seasons`, `season_scores`, `challenge_progress`, `reward_transactions (user_id, source, source_key)` UNIQUE | nur RPC |
| Events & Co. | `event_instances`, `event_participants`, `shared_activities`, `activity_participants`, `friend_challenges`, `community_goals`, `community_contributions` | nur RPC |
| Clubs | `clubs` (eindeutiger Name case-insensitiv, eindeutiger Tag), `club_members` (PK `user_id` → max. ein Club), `club_join_requests`, `club_member_weekly`, `club_weekly` | nur RPC |
| Moderation | `app_admins` | nur Service-Role/SQL |

Alle Fremdschlüssel auf `auth.users` sind `ON DELETE CASCADE` (Account-Löschung entfernt alle Daten;
Clubs werden vorher übergeben oder aufgelöst).

## Wichtige Konzepte

* **Lokaler vs. verifizierter Fortschritt.** Der Einzelspieler-Spielstand (Coins, Inventar, lokales Level) liegt im
  Client und optional als Cloud-Kopie in `player_saves`. Kompetitive Werte (`player_stats`, Ranglisten, Saisonpunkte)
  entstehen **nur** aus `submit_session` (servervalidiert) und werden serverseitig berechnet. Importierte alte
  Spielstände erzeugen daher keine Ranglisteneinträge.
* **Perioden-Schlüssel** in `leaderboard_entries`: `alltime`, `season:<id>`, `week:<IYYY-WIW>`. Board `level` speichert
  alltime die Gesamt-XP und pro Saison/Woche die gewonnenen XP; `fastest_lap` ist aufsteigend sortiert.
* **Saisons** entstehen lazy (`_ensure_season`) aus `game_config.season_epoch` + `season_length_days`. Belohnungen
  werden per `claim_season_rewards()` für beendete Saisons genau einmal vergeben (`reward_transactions`).
* **Online-Challenges:** Fortschritt für alle Vorlagen pro UTC-Tag/ISO-Woche; angezeigt/abholbar sind die 3
  deterministisch (`md5(period_key || id)`) ausgewählten. Kein Streak, keine Strafen.
* **Events:** `event_definitions.schedule` (`weekday` 0 = Sonntag, `start_hour`, `duration_hours`, UTC) →
  `_ensure_event_instances(days)` erzeugt Instanzen beim Abruf.
* **Rate Limits:** `_rate_limit(action, max, window)` mit festen Fenstern pro Spieler und Aktion.

## Realtime

| Kanal | Zweck | Autorisierung |
| --- | --- | --- |
| `room:<room_id>` (privat) | Presence, Emotes, Aktivitäts-Events | RLS auf `realtime.messages`: nur Mitglieder (`room_members`) |
| `room:<room_id>:<map>` (privat) | Positions-Broadcasts (`pos`) | dito |
| `postgres_changes` auf `public.notifications` | Live-Benachrichtigungen | Publication `supabase_realtime` + RLS (nur eigene Zeilen) |

Clients müssen private Kanäle mit `{ config: { private: true } }` öffnen und vorher
`supabase.realtime.setAuth()` aufrufen. Für `postgres_changes` ist der Listener erst nach der Systemmeldung
„Subscribed to PostgreSQL“ aktiv.

## API-Funktionen

Account/Profil: `get_my_account`, `claim_username`, `update_profile`, `delete_my_account`, `get_public_profile`,
`search_players`, `sync_achievements`, `sync_titles`, `get_online_counters` ·
Social: `get_social`, `send_friend_request`, `respond_friend_request`, `cancel_friend_request`, `remove_friend`,
`block_player`, `unblock_player`, `report_player`, `send_invitation`, `respond_invitation`, `get_notifications`,
`mark_notifications_read` · Welt: `join_world`, `world_heartbeat`, `leave_world` ·
Ergebnisse: `start_session`, `submit_session` · Ranglisten: `get_leaderboard`, `get_club_leaderboard` ·
Saison/Challenges: `get_season`, `claim_season_rewards`, `get_online_challenges`, `claim_online_challenge` ·
Events: `get_events`, `join_event`, `get_event_results`, `claim_event_reward` · Aktivitäten: `create_activity`,
`join_activity`, `leave_activity`, `start_activity`, `get_activity`, `claim_activity_reward` ·
Freundschafts-Challenges: `create_friend_challenge`, `respond_friend_challenge`, `get_friend_challenges`,
`claim_friend_challenge_reward` · Community: `get_community_goals`, `claim_community_reward` ·
Clubs: `create_club`, `search_clubs`, `get_club`, `join_club`, `respond_club_request`, `invite_to_club`,
`leave_club`, `kick_club_member`, `set_club_role`, `transfer_club_ownership`, `disband_club`, `update_club` ·
Moderation: `admin_list_reports`, `admin_resolve_report`.

## Tests

`npm run test:db` (Vitest, `tests/db/`) läuft gegen den **lokalen** Stack (`npx supabase start`) und prüft u. a.
RLS-Isolation, Schreibschutz, Eindeutigkeit, Freundes-/Blockier-/Einladungsflüsse, Rate Limits, Instanzen,
Realtime-Autorisierung, Plausibilitätsprüfungen, Ranglisten, Saisons, Challenges, Events, gemeinsame Aktivitäten,
Freundschafts-Challenges, Community-Ziele, Clubs, Moderation und Account-Löschung.
