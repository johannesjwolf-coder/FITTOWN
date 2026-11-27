# FitTown 🏋️🏡

**FitTown** ist ein gemütlicher Fitness-Lebenssimulator mit RPG-Elementen in einer frei begehbaren Pixel-Art-Stadt.
Erstelle deinen eigenen Charakter, trainiere im Fitnessstudio, jogge im Park, kaufe ein, koche, arbeite im Supermarkt,
lerne die Bewohner kennen und entwickle deine Fähigkeiten – in deinem eigenen Tempo.

> Version 2.0 – Multiplayer & Living World · React + TypeScript + Vite + Phaser 3 + Zustand + Supabase · PWA ·
> Alle Grafiken und Klänge werden im Code erzeugt. Neu in 2.0: siehe [CHANGELOG.md](CHANGELOG.md).

---

## Inhalt

- [Schnellstart](#schnellstart)
- [Online-Funktionen (Supabase)](#online-funktionen-supabase)
- [Steuerung](#steuerung)
- [Spielmechaniken](#spielmechaniken)
- [Projektstruktur](#projektstruktur)
- [Tests](#tests)
- [Asset-Lizenzen](#asset-lizenzen)
- [Bekannte Einschränkungen](#bekannte-einschränkungen)
- [Weitere Entwicklungsphasen](#weitere-entwicklungsphasen)

## Schnellstart

Voraussetzung: **Node.js 20+** (getestet mit Node 22) und npm.

```bash
npm install
```

```bash
npm run dev
```

Danach `http://localhost:5173` öffnen. Für den Zugriff vom Smartphone im selben WLAN:

```bash
npm run dev -- --host
```

### Produktionsbuild

```bash
npm run build
```

```bash
npm run preview
```

Der Build landet in `dist/` (statisch, kann auf jedem Webserver gehostet werden; relative Pfade via `base: './'`).
Die App ist eine **PWA**: Sie lässt sich installieren („Zum Startbildschirm hinzufügen“) und läuft danach offline.

## Online-Funktionen (Supabase)

Ohne Konfiguration läuft FitTown im **Gastmodus** (vollständiges Einzelspieler-Spiel). Für Accounts, Multiplayer,
Freunde, Ranglisten, Saisons, Clubs und Events:

1. Supabase-Projekt anlegen und Migrationen einspielen – Schritt für Schritt in
   [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).
2. `.env.local` nach Vorlage `.env.example` mit **Project URL** und **Publishable Key** füllen (nur öffentliche
   Werte, niemals Service-Role-/Secret-Keys).
3. Für Netlify dieselben Variablen im Dashboard setzen – [docs/NETLIFY_DEPLOYMENT.md](docs/NETLIFY_DEPLOYMENT.md).

**Lokal mit Docker** (inkl. E-Mail-Testpostfach unter http://127.0.0.1:54324):

```bash
npx supabase start
```

```bash
npx supabase status -o env
```

Die Werte `API_URL` und `PUBLISHABLE_KEY` in `.env.local` als `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`
eintragen und `npm run dev` starten. Architektur: [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md),
Datenbank: [docs/DATABASE.md](docs/DATABASE.md), Sicherheit: [docs/SECURITY.md](docs/SECURITY.md).

### Weitere Skripte

| Befehl | Zweck |
| --- | --- |
| `npm run typecheck` | TypeScript-Prüfung (strict) |
| `npm test` | Unit- und Integrationstests (Vitest) |
| `npm run test:e2e` | End-to-End-Tests (Playwright; baut nicht selbst – vorher `npm run build`) |
| `npm run icons` | PWA-Icons neu erzeugen (`scripts/generate-icons.mjs`) |
| `npm run test:db` | Datenbanktests (RLS, RPCs, Anti-Cheat, Realtime-Rechte) gegen lokales Supabase |
| `npm run test:e2e:online` | Echter Multiplayer-Test mit zwei Browser-Sitzungen und zwei Accounts (lokales Supabase) |
| `npm run db:gen` | Spieldaten-Migration (Übungen, Titel, Challenges, Events) aus `src/data` erzeugen |

### Entwickler-Seiten (nur Dev-Server)

* `/gallery.html` – zeigt alle prozedural erzeugten Grafiken (Kacheln, Objekte, Charaktere, Icons).
* `/world.html?map=town&x=22&y=16&t=1300` – startet die Spielwelt ohne UI an einer Position/Uhrzeit.
* `?debug` an der URL stellt `window.__fittown` (Stores) für Tests bereit.

## Steuerung

| Aktion | Desktop | Smartphone/Tablet |
| --- | --- | --- |
| Bewegen | WASD / Pfeiltasten | Virtueller Joystick (unten links) |
| Interagieren | **E** (oder Enter) | Interaktions-Button (unten rechts) |
| Minigame-Aktion | **Leertaste** (Laufband: gedrückt halten) | Grosser Button bzw. aufs Spielfeld tippen |
| Sortieren (Job) | A / S / D bzw. ← ↓ → | Drei Regal-Buttons |
| Pause / Zurück | **Esc** | Pause-Button im HUD |
| Inventar · Quests · Profil · Statistiken · Fähigkeiten | I · Q · C · T · K | HUD-Buttons |
| Weltkarte · Social · Ranglisten · Road to Legend · Sammelbuch · Benachrichtigungen · Emotes | M · O · L · R · B · N · G | Minimap antippen / HUD-Menü |
| Anderen Spieler ansprechen | Spieler anklicken | Spieler antippen |

Über interaktiven Objekten erscheint ein Pfeil und ein Hinweis („E – Trainieren Bankdrücken“).
Während Menüs, Dialoge oder Minigames offen sind, bewegt sich der Charakter nicht und die Spielzeit steht still.

## Spielmechaniken

Ausführlich in [`docs/GAME_DESIGN.md`](docs/GAME_DESIGN.md) und [`docs/BALANCING.md`](docs/BALANCING.md).

* **Spielwelt** – Stadt mit Kreuzstrassen, Zuhause, Fitnessstudio, Supermarkt, Stadtgarten mit Brunnen und Teich,
  separater Park mit 400-m-Laufbahn. Gebäude haben eigene Innenräume, Türen sind Kartenübergänge.
* **Zeit** – Tag beginnt um 07:00, 1 Spielstunde = 1 Echtminute (einstellbar). 23:00 Erinnerung, um 02:00 schläft der
  Charakter erschöpft ein (keine Strafe ausser weniger Erholung). Tag-Nacht-Zyklus mit leuchtenden Laternen.
* **Bedürfnisse** – Energie, Sättigung, Regeneration, Wohlbefinden (0–100). Niedrige Werte erschweren Aktivitäten,
  verursachen aber nie Sackgassen oder Tod.
* **Fähigkeiten & Muskeln** – Kraft, Ausdauer, Beweglichkeit, Kochen; Brust, Rücken, Schultern, Bizeps, Trizeps,
  Beine, Core – jeweils mit Level und Fortschritt.
* **Training** – Bankdrücken & Latzug (Timing-Minigame), Bizepscurls (Rhythmus), Laufband (Ausdauer). Lasten werden
  mit dem Skill-Level freigeschaltet. Rekorde, Statistiken, Anti-Farming durch Satzkosten und abnehmende XP.
* **Joggen** – Zeitmessung am Startschild im Park, Runden über vier Checkpoints, Rundenrekorde.
* **Ernährung** – 11 Lebensmittel, 5 Rezepte (u. a. „Reis mit Poulet oder Tofu“), Kochen verbessert die Kochfähigkeit
  und die Wirkung der Mahlzeiten. Gratis-Haferbrei aus dem Vorratsschrank.
* **Inventar** – 30 Slots, Stacks, Kategorien, Sortieren, Benutzen/Essen/Anziehen/Ausrüsten.
* **Wirtschaft** – Coins, Start mit 250. Schicht „Regale einräumen“ im Supermarkt (Sortier-Minigame). Keine
  Mikrotransaktionen.
* **Progression** – Charakterlevel mit konfigurierbarer Kurve, Level-up-Belohnungen, 8 Quests + 2 tägliche Aufgaben.
* **NPCs** – Coach Mara (Studio), Theo (Supermarkt, Shop & Job), Lina (läuft Runden im Park), Nachbar Jonas.
* **Speichern** – Autosave (Szenenwechsel, wichtige Aktionen, alle 60 s, beim Verlassen), manuelles Speichern,
  Backup-Stand, Export/Import als JSON, Versionierung, Validierung und Reparatur beschädigter Stände.
* **Audio** – generative Hintergrundmusik je Ort/Tageszeit und Soundeffekte, getrennt regelbar.

## Projektstruktur

```
src/
  config/          Balancing- und Zeitkonstanten
  data/            Items, Rezepte, Übungen, Quests, NPCs, Aussehen, Objekte, Kacheln, Karten (maps/)
  types/           Gemeinsame TypeScript-Typen (Vertrag zwischen allen Schichten)
  systems/         Reine Spiellogik: Zeit, Bedürfnisse, Inventar, Wirtschaft, Essen/Kochen, Training,
                   Aktivitäten, Jobs, Quests, Progression, NPCs, Garderobe, neues Spiel
  stores/          gameStore (persistenter Zustand + Actions), uiStore (Bildschirme, Panels, Toasts, Minigames)
  services/        Speicher-Adapter, saveService, audioService, interactionService
  online/          Supabase-Client, Auth, Cloud-Sync, Social, servervalidierte Sessions, RPC-Vertrag (api.ts/types.ts)
    multiplayer/   Raum-Client (Presence, Positions-Broadcast, Reconnect), Interpolationspuffer
  game/
    art/           Prozeduraler Pixel-Art-Generator (Kacheln, Gebäude, Möbel, Layer-Charaktere, Icons, Schrift)
    scenes/        BootScene, WorldScene, MinigameScene
    entities/      Character, Player, Npc
    systems/       MapBuilder, Kollision, Tag/Nacht, Rundenzählung, Touch-Eingabe
    world/         Lebendige Welt: NavGrid/A*, NPC-Tagesabläufe, Passanten, Tiere, Fahrzeuge, Umgebung, Navigation, Radar
    multiplayer/   Darstellung anderer Spieler (RemotePlayersLayer)
    minigames/     Timing, Rhythmus, Ausdauer, Sortieren (Logik in logic/, Darstellung getrennt)
    bridge.ts      Schnittstelle Phaser ↔ App
    textures.ts    Erzeugung der Phaser-Texturen
  components/      Wiederverwendbare UI-Bausteine (inkl. GameCanvas)
  features/        Hauptmenü, Charaktereditor, HUD, Panels, Dialoge, Overlays
  hooks/ utils/ styles/
tests/unit         Vitest (Systeme, Speicherstände, Karten, Minigame-Logik, Gameplay-Loop, Karriere, Wegfindung, Interpolation)
tests/db           Datenbanktests gegen lokales Supabase (RLS, RPCs, Anti-Cheat, Realtime-Rechte)
supabase/          config.jsonc, migrations/ (Schema, RLS, Funktionen, Spieldaten), CONTRACT.md
tests/e2e          Playwright (Spielstart, Charaktereditor, Bewegung, Kartenwechsel, Einkauf, Speichern, Mobile)
docs/              GAME_DESIGN, ARCHITECTURE, ROADMAP, BALANCING, MULTIPLAYER, DATABASE, SECURITY, SUPABASE_SETUP, NETLIFY_DEPLOYMENT
scripts/           Icon-Generator
```

Architekturüberblick: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Kernidee: Der gesamte persistente Zustand liegt
im Zustand-Store, Regeln sind reine Funktionen in `src/systems`, Phaser stellt dar und meldet Interaktionen, React
zeigt Menüs. Neue Inhalte (Übungen, Rezepte, Quests, NPCs, Karten) entstehen durch Einträge in `src/data`.

## Tests

```bash
npm test
```

```bash
npm run build && npm run test:e2e
```

Unit-Tests prüfen u. a. Inventar-Invarianten (keine negativen Mengen, keine Duplikate), atomare Käufe, Kochen,
Training/XP/Rekorde/Anti-Farming, Quest-Belohnungen (genau einmal), Zeit/Schlaf, Speicherstand-Reparatur und Backup,
Kartendaten-Integrität, Minigame-Logik sowie einen kompletten Gameplay-Loop über den Store.

Die End-to-End-Tests nutzen den vorinstallierten Chromium von Playwright. Falls kein Browser installiert ist:
`npx playwright install chromium`.

## Asset-Lizenzen

* **Grafiken**: Alle Pixel-Art-Grafiken (Kacheln, Gebäude, Möbel, Charakter-Layer, Icons, PWA-Icons, Pixelschrift auf
  Schildern) werden zur Laufzeit bzw. per Skript **im Projektcode** erzeugt (`src/game/art`, `scripts/generate-icons.mjs`).
  Es werden keine fremden Bilddateien verwendet.
* **Audio**: Musik und Soundeffekte werden zur Laufzeit mit der Web Audio API synthetisiert (`src/services/audioService.ts`).
  Keine Audiodateien.
* **Schriften**: „Jersey 10“ (Pixelschrift, als „FT Pixel“ eingebunden) und „Nunito“ via [Fontsource](https://fontsource.org) – beide unter der
  [SIL Open Font License 1.1](https://openfontlicense.org).
* **Bibliotheken**: React, Phaser, Zustand, Vite, vite-plugin-pwa, @supabase/supabase-js (MIT); Vitest, Playwright,
  Supabase CLI (MIT/Apache-2.0).

## FitTown 2.0 auf einen Blick

* **Lebendige Welt:** Minimap & Weltkarte mit Navigation, NPC-Tagesabläufe mit Wegfindung, Passanten, Tiere
  (streichelbar), Fahrzeuge, Wetter-/Lichtstimmungen, Umgebungsgeräusche, Eiswagen im Park.
* **Road to Legend:** 7 Karrierestufen, 5 Karrierepfade mit Meilensteinen, Prestige, ~40 Achievements, Titel,
  Emotes, Trophäen (im Bücherregal), Sammelbuch.
* **Online (optional):** Accounts, Cloud-Speicherstand, andere Spieler in der Welt, Freunde, Einladungen,
  gemeinsames Training/Joggen, Freundschafts-Challenges, verifizierte Ranglisten, Saisons & Ligen,
  Online-Challenges, Events, Community-Ziele, Fitness-Clubs.

## Bekannte Einschränkungen

* Wetter, Jahreszeiten, Skilltree, Möbelplatzierung, Immobilien/eigenes Fitnessstudio, Sportshop, Café,
  Arbeitsplatz und Schwimmbad sind geplant (Roadmap), aber noch nicht spielbar.
* Online-Funktionen brauchen ein eigenes Supabase-Projekt (Free-Plan genügt für kleine Gruppen); ohne läuft der Gastmodus.
* Browser-Minigames lassen sich nie vollständig gegen Manipulation schützen – Ranglisten zeigen serverseitig
  plausibilisierte („verifizierte“) Leistungen, siehe docs/SECURITY.md.
* Verifizierte (Ranglisten-)XP starten bei 0 und sind getrennt vom lokalen Level; übernommene Gast-Spielstände
  zählen nicht rückwirkend.
* Freundschaftswerte mit NPCs werden gezählt, haben aber noch keine spielerische Wirkung.
* Die Musik ist generativ synthetisiert und bewusst schlicht.
* Auf sehr langsamen Geräten (Software-Rendering) läuft die Weltbewegung verlangsamt; Uhr und Minigames nutzen Echtzeit.
* Es gibt einen Spielstand-Slot (plus automatisches Backup).

## Weitere Entwicklungsphasen

Siehe [`docs/ROADMAP.md`](docs/ROADMAP.md): Skilltree & Trainingspläne, NPC-Freundschaften, Wetter, Sportshop/Café/Jobs,
Möbel & Wohnungs-Upgrades, Jahreszeiten, Wettbewerbe, Accounts & Cloud-Saves, Multiplayer, iOS/Android via Capacitor.
