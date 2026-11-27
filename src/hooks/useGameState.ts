/**
 * Null-sichere Selektor-Hooks für den aktiven Spielstand.
 * Selektoren müssen primitive Werte oder stabile Referenzen liefern (Zustand v5).
 */
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../stores/gameStore';
import type { GameState } from '../types/game';

/** Liest einen Wert aus dem Spielstand; liefert `fallback`, solange kein Spiel aktiv ist. */
export function useGameValue<T>(selector: (g: GameState) => T, fallback: T): T {
  return useGameStore((s) => (s.game ? selector(s.game) : fallback));
}

/** Wie useGameValue, aber mit flachem Vergleich (für kleine Objekte/Arrays). */
export function useGameShallow<T>(selector: (g: GameState) => T, fallback: T): T {
  return useGameStore(useShallow((s) => (s.game ? selector(s.game) : fallback)));
}

/** Kompletter Spielstand (nur in Panels verwenden, die selten neu rendern). */
export function useFullGame(): GameState | null {
  return useGameStore((s) => s.game);
}
