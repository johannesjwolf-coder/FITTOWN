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
| Charakter | `100 × Level^1.5` | L1→2: 100 · L4→5: 800 · L9→10: 2700 |
| Fähigkeiten | `60 × Level^1.35` | L1→2: 60 · L4→5: 391 |
| Muskelgruppen | `40 × Level^1.3` | L1→2: 40 · L4→5: 243 |

Level 5 ist nach ca. 2–3 Spieltagen erreichbar (Quest "Auf dem Weg"). Kochen verstärkt Mahlzeiten um 5 % pro Level
(max. +50 %).

## 7. Stellschrauben für spätere Iterationen

* Wenn Spieler zu schnell leveln: `levelCurve.exponent` erhöhen.
* Wenn Geld zu knapp ist: `shelfShift.basePay` oder Lebensmittelpreise anpassen.
* Wenn Training zu wenig fordert: `energyCostPerSet` / `regenerationCostPerSet` erhöhen.
* Wenn Tage zu kurz wirken: `realSecondsPerGameHour` erhöhen (oder Spieler wählt 0.5×).
