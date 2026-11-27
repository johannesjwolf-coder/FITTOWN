# FitTown 2.0 – Multiplayer-Architektur

## Überblick

```
┌────────────── Browser / App ──────────────┐            ┌──────────────── Supabase ────────────────┐
│ Phaser WorldScene                          │            │ Auth (E-Mail + Passwort, PKCE)           │
│  ├ RemotePlayersLayer (Interpolation,      │  RPC/HTTPS │ Postgres + RLS                           │
│  │  Namensschild, Emotes, Kontextmenü)     │──────────▶│  ├ SECURITY DEFINER-Funktionen (API)      │
│  └ meldet eigene Pose (gedrosselt)         │            │  ├ player_saves (Cloud-Speicherstand)     │
│ src/online                                 │            │  └ Ranglisten, Saisons, Clubs, Events …  │
│  ├ auth.ts / cloudSync.ts / social.ts      │  WebSocket │ Realtime                                 │
│  ├ sessions.ts (servervalidierte Ergebn.)  │◀─────────▶│  ├ private Kanäle room:<id>(:<map>)       │
│  └ multiplayer/roomClient.ts               │            │  │  (RLS auf realtime.messages)           │
│ Stores: gameStore (lokal), onlineStore     │            │  └ postgres_changes: notifications       │
└────────────────────────────────────────────┘            └──────────────────────────────────────────┘
```

**Trennung der Zustände**

| Zustand | Ort | Autorität |
| --- | --- | --- |
| Lokaler Spielstand (Zeit, Bedürfnisse, Inventar, Coins, lokale XP) | `gameStore` + LocalStorage, gesichert in `player_saves` | Client (Einzelspieler) |
| Multiplayer-Präsenz (wer ist wo, Aussehen, Titel, Aktivität) | Realtime Presence | flüchtig |
| Positionen anderer Spieler | `remoteRegistry` (nicht reaktiv) | flüchtig |
| Verifizierte Leistungen (Ranglisten-XP/-Level, Rekorde, Saisonpunkte, Challenges, Events, Clubs) | Postgres | **Server** |
| Darstellung anderer Spieler | Phaser `RemotePlayersLayer` | Client |

Die persönliche virtuelle Tageszeit bleibt lokal: Schlafen oder Pausieren beeinflusst niemanden sonst.
Online-Events, Saisons und Challenges laufen nach **Serverzeit (UTC)**.

## Räume & Instanzen

* `join_world(p_friend, p_room)` weist eine Stadtinstanz zu (Kapazität `game_config.room_capacity`, Standard 20).
  Freunde landen – wenn Platz ist – in derselben Instanz („Welt beitreten“, Einladung „In meine Welt“).
* Pro Raum zwei Kanaltypen:
  * `room:<room_id>` – **Presence** (Spielerliste, Aussehen, Titel, Level, Karte, Status, Aktivität) und
    Broadcasts `emote`, `activity`.
  * `room:<room_id>:<map>` – **Broadcast `pos`** nur für Spieler auf derselben Karte. Wer im Studio ist, bekommt
    keinen Positionsverkehr aus der Stadt.
* Alle Kanäle sind **privat**; Realtime Authorization (RLS auf `realtime.messages`) erlaubt nur Mitgliedern des
  Raums (`room_members`) Lesen/Schreiben.
* `world_heartbeat` alle 30 s hält die Belegung aktuell (Freundesstatus „Im Gym“, „Beim Joggen“ …).

## Positionssynchronisierung

* Senden nur bei Bewegung: max. 6 Hz (bei vielen Spielern auf der Karte bis 3 Hz gedrosselt), im Stillstand
  ein Keepalive alle 6 s; ist niemand auf der Karte, wird praktisch nichts gesendet.
* Nachricht: `{u, x, y, f, a, t}` (~60 Byte).
* Empfang: Snapshots je Spieler (max. 20), Darstellung **160 ms in der Vergangenheit** mit linearer
  Interpolation. Grosse Sprünge (> 3 Kacheln) werden nicht interpoliert (Teleport/Tür). Keine Extrapolation.
* Andere Spieler sind nicht Teil der Kollision – sie blockieren nie die eigene Bewegung.
* Offscreen-Spieler werden nicht gezeichnet (Culling); Minimap-Marker werden mit 5 Hz aktualisiert.

## Wiederverbindung & Robustheit

* Kanalfehler (`CHANNEL_ERROR`, `TIMED_OUT`, `CLOSED`) → exponentielles Backoff (1 s … 30 s) und erneuter
  `join_world` + Subscribe.
* Tab/App im Hintergrund: keine Positionen, kein Heartbeat (Akku); beim Zurückkehren sofortige
  Positionsmeldung und ggf. Reconnect. Browser-Event `online` löst Reconnect aus.
* Verbindungsabbrüche betreffen nie den Spielstand: Fortschritt wird lokal gespeichert, Cloud-Uploads sind
  gedrosselt und idempotent (Upsert der ganzen Zeile), servervalidierte Ergebnisse sind optional.

## Servervalidierte Ergebnisse (Anti-Cheat)

1. Vor dem Minigame: `start_session(kind, params)` → Session-ID + **Serverzeitstempel**.
2. Danach: `submit_session(id, result)` → Server prüft Besitz, Status (einmalig), Ablauf (20 min), minimale
   physikalisch mögliche Dauer, Grenzwerte (Wiederholungen ≤ Satzgrösse, Distanz ≤ Maximaltempo, Rundenzeit ≥
   Mindestzeit, Serverzeit ≥ Rundenzeit − Toleranz), verifiziert freigeschaltete Lasten (aus **verifizierten**
   Skill-Leveln) und Tageskappen.
3. Nur akzeptierte & verifizierte Ergebnisse fliessen in Ranglisten, Rekorde, Saison-, Event-, Club- und
   Community-Fortschritt. Belohnungen sind über `reward_transactions` (UNIQUE) idempotent.

**Verbleibende Risiken (dokumentiert, bewusst akzeptiert):** Browser-Minigames lassen sich durch Skripte
fehlerfrei „spielen“ (perfekte Treffer). Der Server begrenzt das auf physikalisch Mögliches (Zeit, Wiederholungen,
Tageskappen, abnehmende Punkte). Ranglisten zeigen deshalb ausdrücklich „verifizierte“, nicht „bewiesene“
Leistungen. Mögliche Härtungen: Replay-Daten der Minigames (Eingabezeitpunkte) serverseitig prüfen,
Ausreisser-Erkennung, manuelle Moderation (Meldungen, Bann).

## Lokale Spielstände & Migration

* Gäste spielen ohne Konto (LocalStorage). Beim ersten Anmelden wird der lokale Stand in die Cloud übernommen.
* Lokale Fortschritte werden **nicht** als verifizierte Ranglistenleistung übernommen: verifizierte XP/Rekorde
  starten bei 0 und wachsen nur durch neue, validierte Ergebnisse.
* Konflikt (beide Stände verschieden) → Dialog: „Lokal behalten“ oder „Cloud laden“ (lokaler Stand bleibt als
  Backup erhalten).

## Gemeinsame Aktivitäten

* Gemeinsames Training / Joggen / Rennen: `create_activity` → Einladungen → `join_activity` → Host startet.
  Jede Person spielt ihr eigenes Minigame; Fortschritt kommt **nur** aus validierten Sessions mit
  `activity_id`. Live-Aktualisierung per Broadcast `activity` + Polling (5 s) während die Aktivität offen ist.
* Team-Belohnung nur mit mind. 2 eigenen gültigen Ergebnissen (Anti-Idle), genau einmal.

## Emotes & Kurznachrichten

8 animierte Emotes (Winken, Daumen hoch, Klatschen, Jubeln, Lachen, Flexen, Tanzen, High Five) und vorgefertigte
Kurznachrichten (kein freier Chat → keine Moderation nötig; später um moderierten Chat erweiterbar).

## Netzwerk- & Kostenbudget (Richtwerte)

| Szenario | Nachrichten/s pro Client (ein/aus) |
| --- | --- |
| allein auf der Karte | ~0 / 0.2 |
| 5 Spieler, alle laufen | ~24 / 6 |
| 20 Spieler auf einer Karte (gedrosselt) | ~57 / 3 |

Supabase berechnet Realtime-Nachrichten pro Empfänger. Für den Free-Plan sind kleine Gruppen unkritisch; bei
Wachstum `MP_CONFIG` (src/online/config.ts) und `room_capacity` anpassen oder auf einen Pro-Plan wechseln.

## Wichtige Dateien

* `src/online/config.ts` – Supabase-Umgebungsvariablen, `MP_CONFIG`
* `src/online/api.ts`, `src/online/types.ts` – RPC-Vertrag
* `src/online/multiplayer/roomClient.ts` – Räume, Kanäle, Presence, Senden, Reconnect
* `src/online/multiplayer/remoteRegistry.ts` – Snapshots & Interpolation
* `src/game/multiplayer/RemotePlayersLayer.ts` – Darstellung in Phaser
* `src/online/sessions.ts` – servervalidierte Ergebnisse
* `src/online/cloudSync.ts`, `src/online/auth.ts`, `src/online/social.ts`
* `supabase/migrations/*` – Schema, RLS, Funktionen (siehe DATABASE.md, SECURITY.md)
