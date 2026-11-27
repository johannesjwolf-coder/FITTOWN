/**
 * Bindet die Phaser-Spielwelt ein. Es existiert immer höchstens eine Phaser-Instanz (Ref-Guard, StrictMode-sicher).
 * Speichert beim Verlassen der Seite bzw. wenn der Tab in den Hintergrund geht.
 */
import { useEffect, useRef } from 'react';
import type Phaser from 'phaser';
import { useGameStore } from '../stores/gameStore';

let activeGame: Phaser.Game | null = null;

export function GameCanvas() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    let game: Phaser.Game | null = null;
    // Phaser dynamisch laden: hält das Hauptmenü schlank.
    void Promise.all([import('phaser'), import('../game/config')]).then(([PhaserMod, cfg]) => {
      if (cancelled) return;
      if (activeGame) {
        activeGame.destroy(true);
        activeGame = null;
      }
      game = new PhaserMod.default.Game(cfg.createGameConfig(el));
      activeGame = game;
      if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) (window as unknown as { __phaser?: Phaser.Game }).__phaser = game;
    });

    const onHide = () => {
      if (document.visibilityState === 'hidden') void useGameStore.getState().saveNow();
    };
    const onUnload = () => void useGameStore.getState().saveNow();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
      if (game) {
        game.destroy(true);
        if (activeGame === game) activeGame = null;
      }
    };
  }, []);

  return <div ref={ref} className="game-canvas" id="game-container" />;
}
