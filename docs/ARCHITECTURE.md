# FitTown – Technische Architektur

## 1. Stack

| Bereich | Technologie |
| --- | --- |
| Build / Dev-Server | Vite 7 |
| Sprache | TypeScript 5.9 (strict) |
| UI | React 19 (Menüs, HUD, Panels, Dialoge, Charaktereditor) |
| Spielwelt | Phaser 3.90 (Karten, Bewegung, Kollision, Kamera, Animationen, Minigames) |
| Zustand | Zustand 5 (`subscribeWithSelector`) |
| Styling | Plain CSS mit Design-Tokens (CSS Custom Properties) |
| Persistenz | LocalStorage über eine austauschbare `StorageAdapter`-Abstraktion |
| PWA | vite-plugin-pwa (Manifest, Service Worker, Offline-Cache) |
| Tests | Vitest (Logik), Playwright (End-to-End) |

## 2. Schichten

```
┌───────────────────────────── React (src/components, src/features) ─────────────────────────────┐
│ Hauptmenü · Charaktereditor · HUD · Panels (Inventar, Küche, Shop, Training, Quests …) · Dialoge │
└──────────────▲───────────────────────────────────────────────────────────────▲────────────────┘
               │ Selektoren / Actions                                           │ UI-Store (transient)
┌──────────────┴──────────── Zustand Stores (src/stores) ───────────────────────┴────────────────┐
│ gameStore: persistenter Spielzustand + Actions      uiStore: Screens, Panels, Toasts, Minigame │
└──────────────▲──────────────────────────────▲─────────────────────────────────▲───────────────┘
               │ reine Funktionen             │ getState()/subscribe()          │
┌──────────────┴───── Systeme (src/systems) ──┐   ┌──────────── Phaser (src/game) ─────────────┴──┐
│ time · needs · inventory · economy · cooking│   │ Boot/World/Minigame-Szenen · Player · NPCs     │
│ training · progression · quests · jobs      │   │ MapBuilder · Kollision · Kamera · Tag/Nacht    │
└──────────────▲──────────────────────────────┘   │ Interaktionen · Minigames · Pixel-Art-Generator│
               │                                   └────────────────────────────────────────────────┘
┌──────────────┴───── Daten (src/data) ───────┐   ┌──────────── Services (src/services) ───────────┐
│ items · recipes · exercises · quests · npcs │   │ storage-Adapter · saveService (Validierung,    │
│ maps · appearance · balancing · progression │   │ Migration, Export/Import) · audio · interaction│
└─────────────────────────────────────────────┘   └────────────────────────────────────────────────┘
```

**Regeln**

1. **Eine Quelle der Wahrheit**: Der persistente Spielzustand lebt ausschliesslich im `gameStore`. Phaser hält nur
   Darstellungszustand (Sprite-Positionen, Animationen). Die Spielerposition wird über einen Position-Provider
   (`bridge.ts`) beim Speichern und bei Szenenwechseln abgefragt, nicht pro Frame in den Store geschrieben.
2. **Reine Systeme**: Alle Regeln (Kaufen, Kochen, Training, XP, Quests, Zeit) sind reine Funktionen
   `(state, input) → Result`. Sie sind ohne Phaser/React testbar. Store-Actions rufen Systeme auf und übernehmen das
   Ergebnis atomar mit einem einzigen `set()`.
3. **Datengetrieben**: Übungen, Lebensmittel, Rezepte, Items, Quests, NPCs, Karten, Preise, XP-Kurven, Spielzeit und
   Balancing liegen in `src/data` bzw. `src/config`.
4. **UI blockiert Welt**: `uiStore.isWorldBlocked()` ist wahr, sobald ein Panel, Dialog, Minigame oder Pause offen ist.
   Dann stoppen Bewegung und Spielzeit.

## 3. Kommunikation Phaser ↔ React

| Richtung | Mechanismus | Beispiel |
| --- | --- | --- |
| Phaser → Logik | `interactionService.handle(def)` | Spieler drückt E am Herd → Küchen-Panel öffnet sich |
| Phaser → Store | Store-Actions | `advanceTime(1)` jede Spielminute, `completeJogLap()` |
| React → Phaser | `uiStore.minigame` (Phaser abonniert) | Trainings-Panel startet Minigame-Szene |
| Store → Phaser | `subscribe` mit Selektor | Outfit geändert → Spieler-Textur neu erzeugen |
| Logik → Phaser | `bridge.requestTravel(map, spawn)` | Nach dem Schlafen zum Bett teleportieren |
| Phaser → Speicher | `bridge.setPositionProvider()` | Save fragt aktuelle Position ab |

Die Phaser-Instanz wird genau einmal erzeugt (`components/GameCanvas.tsx`, Ref-Guard + `destroy(true)` beim Unmount).
Alle Store-Abos werden in `scene.events.once('shutdown')` wieder gelöst.

## 4. Verzeichnisstruktur

```
src/
  config/        Spielkonstanten (Zeit, Balancing, Version)
  data/          Datendefinitionen (items, recipes, exercises, quests, npcs, appearance, objects, maps/*)
  types/         Gemeinsame TypeScript-Typen
  systems/       Reine Spiellogik (testbar)
  stores/        gameStore (persistenter Zustand), uiStore (transient)
  services/      storage/, saveService, audioService, interactionService, feedbackService
  game/
    art/         Prozeduraler Pixel-Art-Generator (Tiles, Gebäude, Möbel, Charakter-Layer, Icons)
    scenes/      BootScene, WorldScene, MinigameScene
    entities/    Player, Npc
    objects/     Interaktive Objekte
    systems/     MapBuilder, Kollision, Input (Keyboard + Joystick), Tag/Nacht, Uhr
    minigames/   Timing, Rhythmus, Ausdauer, Sortieren (Logik getrennt von Darstellung)
    bridge.ts    Phaser ↔ App Schnittstelle
  components/    Wiederverwendbare UI-Bausteine (Panel, Button, Bar, ItemIcon, Toasts, Joystick …)
  features/      Bildschirme und Panels (mainMenu, creator, hud, inventory, shop, kitchen, training …)
  hooks/         React-Hooks
  utils/         Hilfsfunktionen (clamp, rng, format)
tests/unit       Vitest
tests/e2e        Playwright
docs/            Design- und Architektur-Dokumente
public/icons     PWA-Icons (generiert via scripts/generate-icons.mjs)
```

## 5. Datenmodell (Auszug)

```ts
interface GameState {
  version: number;
  player: { name; appearance: Appearance; level; xp; coins };
  time: { day; minutes };                 // minutes seit 00:00 des Spieltags (kann > 1440 werden bis Schlaf)
  world: { mapId; x; y; facing };
  needs: { energy; satiety; regeneration; wellbeing };       // 0–100
  skills: Record<SkillId, { level; xp }>;
  muscles: Record<MuscleId, { level; xp }>;
  inventory: { slots: ({ itemId; qty } | null)[] };
  equipment: Partial<Record<EquipSlot, ItemId>>;
  stats: TrainingStats;                   // pro Übung + Joggen + Rekordhistorie
  quests: Record<QuestId, QuestState>;    // status + progress pro Ziel
  dailyQuests: { day; quests: DailyQuestState[] };
  daily: DailyCounters;                   // Anti-Farming, Gratis-Mahlzeiten, Schichten
  npcs: Record<NpcId, { met; talks; friendship }>;
  unlocks: string[];                      // z. B. "recipe:veggie_pan", "style:top_hoodie"
  flags: Record<string, boolean>;
}
```

## 6. Speichern

* `StorageAdapter` (async: `read`, `write`, `remove`, `keys`) – `LocalStorageAdapter` heute, Cloud-Adapter später.
* `saveService`: `serialize` → JSON mit `version`, `savedAt`; `parseSave` validiert/repariert Felder, wendet
  Migrationen an und lehnt Unbrauchbares mit Fehlermeldung ab. Vor jedem Überschreiben wird ein Backup angelegt.
* Autosave: Szenenwechsel, wichtige Aktionen (Schlafen, Kauf, Kochen, Trainingsende, Quest-Belohnung), alle 60 s.
* Export (Download `.json`) und Import (Datei-Upload, Validierung) im Einstellungsmenü.
* Einstellungen liegen in einem eigenen Schlüssel und gelten spielstandübergreifend.

## 7. Erweiterbarkeit

* **Backend/Accounts/Cloud**: neuer `StorageAdapter`, `saveService` bleibt unverändert.
* **Multiplayer**: Systeme sind deterministisch und zustandslos → serverseitig wiederverwendbar.
* **Capacitor**: keine Browser-spezifischen APIs ausser Storage/Audio, beide gekapselt. Safe Areas via `env()`.
* **Neue Inhalte**: neue Einträge in `src/data/*` (Übung + vorhandener Minigame-Typ, Rezept, Quest, NPC, Karte).

## 8. Performance

* Texturen werden einmalig beim Boot prozedural erzeugt und gecacht (keine Netzwerkanfragen).
* Bodenebenen als Phaser-Tilemap, Objekte y-sortiert (`depth = y`).
* HUD aktualisiert sich nur bei Änderung (Uhr: einmal pro Spielminute); Komponenten nutzen feingranulare Selektoren.
* Kollision über ein Rasterraster (kein Physik-Overhead), NPC-Hindernisse als AABB.

## 9. Erweiterungen in 2.0

| Bereich | Module |
| --- | --- |
| Lebendige Welt | `src/game/world/*` (NavGrid/A*, `LivingWorld`, `AmbientNpc`, `Animals`, `Vehicles`, `Environment`, `Navigation`, `radar`), Daten in `src/data/ambient.ts`, `src/data/places.ts`, Tagesabläufe in `src/data/npcs.ts` |
| Minimap & Weltkarte | `src/features/map/*` – Rendering aus den echten Kartendaten (`mapRender.ts`), Marker aus dem nicht-reaktiven `radar` |
| Progression | `src/systems/career.ts`, `achievements.ts`, `lifetime.ts`; Daten `src/data/career.ts`, `src/data/achievements.ts` |
| Online | `src/online/*` (lazy geladener Supabase-Client, Auth, Cloud-Sync, Social, Sessions, RPC-Vertrag), `src/stores/onlineStore.ts` |
| Multiplayer | `src/online/multiplayer/roomClient.ts` + `remoteRegistry.ts`, Darstellung `src/game/multiplayer/RemotePlayersLayer.ts` |
| Backend | `supabase/migrations/*` (Schema, RLS, SECURITY-DEFINER-API, Realtime-Autorisierung), Vertrag `supabase/CONTRACT.md` |

**Entkopplung:** Der Spielkern kennt die Online-Schicht nicht direkt. `gameStore` sendet Signale über
`src/online/hooks.ts` (Satz begonnen/beendet, Runde, Schicht, Kochen, Emote …); die Online-Schicht abonniert sie
nur, wenn ein Account aktiv ist. Ohne Supabase-Konfiguration wird kein Online-Code ausgeführt (Gastmodus).

**Datenfluss pro Frame:** Phaser liest/schreibt nur nicht-reaktive Puffer (`radar`, `remoteRegistry`,
`touchInput`); React-Komponenten aktualisieren sich über Selektoren oder gedrosselte `requestAnimationFrame`-Loops
(Minimap). Dadurch entstehen keine React-Renders pro Frame.
