# FitTown Backend-Vertrag (Supabase)

Verbindliche Spezifikation für `supabase/migrations/*.sql`. Die Client-Typen in `src/online/types.ts` und die
Aufrufe in `src/online/api.ts` sind die Quelle der Wahrheit für Funktionsnamen, Parameter (`p_*`) und JSON-Formen.

## Grundsätze

* **Alle Tabellen mit RLS.** Clients schreiben nur `player_saves` (eigene Zeile) direkt. Alles andere über
  `SECURITY DEFINER`-Funktionen mit `set search_path = public` (bzw. `''` + voll qualifizierte Namen), die
  `auth.uid()` prüfen (`not_authenticated`) und gebannte Spieler ablehnen (`banned`).
* API-Funktionen: `grant execute … to authenticated`, `revoke … from public, anon`. Interne Hilfsfunktionen beginnen
  mit `_` und sind für `anon`/`authenticated` **nicht** ausführbar.
* Fehler: `raise exception '<code>'` mit den Codes aus `src/online/errors.ts` (z. B. `username_taken`, `rate_limited`).
* Serverzeit (`now()`) für alle Zeitstempel, Tages-/Wochenschlüssel in UTC: Tag `YYYY-MM-DD`, Woche `IYYY-"W"IW`.
* **Idempotenz:** jede Belohnung erzeugt eine Zeile in `reward_transactions (user_id, source, source_key)` mit
  UNIQUE-Constraint. Doppelte Claims → `already_claimed`.
* **Rate Limits:** `_rate_limit(action, max, window)` (Tabelle `rate_limits`) für Anfragen, Einladungen, Suche,
  Reports, Session-Starts usw.
* Keine Service-Role-Keys im Frontend. Kein öffentlicher Zugriff auf private Spielstände.

## Spielkonstanten (müssen dem Client entsprechen)

* Charakterlevel: `xpToNext(L) = round(100 + 40 * (L-1)^1.2)`, Maximallevel 150 (siehe `src/config/balancing.ts`).
* Skilllevel: `xpToNext(L) = round(60 * L^1.35)`, Maximum 20.
* Übungen: Tabelle `game_exercises` wird aus `src/data/exercises.ts` generiert (`npm run db:gen` →
  `supabase/migrations/*_game_data.sql`): id, skill, reps_per_set, loads (jsonb `[{value, requiredLevel}]`),
  xp_per_rep, skill_xp_per_rep, minigame.
* Satz-XP: `round((reps + 0.5*perfect) * xp_per_rep * (1 + 0.15*load_index) * dim(n))`, `n` = Sätze dieser Übung am
  UTC-Tag inkl. diesem; `dim`: n≤4 → 1, 5–8 → 0.5, ≥9 → 0.1. Skill-XP analog mit `skill_xp_per_rep`.
* Erfolgreicher Satz: `reps >= ceil(reps_per_set * 0.6)`.
* Verifizierbare Last: `load_index` nur, wenn das **verifizierte** Skill-Level (`player_stats`) `requiredLevel`
  erreicht – sonst `verifiable=false` (Ergebnis wird protokolliert, zählt nicht für Ranglisten/Rekorde).

## Plausibilitätsprüfung (`submit_session`)

| kind | Prüfungen |
| --- | --- |
| training_set (timing/rhythm) | reps ≤ reps_per_set, perfect ≤ reps, misses ≥ 0, vergangene Serverzeit ≥ 4 s + reps·0.4 s |
| training_set (endurance) | reps ≤ reps_per_set, distance ≤ 4200 m, zone_ratio ∈ [0,1], Serverzeit ≥ 28 s |
| jog_lap | seconds ≥ `min_lap_seconds` (12), Serverzeit seit Start ≥ seconds − 2, seconds ≤ 600 |
| shift | correct ≤ total ≤ 30, Serverzeit ≥ total·0.9 s, max 4 gewertete Schichten/UTC-Tag |
| cook | recipe existiert, max 10 gewertete pro UTC-Tag |

Sessions laufen nach 20 Minuten ab, sind genau einmal einreichbar (Status `open → completed|rejected`).
Abgelehnte Ergebnisse: `accepted=false, reason='too_fast'|'implausible'|…` (keine Exception, damit der Client
lokal weiterspielen kann).

## Wirkungen eines akzeptierten Ergebnisses

1. `player_stats` (verifizierte XP/Level/Zähler/Bestwerte) – nur bei `verified=true` für Bestwerte.
2. `leaderboard_entries (board, period_key, user_id, value, detail, updated_at)` für `alltime`, aktuelle Saison
   (`season:<id>`) und Woche (`week:<key>`). Boards:
   * `level` = verified_xp (detail: level) · `strength` = geschätztes 1RM Bankdrücken `load*(1+reps/30)` (detail: load,reps)
   * `endurance` = bester Laufband-Satz in m · `fastest_lap` = schnellste Runde (aufsteigend sortiert)
   * `minigame` = beste Satzwertung `reps*100 + perfect*50 + load_index*40`
   * `challenges` = abgeschlossene Online-Challenges + gewonnene Freundschafts-Challenges · `achievements` = verifizierte Achievements
   * `season` = Saisonpunkte
3. **Saisonpunkte** (`season_scores`): erfolgreicher Satz 10 (+5 für die erste Übung eines Typs pro UTC-Tag), nach 12
   Sätzen/Tag nur 3; fehlgeschlagener Satz 2; Runde 6 (erste 10/Tag), danach 1; Schicht 5 (max 2/Tag); Kochen 3
   (max 5/Tag). Abwechslung wird belohnt, Grind gedeckelt.
4. Online-Challenges (`challenge_progress`), Event-Teilnahme (`event_participants.best_score`), gemeinsame Aktivität
   (`activity_participants.progress`), Freundschafts-Challenges (Score im Zeitfenster), Community-Ziele
   (`community_goals.progress` + `community_contributions`), Club-Wochenpunkte (`club_weekly`).

## Ligen & Saisons

* Saisonlänge `game_config.season_length_days` (30), Startpunkt `game_config.season_epoch` (2026-01-05T00:00Z).
  `_ensure_season()` legt fehlende Saisons lazy an.
* Ligen nach Punkten: bronze 0 · silver 300 · gold 800 · platinum 1600 · diamond 2800 · master 4500 ·
  champion = master **und** Saisonrang ≤ 10.
* `claim_season_rewards()` vergibt für **beendete** Saisons genau einmal (reward_transactions `season:<id>`):
  bronze 50 Coins · silver 100 + `frame:season_silver` · gold 200 + `frame:season_gold` · platinum 300 + `frame:season_platinum` ·
  diamond 400 + `frame:season_diamond` · master 600 + `title:season_champion` + `trophy:season` · champion 1000 + dasselbe +
  `frame:season_champion`. Rückgabe = lokale Belohnung (Coins im Einzelspieler-Stand, kosmetische Unlocks).

## Online-Challenges

`challenge_templates` (seed): täglich `d_sets` (6 erfolgreiche Sätze), `d_laps` (3 Runden), `d_variety` (2 verschiedene
Übungen), `d_cook` (1× kochen), `d_shift` (1 Schicht), `d_perfect` (15 perfekte Wdh.); wöchentlich `w_variety`
(4 verschiedene Aktivitätsarten), `w_sets` (40 Sätze), `w_distance` (5000 m Laufen), `w_event` (1 Event-Teilnahme),
`w_shared` (1 gemeinsame Aktivität), `w_points` (300 Saisonpunkte). Pro Periode werden deterministisch (Hash des
Periodenschlüssels) 3 tägliche und 3 wöchentliche ausgewählt. Kein Streak, keine Strafe bei Pausen.

## Events (datengetrieben)

`event_definitions` (seed): `fittown_marathon` (race, metric `distance`, Ort Park-Laufbahn, wöchentlich Fr 12:00 –
So 22:00 UTC), `bench_championship` (strength, metric `strength_score`, Ort Studio-Bank, wöchentlich Di 12:00 – Do
22:00 UTC). `_ensure_event_instances(days)` erzeugt Instanzen. Teilnahme per `join_event`; Ergebnisse aus
Sessions mit `event_instance_id` während der Laufzeit. Belohnung nach Ende (`claim_event_reward`): Rang 1 → 300 Coins +
`title:champion` + `trophy:event`; 2–3 → 150 + `trophy:event`; 4–10 → 75; sonst 25 (mind. 1 gültiger Eintrag).

## Gemeinsame Aktivitäten

`create_activity(kind, params)` (Host muss in einem Raum sein), `join_activity` (max 6), `start_activity` (Host),
Fortschritt nur über `submit_session` mit `activity_id`. `training`: Gruppenziel = `target_sets` (Standard 4) × Teilnehmer;
`jogging`: `target_laps` (Standard 3) × Teilnehmer; `race`: jede Person 1 Runde, Rang nach Zeit. Belohnung
(`claim_activity_reward`) nur für Teilnehmende mit mind. 2 eigenen gültigen Ergebnissen (Anti-Idle) und erreichtem
Gruppenziel bzw. beendetem Rennen: 60 Coins + 25 Saisonpunkte (einmalig).

## Clubs

Name 3–24 Zeichen (eindeutig, case-insensitive), Tag 2–5 [A-Z0-9] (eindeutig), max 30 Mitglieder, eine Mitgliedschaft
pro Spieler. Rollen owner/admin/member. Club-XP = Saisonpunkte der Mitglieder; Level = floor(xp/1000)+1 (max 50).
Wochenziel = 200 × min(Mitglieder, 10) Punkte. Club-Rangliste = Durchschnitt der besten 10 Mitglieder (fair für kleine
Clubs).

## Realtime

* Private Kanäle mit RLS auf `realtime.messages`: Topic `room:<room_id>` (Presence + Broadcast `emote`, `activity`)
  und `room:<room_id>:<map>` (Broadcast `pos`). Zugriff nur, wenn `room_members.user_id = auth.uid()` für diesen Raum.
* `notifications` ist in der Publication `supabase_realtime` (postgres_changes, RLS: nur eigene).
* Raumkapazität `game_config.room_capacity` (20); `join_world` zählt Mitglieder mit `last_seen > now() - 45 s`.

## Funktionsliste

Siehe `src/online/api.ts`. Rückgabeformen exakt wie in `src/online/types.ts` (jsonb).
