/**
 * Spielstand-Aktionen der UI (Export/Import/Löschen/Beenden).
 */
import { saveService } from '../../services/saveService';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import type { GameState } from '../../types/game';

export function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportState(state: GameState) {
  const { filename, content } = saveService.exportSave(state);
  downloadText(filename, content);
  useUiStore.getState().toast('Spielstand exportiert.', 'success', 'save');
}

/** Wechselt ins Hauptmenü; speichert vorher (ausser bei `discard`). */
export async function goToMenu(opts: { discard?: boolean } = {}) {
  const ui = useUiStore.getState();
  const store = useGameStore.getState();
  if (!opts.discard) await store.saveNow();
  ui.resetForMenu();
  ui.setScreen('menu');
  useGameStore.setState({ game: null, activeTraining: null });
}

/** Lädt einen importierten Stand ins laufende Spiel (Welt wird neu aufgebaut). */
export function enterGameWith(state: GameState) {
  const ui = useUiStore.getState();
  ui.resetForMenu();
  ui.setScreen('menu');
  useGameStore.getState().loadState(state);
  // Nächster Frame: Spielbildschirm (und Phaser-Welt) frisch aufbauen.
  requestAnimationFrame(() => useUiStore.getState().setScreen('game'));
}

export function pickFile(accept = 'application/json,.json'): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      if (f.size > 2_000_000) {
        useUiStore.getState().toast('Datei ist zu gross für einen Spielstand.', 'error');
        return resolve(null);
      }
      f.text().then(resolve, () => resolve(null));
    };
    input.click();
  });
}
