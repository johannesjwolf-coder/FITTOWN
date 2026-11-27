# FitTown – Sicherheit

## Grundmodell

1. **Keine Geheimnisse im Frontend.** Der Client kennt nur `VITE_SUPABASE_URL` und den öffentlichen
   Publishable/Anon-Key. Service-Role/Secret-Keys werden nirgends im Repository oder Build verwendet (nur lokale
   Tests lesen lokale Demo-Schlüssel aus `npx supabase status`).
2. **RLS auf jeder Tabelle** im Schema `public`. Zusätzlich entzieht `…_grants.sql` alle Standardrechte von
   `anon`/`authenticated` und gewährt nur:
   * `select` eigener Zeilen in `profiles`, `player_stats`, `player_records`, `notifications`, `room_members`,
     `player_titles`, `player_achievements`, `game_sessions`, `reward_transactions`;
   * `select/insert/update/delete` der eigenen Zeile in `player_saves` (Grösse ≤ 600 kB per Check-Constraint);
   * `execute` auf die öffentlichen API-Funktionen – **nur** für `authenticated`, nie für `anon`.
3. **Alle Spielregeln serverseitig** in `SECURITY DEFINER`-Funktionen mit festem `search_path`. Jede Funktion prüft
   `auth.uid()`, gesperrte Accounts (`banned`) und – wo sinnvoll – Rate Limits. Interne Hilfsfunktionen (Präfix `_`)
   sind für Clients nicht ausführbar.
4. **Öffentlich vs. privat getrennt.** `profiles` enthält nur öffentliche Spieldaten; E-Mail und Auth-Daten bleiben in
   `auth.users`. Fremde Profile sind nicht direkt lesbar, sondern nur über RPCs, die Online-Status, Statistiken und
   Erfolge gemäss Privatsphäre-Einstellungen filtern (`online_status`, `profile_public`, `show_on_leaderboards`,
   `friend_requests`, `invites`).

## Schutz vor Manipulation

| Risiko | Gegenmassnahme |
| --- | --- |
| Coins/XP/Level direkt setzen | Kein Schreibrecht auf Stats/Profile; verifizierte XP entstehen nur in `submit_session` |
| Ranglisten fälschen | `leaderboard_entries` nur per Definer-Funktion; Werte serverseitig aus geprüften Ergebnissen berechnet |
| Unrealistische Gewichte | Last nur „verifizierbar“, wenn das **verifizierte** Skill-Level sie freischaltet; sonst kein Rekord/keine Rangliste |
| Unmögliche Ergebnisse | Grenzen pro Übung (Wiederholungen, Perfekt ≤ Wdh., Distanz ≤ 4200 m), Zahlen-Typprüfung |
| Zu schnelle Ergebnisse | Mindestdauer anhand **Serverzeit** zwischen `start_session` und `submit_session`; Rundenzeit ≥ 12 s und ≤ vergangene Serverzeit + 2 s |
| Mehrfaches Einreichen | Sessions sind einmalig (`open → completed/rejected`), laufen nach 20 min ab, max. 6 offene |
| Doppelte Belohnungen | `reward_transactions` UNIQUE `(user_id, source, source_key)` für Saison, Event, Challenge, Aktivität, Community, Freundschafts-Challenge |
| Unbegrenztes Farming | Abnehmende XP (ab Satz 5/9 einer Übung pro UTC-Tag), Saisonpunkte-Deckel, Tageslimits für Schichten/Kochen, Abwechslungsbonus |
| Idle-Accounts in Team-Aktivitäten | Belohnung nur mit ≥ 2 eigenen gültigen Ergebnissen (Rennen: 1) und erreichtem Gruppenziel |
| Kompetitive Titel erschleichen | `game_titles.verifiable`: nur nach Serverregel (Level, Bestwerte) bzw. durch Saison/Event/Community vergeben |
| Spam (Anfragen, Einladungen, Suche) | Rate Limits, Duplikatsperren (offene Anfrage pro Paar, gleiche Einladung binnen 2 min) |
| Belästigung | Blockieren (beidseitig wirksam: keine Anfragen/Einladungen/Challenges, Suche & Profile verborgen), Melden, Admin-Sperre |
| Fremde Räume abhören | Private Realtime-Kanäle, RLS auf `realtime.messages` erlaubt nur Mitglieder des eigenen Raums |
| Zugriff auf fremde Spielstände | RLS auf `player_saves` (getestet) |

## Verbleibende Risiken (bewusst dokumentiert)

* **Browser-Minigames sind nicht vollständig manipulationssicher.** Ein Angreifer kann das Ergebnis eines Satzes
  innerhalb der plausiblen Grenzen (z. B. 8/8 perfekte Wiederholungen nach ausreichender Zeit) selbst erzeugen.
  Die Grenzen, Tageskappen und abnehmenden XP begrenzen den Nutzen stark; Rekorde sind an verifizierte
  Freischaltungen gebunden. Ergebnisse gelten als „verifiziert“ im Sinne von *plausibel und serverseitig gezählt*,
  nicht als bewiesene Spielleistung.
* **Lokale Wirtschaft** (Coins, Inventar) ist Einzelspieler-Zustand und nicht serverseitig autoritativ. Lokale
  Belohnungen aus RPCs (`LocalReward`) werden serverseitig genau einmal ausgegeben; ein manipulierter Client kann
  lokale Coins trotzdem verändern – sie haben keinen kompetitiven Einfluss.
* **Kosmetische (nicht verifizierbare) Titel** und Achievements können vom Client synchronisiert werden; sie zählen
  nicht in der Achievement-Rangliste (nur `verified = true`).
* **Realtime-Positionen** stammen vom Client (keine serverseitige Bewegungsprüfung); sie haben keinen Einfluss auf
  Wertungen.
* **Automatisierung** (Bots) ist nicht ausgeschlossen; Rate Limits und Deckel begrenzen den Effekt. Für grössere
  Communities: Captcha bei Registrierung (Supabase Auth), Auffälligkeits-Auswertung über `game_sessions`.

## Produktions-Checkliste

* [ ] Realtime: „Allow public access“ **deaktivieren** (nur private Kanäle).
* [ ] Auth: E-Mail-Bestätigung an, Passwortlänge ≥ 8, eigenes SMTP, Redirect-URLs nur für die eigenen Domains.
* [ ] Optional: Leaked-Password-Protection, Captcha (hCaptcha/Turnstile) für Registrierung.
* [ ] Keine Secret/Service-Role-Keys in Netlify-Umgebungsvariablen mit `VITE_`-Präfix.
* [ ] Admins nur per SQL in `app_admins` eintragen.
* [ ] Supabase Security Advisor nach dem Deploy prüfen.
