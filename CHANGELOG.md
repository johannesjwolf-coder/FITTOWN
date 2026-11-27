# Changelog

## 2.0.0 – Multiplayer & Living World

### Lebendige Welt
- Minimap (oben rechts, einklappbar) und interaktive Weltkarte (Zoom, Verschieben, Legende, Filter, Wegpunkte,
  Navigation zu Gebäuden/Events/Quests), beide aus den echten Kartendaten generiert.
- Navigationspfeil in der Welt, auch über Türen und Kartengrenzen hinweg.
- Wichtige NPCs mit Tagesabläufen und Wegfindung (A* mit Pfadglättung), Passanten (Jogger, Spaziergänger,
  Hundebesitzer, Radfahrer, Familien, Gärtner, Lieferanten, Touristen, Studio-Besucher, Einkaufende, Bankbesucher,
  plaudernde Paare) mit tageszeitabhängiger Dichte.
- Tiere: Hunde (an der Leine, neugierig, streichelbar), Katzen, Spatzen und Tauben (fliegen bei Annäherung weg),
  Enten, Eichhörnchen, Schmetterlinge, Kaninchen in der Dämmerung, Glühwürmchen.
- Atmosphäre: Blätter im Wind, glitzerndes Wasser, Schornsteinrauch, Autos und Lieferwagen, Radfahrer,
  Heissluftballon, kleine Zufallsereignisse, synthetische Umgebungsgeräusche.
- Neue Props: Eiswagen im Park (Fruchteis), Bushaltestelle, Fahrräder.
- Performance: Sichtbereichs-Culling, gedrosselte Updates ausserhalb des Bildes, geteilte Partikel-Emitter,
  gerätegerechte Entitätsanzahl.

### Online & Multiplayer (Supabase)
- Accounts: Registrieren, E-Mail-Bestätigung, Anmelden, Passwort zurücksetzen, Sitzungswiederherstellung,
  eindeutiger Benutzername (case-insensitiv), Anzeigename, öffentliches Profil, Privatsphäre, Konto löschen.
- Cloud-Speicherstand mit Konfliktauflösung; lokale Spielstände werden übernommen (nicht als verifizierte
  Ranglistenleistung).
- Echte Spieler in derselben Stadt: Instanzen à 20, Presence, Positions-Sync mit Interpolation, Namensschild mit
  Titel/Rang/Club, Kontextmenü (Profil, Freund, Einladungen, Emote, Club, Blockieren, Melden), Reconnect.
- Social: Freunde, Anfragen, Suche, Blockieren, Melden, Online-Status nach Privatsphäre, Einladungen,
  Live-Benachrichtigungen.
- Gemeinsames Training, gemeinsames Joggen, Rennen, Freundschafts-Challenges, Emotes und Kurznachrichten.
- Servervalidierte Ergebnisse (Sessions mit Serverzeit, Plausibilitätsprüfung, Tageskappen, idempotente
  Belohnungen) als Grundlage für alle kompetitiven Systeme.
- Ranglisten (Level, Kraft, Ausdauer, schnellste Runde, Minigame, Challenges, Achievements, Saison, Clubs) mit
  Global/Freunde, Allzeit/Saison/Woche, Suche, Paginierung, eigener Platzierung.
- Saisons (30 Tage) mit Ligen Bronze → Champion, Archiv, kosmetische Belohnungen genau einmal.
- Online-Challenges täglich/wöchentlich nach Serverzeit (ohne Streak-Druck).
- Events: FitTown-Marathon und Bankdrück-Championship (datengetrieben, Kalender, Ergebnislisten, Belohnungen).
- Community-Ziele mit serverseitigem Fortschritt; erreichte Ziele verändern die Stadt dauerhaft.
- Fitness-Clubs: Gründen, Beitreten/Anfragen, Einladungen, Rollen, Übergabe, Auflösen, Club-XP, Wochenziel,
  faire Club-Rangliste.

### Progression
- Road to Legend: 7 Karrierestufen (Rookie → Legend), Level **und** Meilensteine aus mehreren Pfaden.
- 5 Karrierepfade (Strength, Endurance, Allround, Lifestyle, Entrepreneur) mit je 6 Meilensteinen.
- ~40 Achievements in 5 Seltenheiten, ~40 Titel, 8 Emotes, Trophäen, neue Kleidungsstile, Sammelbuch.
- Prestige ab Level 100 (rein kosmetisch). Neue Levelkurve für 100+ Level.
- Lebenslange Statistiken (Mahlzeiten, Schichten, Strecke, entdeckte Orte …). Trophäen stehen im Bücherregal.

### Technik
- Speicherstand-Version 2 mit Migration von Version 1.
- Supabase-Migrationen mit RLS, SECURITY-DEFINER-API, Realtime-Autorisierung, Rate Limits, Moderation.
- Tests: Unit-Tests (Systeme, Karriere, Multiplayer-Interpolation, Wegfindung), Datenbanktests gegen lokales
  Supabase, Zwei-Browser-Multiplayer-E2E-Test.
- Dokumentation: MULTIPLAYER, DATABASE, SECURITY, SUPABASE_SETUP, NETLIFY_DEPLOYMENT.

## 0.1.0 – MVP
- Spielbarer Kern: Stadt, Zuhause, Fitnessstudio, Supermarkt, Park, Bedürfnisse, Zeit, Training mit Minigames,
  Kochen, Inventar, Wirtschaft, Quests, NPCs, Speicherstände, PWA.
