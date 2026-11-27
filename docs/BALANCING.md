# FitTown – Balancing

Alle Werte stehen zentral in `src/config/balancing.ts` (Zeit, Bedürfnisse, Aktivitäten, Training, Joggen, Wirtschaft,
Jobs, Progression) sowie in den Datendateien `src/data/*.ts` (Preise, Nährwerte, Übungen, Quests).
Änderungen dort wirken sofort im ganzen Spiel – Systeme enthalten keine Magic Numbers.

## 1. Zeit

| Parameter | Wert | Wirkung |
| --- | --- | --- |
| Tagesbeginn | 07:00 | Aufwachen nach dem Schlafen |
| Echtsekunden pro Spielstunde | 60 (×0.5 / ×1 / ×2 einstellbar) | 07–23 Uhr ≈ 16 Minuten |
| Schlaferinnerung | 23:00 | Toast + Glocke |
| Erschöpfung | 02:00 | Automatischer Schlaf zu Hause, Energie max. 60, −10 Wohlbefinden |
| Reguläres Schlafen | ab 18:00 | vorher nur Nickerchen (2 Std.) |

## 2. Bedürfnisse (pro Spielstunde)

| | Wach | Schlaf |
| --- | --- | --- |
| Energie | −4 | +12.5 |
| Sättigung | −5 | −1.5 |
| Regeneration | +3 | +11 |
| Wohlbefinden | Drift: −3 bei Hunger/Erschöpfung (< 20), +1 wenn alles ≥ 50, +4 im Park | +1, +8 Bonus ab 7 Std. Schlaf |

Startwerte: Energie 85 · Sättigung 60 · Regeneration 90 · Wohlbefinden 70.

**Begründung:** Ein voller Tag (16 Std.) kostet ~64 Energie und ~80 Sättigung → zwei bis drei Mahlzeiten und eine
Nacht Schlaf halten den Charakter im Gleichgewicht. Training kostet zusätzlich, sodass ca. 6–8 Sätze pro Tag realistisch
sind, bevor Pausen nötig werden.

## 3. Training

| Übung | Energie/Satz | Regeneration/Satz | XP/Wdh. | Skill-XP/Wdh. | Wdh./Satz | Spielminuten |
| --- | --- | --- | --- | --- | --- | --- |
| Bankdrücken | 7 | 7 | 3 | 3 | 8 | 8 |
| Bizepscurls | 5 | 5 | 2 | 2 | 12 | 7 |
| Latzug | 6 | 6 | 3 | 3 | 8 | 8 |
| Laufband | 8 | 4 | 2 | 3 | 15 Segmente | 10 |

* XP = (Wiederholungen + 0.5 × Perfekte) × XP/Wdh. × Lastbonus (1 + 0.15 × Laststufe) × Ermüdung × Bedürfnisfaktor.
* **Ermüdung (Anti-Farming)** pro Übung und Tag: Satz 1–4 = 100 %, 5–8 = 50 %, ab 9 = 10 %.
* **Bedürfnisfaktor**: Hunger (< 15 Sättigung) ×0.75 · gute Laune (≥ 70 Wohlbefinden) ×1.1 · niedergeschlagen (< 30) ×0.9.
* Satzkosten werden **vor** dem Minigame abgezogen – Abbrechen bringt keinen Vorteil.
* Ein Satz gilt als erfolgreich ab 60 % der Wiederholungen (Rekorde nur bei erfolgreichen Sätzen).
* Schwerere Lasten werden über das Skill-Level freigeschaltet (z. B. Bankdrücken 60 kg ab Kraft 5).
* Minigame-Schwierigkeit: `intensity = 0.15 + 0.75 × Lastanteil + 0.15 (wenn Energie < 30) − min(0.3, 0.02 × (Skill − 1))`.

## 4. Joggen (Park)

* Runde = 400 m, ca. 15–20 Sekunden Echtzeit.
* Pro Runde: −4 Energie, −2 Sättigung, +2 Wohlbefinden, 6 Spielminuten, 14 XP, 16 Ausdauer-XP, 5 Beweglichkeits-XP.
* Volle XP für die ersten 8 Runden pro Tag, danach 25 %.
* Laufschuhe: +10 % Tempo.

## 5. Wirtschaft

* Startguthaben 250 Coins. Lebensmittel 7–26 Coins.
* Schicht "Regale einräumen" (2× täglich, 08–20 Uhr, 2 Spielstunden):
  `Lohn = round(30 × (0.5 + 0.5 × Trefferquote)) + 2 × Treffer + 10 (bei 100 %)` → 15–80 Coins.
* Level-up: 25 Coins × neues Level.
* Eine ausgewogene Tagesration (Frühstück + Bowl) kostet ~60–70 Coins → eine gute Schicht finanziert einen Tag.
* Gratis: 2× Haferbrei pro Tag, Schlaf, Parkbank (6× pro Tag mit Effekt), Wasserspender (5×), Dehnen.

## 6. Progression

| Kurve | Formel | Beispiele |
| --- | --- | --- |
| Charakter (2.0) | `100 + 40 × (Level−1)^1.2` | L1→2: 100 · L10→11: 659 · L50→51: 4 364 · Summe bis 100: ~452 000 XP |
| Fähigkeiten | `60 × Level^1.35` | L1→2: 60 · L4→5: 391 |
| Muskelgruppen | `40 × Level^1.3` | L1→2: 40 · L4→5: 243 |

Level 5 ist nach ca. 2–3 Spieltagen erreichbar (Quest "Auf dem Weg"). Kochen verstärkt Mahlzeiten um 5 % pro Level
(max. +50 %).

## 7. Stellschrauben für spätere Iterationen

* Wenn Spieler zu schnell leveln: `levelCurve.exponent` erhöhen.
* Wenn Geld zu knapp ist: `shelfShift.basePay` oder Lebensmittelpreise anpassen.
* Wenn Training zu wenig fordert: `energyCostPerSet` / `regenerationCostPerSet` erhöhen.
* Wenn Tage zu kurz wirken: `realSecondsPerGameHour` erhöhen (oder Spieler wählt 0.5×).


## 8. FitTown 2.0 – Langzeitfortschritt

### Levelkurve

Für 100 Level wurde die Kurve abgeflacht (`src/config/balancing.ts → PROGRESSION_CONFIG.levelCurve`). Level 10
nach ~1 Woche Spielzeit, Gold (35) nach ~1–2 Monaten, Legend (100) als echtes Langzeitziel (~100+ Stunden).
Bestehende Spielstände behalten ihr Level; nur künftige Level-ups nutzen die neue Kurve.

### Karrierestufen

| Stufe | Level | Meilensteine | aus Pfaden |
| --- | --- | --- | --- |
| Bronze | 10 | 2 | 2 |
| Silber | 20 | 6 | 3 |
| Gold | 35 | 11 | 4 |
| Platin | 50 | 17 | 5 |
| Diamant | 75 | 23 | 5 |
| Legend | 100 | 28 | 5 |

30 Meilensteine (5 Pfade × 6), Belohnungen 40–600 Coins + 60–1500 XP, Stufen 200–3000 Coins.
Prestige: ab Level 100 (+10 je weiterer Stufe), max. 10, rein kosmetisch.

### Saisonpunkte (serverseitig)

| Aktion | Punkte | Deckel |
| --- | --- | --- |
| Erfolgreicher Satz | 10 (+5 für die erste Übung eines Typs pro Tag) | ab 13. Satz/Tag nur 3 |
| Fehlgeschlagener Satz | 2 | – |
| Runde im Park | 6 | ab 11. Runde/Tag nur 1 |
| Schicht | 5 | 2 pro Tag |
| Kochen | 3 | 5 pro Tag |
| Gemeinsame Aktivität abgeschlossen | 25 | einmal pro Aktivität |

Ligen: Bronze 0 · Silber 300 · Gold 800 · Platin 1600 · Diamant 2800 · Master 4500 · Champion (Master + Top 10).
Damit erreicht man Gold mit ~3–4 abwechslungsreichen Sessions pro Woche; Master verlangt regelmässiges, aber
nicht exzessives Spielen (Tagesdeckel verhindern Grind).

### Anti-Farming-Grundsätze

* Satzkosten (Energie/Regeneration) vor dem Minigame, abnehmende XP ab Satz 5 einer Übung.
* Serverseitig zusätzlich: Mindestdauer, Tageskappen, Abwechslungsbonus, keine Belohnung ohne gültige Ergebnisse
  (Team-Aktivitäten: mind. 2 eigene Ergebnisse), idempotente Belohnungen.
* Keine Streaks, keine Strafe für Pausen, keine Ranglisten für Spielzeit.
