/**
 * Globale Tastenkürzel für Menüs. Bewegung (WASD/Pfeile), E und Leertaste gehören Phaser.
 */
import { useEffect } from 'react';
import { useUiStore, type PanelId } from '../stores/uiStore';
import { audio } from '../services/audioService';

const HOTKEYS: Record<string, PanelId> = {
  i: 'inventory',
  q: 'quests',
  c: 'profile',
  t: 'stats',
  k: 'skills',
};

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const ui = useUiStore.getState();
      if (e.key === 'Escape') {
        if (ui.confirm) {
          ui.askConfirm(null);
          audio.play('close');
          return;
        }
        if (ui.screen === 'menu' || ui.screen === 'creator') {
          if (ui.panel) {
            ui.closePanel();
            audio.play('close');
          }
          return;
        }
        if (ui.minigame || ui.tutorialOpen || ui.sleepSummary) return;
        if (ui.levelUp) {
          ui.closeLevelUp();
          return;
        }
        if (ui.dialog) {
          ui.closeDialog();
          audio.play('close');
          return;
        }
        if (ui.panel) {
          ui.closePanel();
          audio.play('close');
          return;
        }
        if (ui.fading) return;
        ui.openPanel({ id: 'pause' });
        audio.play('open');
        return;
      }
      if (ui.screen !== 'game' || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const panel = HOTKEYS[e.key.toLowerCase()];
      if (!panel) return;
      if (ui.minigame || ui.dialog || ui.confirm || ui.tutorialOpen || ui.levelUp || ui.sleepSummary || ui.fading) return;
      const closing = ui.panel?.id === panel;
      ui.togglePanel(panel);
      audio.play(closing ? 'close' : 'open');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
