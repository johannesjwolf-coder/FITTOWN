import { CharacterCreator } from './features/creator/CharacterCreator';
import { GameScreen } from './features/game/GameScreen';
import { MainMenu } from './features/mainMenu/MainMenu';
import { ConfirmModal } from './components/ConfirmModal';
import { Toasts } from './components/Toasts';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useUiStore } from './stores/uiStore';
import { useGameStore } from './stores/gameStore';

/** Wurzelkomponente: wählt den Bildschirm und rendert globale Overlays. */
export default function App() {
  const screen = useUiStore((s) => s.screen);
  const reduceMotion = useGameStore((s) => s.settings.reduceMotion);
  useKeyboardShortcuts();
  return (
    <div className={`app ${reduceMotion ? 'reduce-motion' : ''}`}>
      {screen === 'menu' && <MainMenu />}
      {screen === 'creator' && <CharacterCreator />}
      {screen === 'game' && <GameScreen />}
      <Toasts />
      <ConfirmModal />
    </div>
  );
}
