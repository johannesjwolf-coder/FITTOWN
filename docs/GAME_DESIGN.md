# FitTown – Game Design Document

> Version 2.0 (Multiplayer & Living World) · Genre: Cozy Online-Fitness-RPG · Plattform: Web (PWA), später iOS/Android via Capacitor

## 1. Vision

FitTown ist ein entspannter Lebenssimulator in einer kleinen, frei begehbaren Pixel-Art-Stadt. Der Spieler erstellt
einen eigenen Charakter und gestaltet dessen Alltag: trainieren, joggen, einkaufen, kochen, arbeiten, schlafen,
Nachbarn kennenlernen. Fortschritt entsteht durch **sportliche Entwicklung, Fähigkeiten und Ausgewogenheit** –
nicht durch Gewichtsverlust oder Kalorienzählen.

Leitprinzipien:

1. **Cozy statt Grind** – keine Bestrafung durch Tod, keine Sackgassen, kein negativer Offline-Fortschritt.
2. **Freiheit** – der Spieler entscheidet jederzeit selbst, was er tut.
3. **Alles hängt zusammen** – Einkauf → Inventar → Kochen → Essen → Energie → Training → XP → Quests → Belohnungen.
4. **Kurze Sessions, langfristige Motivation** – ein Spieltag dauert ca. 16 Minuten.

## 2. Core Gameplay Loop

```
 Aufwachen (07:00) ─► Frühstücken ─► Einkaufen / Arbeiten ─► Trainieren / Joggen
        ▲                                                         │
        │                                                         ▼
  Schlafen (Tageswechsel, Autosave) ◄── Kochen & Essen ◄── Erholen (Park, Bank)
```

Jede Aktivität kostet **Spielzeit** und verändert **Bedürfnisse**. Training und Kochen verbessern **Fähigkeiten**
und geben **XP**. Quests strukturieren die ersten Tage.

## 3. Spielwelt

| Ort | Typ | Inhalte / Interaktionen |
| --- | --- | --- |
| **Stadt** | Aussenkarte | Strassen, Plätze, Brunnen, Bäume, Laternen, Nachbarhäuser, Eingänge zu allen Orten |
| **Zuhause** | Interior | Bett (Schlafen/Nickerchen), Kleiderschrank (Outfit), Kühlschrank (Essen), Herd (Kochen), Vorratsschrank (gratis Haferbrei), Tisch, Sofa, Pflanzen |
| **Fitnessstudio** | Interior | Empfang (Coach Mara), 2× Bankdrücken, Kurzhantelbereich, Latzug, 3× Laufband, Spiegelwand, Umkleide (Spinde → Outfit), Dehnmatten, Wasserspender, Statistiktafel |
| **Supermarkt** | Interior | Trockenregale, Kühlregale, Obst & Gemüse, Kasse (Theo), Personalraum (Job) |
| **Park** | Aussenkarte | Laufbahn mit Rundenzeitmessung, Bänke (gratis Erholung), Teich, Dehnwiese, Läuferin Lina |

Geplant: Sportshop, Café, Arbeitsplatz, Schwimmbad, weitere Fitnessstudios (siehe ROADMAP.md).

## 4. Steuerung

| Aktion | Desktop | Mobile |
| --- | --- | --- |
| Bewegen | WASD / Pfeiltasten | Virtueller Joystick (linke Bildschirmhälfte) |
| Interagieren | E | Interaktions-Button |
| Minigame-Aktion | Leertaste | Grosser Touch-Button / Tippen |
| Pause | ESC | Pause-Button im HUD |
| Menüs | Maus | Touch |

Ein Interaktionshinweis erscheint über Objekten in Reichweite. Bei geöffneten Menüs, Dialogen und Minigames ist die
Bewegung gesperrt und die Spielzeit pausiert.

## 5. Spielzeit

* Tagesbeginn **07:00**, eine Spielstunde = **60 Echtsekunden** (einstellbar 0.5× / 1× / 2×).
* Normaler Tag 07:00–23:00 ≈ 16 Minuten. Um **23:00** erinnert das Spiel ans Schlafen.
* Um **02:00** schläft der Charakter vor Erschöpfung ein (wacht zu Hause auf, geringere Erholung, kein Verlust).
* Aktivitäten verbrauchen Spielzeit (z. B. Trainingssatz 8 Min, Kochen 15–30 Min, Schicht 2 Std).
* Tag-Nacht-Zyklus: Morgenrot, Tageslicht, Abendrot, Nacht mit leuchtenden Laternen.

## 6. Charakterwerte

### Bedürfnisse (0–100, kurzfristig)

| Wert | Sinkt durch | Steigt durch | Niedriger Wert bewirkt |
| --- | --- | --- | --- |
| **Energie** | Zeit, Training, Arbeit, Joggen | Schlaf, Nickerchen, Mahlzeiten, Bank | < 15: kein Training, langsameres Gehen |
| **Sättigung** | Zeit, Aktivität | Essen | < 15: weniger Trainings-XP, Wohlbefinden sinkt |
| **Regeneration** | Trainingssätze | Zeit, Schlaf, Bank, Dehnen, Mahlzeiten | Satz nicht möglich, wenn Regeneration < Satzkosten |
| **Wohlbefinden** | Hunger, Erschöpfung | Park, Dehnen, gutes Essen, Training, Level-up | > 70: +10 % XP · < 30: −10 % XP |

Kein Wert kann den Charakter "töten". Kostenlose Erholung ist immer verfügbar (Bett, Parkbank, Vorratsschrank).

### Fähigkeiten (langfristig, Level 1–20)

* **Kraft** – Bankdrücken, Bizepscurls, Latzug. Schaltet schwerere Gewichte frei.
* **Ausdauer** – Laufband, Joggen. Schaltet höhere Laufband-Stufen frei, mehr Ausdauer im Minigame.
* **Beweglichkeit** – Dehnen (Studio, Park), Joggen.
* **Kochen** – Rezepte zubereiten. Bessere Mahlzeiten-Effekte, neue Rezepte.

### Muskelgruppen

Brust, Rücken, Schultern, Bizeps, Trizeps, Beine, Core – jede Übung verteilt Trainings-XP anteilig auf ihre
Muskelgruppen. Die Profilansicht zeigt die Entwicklung jeder Gruppe (Stufe + Fortschrittsbalken).

## 7. Fitnesssystem

Übungen sind datengetrieben (`src/data/exercises.ts`): Name, Beschreibung, Muskelgruppen, Schwierigkeit,
Energie- und Regenerationskosten, XP, Lasten (kg oder km/h) mit Freischaltstufe, Minigame-Typ, Wiederholungen/Satz.

| Übung | Minigame | Muskeln |
| --- | --- | --- |
| Bankdrücken | **Timing** – Marker pendelt, im grünen/goldenen Bereich drücken | Brust, Trizeps, Schultern |
| Bizepscurls | **Rhythmus** – Noten im Takt treffen | Bizeps, Core |
| Laufband | **Ausdauer** – Tempo im Zielbereich halten, Puste managen | Beine, Core |
| Latzug | **Timing** | Rücken, Bizeps, Schultern |

Ablauf: Gerät wählen → Last wählen → Satz starten (Energie/Regeneration werden *vor* dem Satz abgezogen) → Minigame →
Ergebnis (Wiederholungen, Perfekt-Treffer, XP, Rekorde) → nächster Satz oder Training beenden.

* **Perfekter Treffer**: Wiederholung + 50 % Bonus-XP · **Treffer**: Wiederholung · **Fehlversuch**: keine Wiederholung.
* Höhere Lasten: schnellerer Marker, schmalere Zone, mehr XP.
* **Anti-Farming**: Jeder Satz kostet Energie, Regeneration und Spielzeit. Ab dem 5. Satz derselben Übung pro Tag
  sinkt die XP (50 %), ab dem 9. Satz auf 10 %.
* Statistiken: höchstes erfolgreiches Gewicht, Wiederholungen, Sätze, Einheiten, persönliche Rekorde, gesammelte XP.

**Joggen im Park**: Startschild an der Laufbahn aktivieren → Laufmodus (schneller, Laufanimation). Vier unsichtbare
Checkpoints bilden eine Runde. Jede Runde gibt Ausdauer-/Beweglichkeits-XP, kostet Energie, steigert Wohlbefinden.
Rekorde: schnellste Runde, meiste Runden.

## 8. Ernährung

Lebensmittel (`src/data/items.ts`) haben ID, Name, Icon, Preis, Sättigung, optionale Boni, Beschreibung, Kategorie.
Rohe Zutaten wie Reis, Kartoffeln oder Poulet müssen gekocht werden; Obst, Brot, Joghurt und Milch können direkt
gegessen werden.

| Rezept | Zutaten | Freischaltung |
| --- | --- | --- |
| Joghurt mit Früchten | Joghurt, Obst | Start |
| Haferflocken mit Früchten | Haferflocken, Obst, Milch | Start |
| Omelett | 2× Eier, Gemüse | Start |
| Reis mit Poulet oder Tofu | Reis, Poulet **oder** Tofu, Gemüse | Kochen 2 |
| Gemüsepfanne | 2× Gemüse, Kartoffeln | Kochen 3 |

Kochen verbraucht Zutaten, erzeugt eine Mahlzeit im Inventar und gibt Koch-XP. Höheres Kochlevel verstärkt die
Effekte der Mahlzeiten. Der Vorratsschrank liefert zweimal täglich kostenlosen Haferbrei.

## 9. Inventar

Slot-basiertes Inventar mit Stacks (max. 99 pro Stack, Kleidung/Ausrüstung max. 1), Kategorien (Lebensmittel,
Mahlzeiten, Kleidung, Ausrüstung, Verbrauchsgegenstände, später Möbel), Icons, Mengen, Beschreibungen, Benutzen,
Ausrüsten und Sortieren. Alle Transaktionen sind atomar und validiert (keine negativen Mengen, keine Duplikate).

## 10. Wirtschaft

* Währung **Coins**, Startguthaben 250.
* Einnahmen: Supermarkt-Schicht "Regale einräumen" (Sortier-Minigame, 2× pro Tag, 08–20 Uhr), Quests, Level-ups.
* Ausgaben: Lebensmittel, Verbrauchsgegenstände; vorbereitet: Kleidung, Möbel, Ausrüstung, Wohnungs-Upgrades.
* Auch mit 0 Coins spielbar (Haferbrei gratis, Schlafen, Parkbank, Job).
* Keine Mikrotransaktionen, Lootboxen oder Pay-to-win.

## 11. Progression

* Charakterlevel mit konfigurierbarer Kurve (`xpToNext = 100 · level^1.5`), Level-up-Effekt, Coin-Belohnung und
  Freischaltungen (Kleidung, Rezepte).
* Fähigkeitslevel mit eigener Kurve.
* Skilltree-Bereiche (Krafttraining, Ausdauer, Ernährung, Regeneration, Alltag & Wirtschaft) sind als Datenmodell
  vorbereitet; in v0.1 zeigt die Fähigkeiten-Ansicht den Fortschritt.

## 12. Quests

Datengetrieben (`src/data/quests.ts`): ID, Titel, Beschreibung, Ziel(e), Fortschritt, Belohnung, Status.
Fortschritt entsteht über Spielereignisse (`training_set_completed`, `meal_cooked`, `item_bought`, …).
Belohnungen werden genau einmal beim Abholen vergeben (`completed` → `claimed`).

Einsteiger-Quests: Erstes Training · Hobbykoch · Frische Luft · Wocheneinkauf · Neue Gesichter · Ehrliche Arbeit ·
Über dich hinaus · Auf dem Weg (Level 5). Tägliche Quests: zwei zufällige Aufgaben pro Tag, erneuern sich beim Aufwachen.

## 13. NPCs

| NPC | Ort | Rolle |
| --- | --- | --- |
| Coach Mara | Fitnessstudio | Trainingstipps, Einführung |
| Theo | Supermarkt | Kasse, vergibt Schichten |
| Lina | Park | Läuft Runden auf der Bahn, Lauftipps |
| Jonas | Stadt | Nachbar, Tipps zum Alltag |

Dialoge sind datengetrieben (Begrüssung beim ersten Treffen, danach wechselnde Sätze, tageszeitabhängige Zeilen).
Freundschaftslevel und Tagesabläufe sind im Datenmodell vorbereitet.

## 14. Audio

Alle Klänge werden zur Laufzeit per Web Audio API synthetisiert (keine externen Dateien): ruhige generative
Hintergrundmusik, Schritte, Türen, Trainings-, Kassen-, UI- und Level-up-Sounds. Musik und Effekte sind getrennt regelbar.


---

# Teil 2 – FitTown 2.0: Multiplayer & Living World

## 15. Lebendige Welt

* **Minimap** (oben rechts, einklappbar) und **Weltkarte** (Zoom, Verschieben, Legende, Filter, Wegpunkte,
  Navigation) werden aus den echten Kartendaten erzeugt. Ein Navigationspfeil führt auch über Türen und
  Kartengrenzen zum Ziel.
* **Wichtige NPCs** haben Tagesabläufe (z. B. Lina joggt morgens und abends, Mara arbeitet im Studio, Jonas
  gärtnert), laufen über Wegfindung (A*) und betreten/verlassen Gebäude.
* **Passanten** (Jogger, Spaziergänger, Hundebesitzer, Radfahrer, Familien, Gärtner, Lieferanten, Touristen,
  Studio-Besucher, Einkaufende, Bankbesucher, plaudernde Paare) – je nach Tageszeit mehr oder weniger.
* **Tiere:** Hunde (mit Besitzern, neugierig), Katzen, Spatzen und Tauben (fliegen bei Annäherung weg), Enten,
  Eichhörnchen, Schmetterlinge, Kaninchen in der Dämmerung, Glühwürmchen nachts. Tiere kann man **streicheln**.
* **Atmosphäre:** fallende Blätter bei Windböen, glitzerndes Wasser, Schornsteinrauch, vorbeifahrende Autos und
  Lieferwagen, Heissluftballon, kleine Zufallsereignisse, Umgebungsgeräusche.
* **Eiswagen** im Park: Fruchteis für gute Laune.
* **Trophäenregal:** freigeschaltete Trophäen stehen im Bücherregal zu Hause.

## 16. Road to Legend (Karriere)

Karrierestufen Rookie (1–9) · Bronze (10–19) · Silber (20–34) · Gold (35–49) · Platin (50–74) · Diamant (75–99) ·
Legend (100+). Jede Stufe verlangt **Level und Meilensteine aus mehreren Pfaden** – Level allein reicht nicht.
Stufenbelohnungen: Rangabzeichen, Titel, Kleidung, Emotes, Trophäen, Coins.

**Fünf parallele Karrierepfade** mit je 6 Meilensteinen: Strength Athlete, Endurance Athlete, Allround Athlete,
Lifestyle Expert, Entrepreneur. Alle Karriereziele sind im Einzelspieler erreichbar.

**Prestige** (ab Legend & Level 100, freiwillig, rein kosmetisch): Abzeichen, legendäre Titel, Rahmen, Trophäen.

## 17. Achievements, Titel & Sammelbuch

~40 Achievements in fünf Seltenheiten (Common → Legendary), darunter versteckte. Sie schalten Titel, Kleidung,
Emotes und Trophäen frei. Ein gewählter Titel erscheint über dem Charakter und im Profil. Das Sammelbuch zeigt
erhaltene und fehlende Achievements, Titel, Emotes, Trophäen, Kleidungsstile und Profilrahmen.
Keine Lootboxen, kein Glücksspiel, keine Echtgeld-Mechaniken.

## 18. Online & Multiplayer

* **Accounts** (optional): Registrieren, E-Mail-Bestätigung, Anmelden, Passwort zurücksetzen, eindeutiger
  Benutzername, öffentliches Profil, Privatsphäre, Konto löschen, Cloud-Speicherstand. Gastmodus bleibt.
* **Andere Spieler** erscheinen in der Stadt (Instanzen à 20), mit Namen, Titel, Rangabzeichen und Club-Kürzel,
  flüssig interpoliert. Antippen öffnet ein Kontextmenü (Profil, Freund, Einladungen, Emote, Club, Blockieren,
  Melden). Echte Spieler sind durch Namensschilder klar von NPCs unterscheidbar.
* **Social:** Freunde, Anfragen, Suche, Blockieren, Melden, Online-Status (nach Privatsphäre), Einladungen,
  Live-Benachrichtigungen.
* **Gemeinsam spielen:** gemeinsames Training und Joggen mit Gruppenziel und Team-Belohnung,
  Freundschafts-Challenges (Wiederholungen, Rundenzeit, Minigame-Punkte, Wochenpunkte), Emotes und
  vorgefertigte Kurznachrichten (kein freier Chat).
* **Ranglisten** (verifizierte Leistungen): Level, Kraft, Ausdauer, schnellste Runde, Minigame, Challenges,
  Achievements, Saisonpunkte, Clubs – global/Freunde, Allzeit/Saison/Woche, eigene Platzierung.
* **Saisons** (30 Tage) mit Ligen Bronze → Champion, kosmetische Saisonbelohnungen, Archiv im Profil.
* **Online-Challenges** täglich/wöchentlich nach Serverzeit – ohne Streak-Druck.
* **Events** (Marathon-Wochenende, Bankdrück-Championship) mit Kalender, Ort auf der Karte, Ergebnisliste und
  Belohnungen; neue Events rein datengetrieben.
* **Community-Ziele** (z. B. gemeinsam 10 000 km laufen) – können die Welt dauerhaft verändern.
* **Fitness-Clubs** (Gilden) mit Rollen, Einladungen, Beitrittsanfragen, Club-XP, Wochenziel und fairer
  Club-Rangliste.

Details: [MULTIPLAYER.md](MULTIPLAYER.md), [DATABASE.md](DATABASE.md), [SECURITY.md](SECURITY.md).
