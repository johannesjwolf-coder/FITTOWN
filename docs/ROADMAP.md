# FitTown – Roadmap

## Phase 1 – MVP (v0.1) ✅

Spielbarer Kern-Loop: Zuhause verlassen → einkaufen → kochen/essen → trainieren → Belohnungen → schlafen → speichern.

- [x] Hauptmenü (Neues Spiel, Fortsetzen nur mit gültigem Stand, Einstellungen, Credits, Version)
- [x] Charaktereditor mit Layer-System (Körperbau, Haut, Frisur, Haarfarbe, Oberteil, Hose, Schuhe, Accessoire)
- [x] Zusammenhängende Pixel-Art-Stadt + 4 betretbare Orte (Zuhause, Fitnessstudio, Supermarkt, Park)
- [x] Bewegung (Tastatur, virtueller Joystick), Kollision, Kamera, Tiefensortierung, Kartenübergänge
- [x] Spielzeit mit Tag-Nacht-Zyklus, Schlaf, Erinnerung, Erschöpfung ohne Strafe
- [x] Bedürfnisse, Fähigkeiten, Muskelgruppen
- [x] 4 Übungen mit 3 Minigame-Typen (Timing, Rhythmus, Ausdauer) + Joggen im Park
- [x] Einkaufen, Inventar (Stacks, Kategorien, Sortieren, Benutzen/Ausrüsten), 5 Rezepte
- [x] Coins, Supermarkt-Schicht als Sortier-Minigame
- [x] Level/XP, 8 Quests + tägliche Quests, 4 NPCs mit Dialogen
- [x] Lokale Speicherstände (Autosave, Backup, Export/Import, Validierung, Migration)
- [x] Responsive UI, Touch-Steuerung, PWA, synthetisiertes Audio

## FitTown 2.0 – Multiplayer & Living World

| Phase | Inhalt | Status |
| --- | --- | --- |
| 1 – Living World | Minimap, Weltkarte & Navigation, NPC-Tagesabläufe mit A*, Passanten, Tiere, Atmosphäre, Performance | ✅ |
| 2 – Online-Grundlage | Supabase-Schema mit RLS, Accounts, Profile, Cloud-Speicherstand, Migration lokaler Stände | ✅ |
| 3 – Multiplayer | Instanzen, Presence, Positions-Sync mit Interpolation, Freunde, Einladungen, gemeinsames Training/Joggen, Emotes | ✅ |
| 4 – Progression & Wettbewerb | Road to Legend, 5 Karrierepfade, verifizierte Ranglisten, Saisons & Ligen, Online-Challenges, Achievements, Titel | ✅ |
| 5 – Community & Endgame | Clubs, Community-Ziele, Events (Marathon, Bankdrück-Championship), Prestige | ✅ |
| 5b – Immobilien & eigenes Fitnessstudio | siehe unten | geplant |
| 6 – Polishing | UI, Mobile, Sounds, Tests, Sicherheitsprüfung, Deployment | ✅ (laufend) |

### Endgame: Immobilien & eigenes Fitnessstudio (geplant, modular)

1. **Wohnungs-Upgrades:** grössere Wohnung → Haus (neue Interior-Karten, Kauf mit Coins, Entrepreneur-Pfad).
2. **Home-Gym:** eigene Geräte kaufen und im Zuhause platzieren (Grid-Möbelsystem, persistiert im Spielstand).
3. **Grundstück & eigenes Studio:** Grundstück an der Baustelle Ost erwerben, kleines Studio eröffnen.
4. **Studio-Management:** Geräte kaufen/erweitern, Personal (NPC-Trainer) einstellen, NPC-Kunden mit
   Tagesablauf, Einnahmen pro Spieltag, Bewertungen/Besucherzahlen, Dekoration.
5. **Online:** eigenes Studio für Freunde/Club öffnen (eigene Realtime-Instanz), kosmetische Auszeichnungen,
   Studio-Rangliste (Besucher/Bewertung, fair normiert).

Datenmodell-Vorbereitung: Entrepreneur-Meilensteine (`ent_6` „Investor“), `lifetime.coinsEarned`,
Titel „Gym Tycoon“. Serverseitig: `properties`, `gyms`, `gym_equipment`, `gym_visits` (neue Migrationen).

## Phase 2 – Mehr Leben (v0.2)

- [ ] Vollständiger Skilltree (Krafttraining, Ausdauer, Ernährung & Kochen, Regeneration, Alltag & Wirtschaft)
- [ ] Individuelle Trainingspläne (Wochenplan, Erinnerungen, Bonus-XP bei Einhaltung)
- [ ] NPC-Freundschaften (Freundschaftslevel nutzen, Geschenke, eigene Quests) und Tagesabläufe
- [ ] Weitere Übungen (Kniebeugen, Kreuzheben, Rudern, Plank) – nutzen vorhandene Minigame-Typen
- [ ] Wetter (Sonne, Regen, Wind) mit Einfluss auf Park und Stimmung, HUD-Anzeige
- [ ] Erfolge/Achievements mit Übersicht

## Phase 3 – Eigenes Zuhause & Stadt (v0.3)

- [ ] Sportshop (Kleidung, Ausrüstung), Café, Arbeitsplatz mit Karriere, Schwimmbad
- [ ] Möbelplatzierung und Wohnungs-Upgrades (Grid-Editor im Zuhause)
- [ ] Jahreszeiten mit saisonalen Lebensmitteln und Events
- [ ] Wettbewerbe (Stadtlauf, Kraft-Challenge) mit Ranglisten gegen NPCs

## Phase 4 – Online (v1.0)

- [ ] Accounts und Cloud-Speicherstände (neuer `StorageAdapter`)
- [ ] Freundeslisten, Besuch anderer Spielwelten
- [ ] Gemeinsame Trainingseinheiten / Multiplayer (Systeme sind deterministisch und serverseitig wiederverwendbar)

## Phase 5 – Mobile Apps

- [ ] Capacitor-Projekt für iOS/Android (Storage via Capacitor Preferences, Haptik bei Minigames)
- [ ] Store-Assets, Benachrichtigungen (optional, keine Dark Patterns)

## Technische Schulden / Nächste Verbesserungen

- [ ] Musik als vorproduzierte Loops (aktuell generativ synthetisiert)
- [ ] Mehr Animationsframes (Essen/Schlafen/Interagieren werden bereits erzeugt, aber noch selten genutzt)
- [ ] Pfadfindung für NPCs (aktuell einfaches Umherschlendern/Routen)
- [ ] Lokalisierung (Texte sind bereits zentral in Daten/Komponenten, i18n-Schicht fehlt)
