import type { MinigameOutcome, MinigameRequest } from '../../stores/uiStore';
import type { MgContext } from './MinigameUi';

export interface MinigameView {
  update(dt: number): void;
  /** Hauptaktion (Leertaste / Tippen) gedrückt bzw. losgelassen. */
  press(): void;
  release(): void;
  /** Richtungsauswahl (Sortieren): -1 links, 0 Mitte, 1 rechts. */
  choose(dir: -1 | 0 | 1): void;
  readonly finished: boolean;
  /** Ergebnis + Kurztext für die Abschlussanzeige. */
  outcome(): { outcome: MinigameOutcome; summary: string; success: boolean };
}

export interface ViewArgs {
  ctx: MgContext;
  request: MinigameRequest;
  /** Textur des Spielercharakters (für die Darstellung im Minigame). */
  charKey: string;
}
