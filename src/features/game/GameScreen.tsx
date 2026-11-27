import { useEffect } from 'react';
import { DialogBox } from '../../components/DialogBox';
import { GameCanvas } from '../../components/GameCanvas';
import { TouchControls } from '../../components/TouchControls';
import { useShowTouchControls } from '../../hooks/useTouchControls';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { Hud, InteractionPrompt } from '../hud/Hud';
import { LevelUpOverlay } from '../overlays/LevelUpOverlay';
import { SleepSummary } from '../overlays/SleepSummary';
import { Tutorial } from '../overlays/Tutorial';
import { PanelHost } from './PanelHost';
import { Minimap } from '../map/Minimap';

/** Spielbildschirm: Phaser-Welt + UI-Overlays. */
export function GameScreen() {
  const hasGame = useGameStore((s) => s.game !== null);
  const minigame = useUiStore((s) => Boolean(s.minigame));
  const blocking = useUiStore((s) => Boolean(s.panel || s.dialog || s.levelUp || s.sleepSummary || s.tutorialOpen));
  const touch = useShowTouchControls();

  useEffect(() => {
    const g = useGameStore.getState().game;
    if (g && !g.flags.tutorialDone) useUiStore.getState().setTutorial(true);
  }, []);

  if (!hasGame) return null;
  return (
    <div className={`screen game-screen ${touch ? 'has-touch' : ''}`}>
      <GameCanvas />
      <div className="ui-layer">
        {!minigame && <Hud />}
        {!minigame && <Minimap />}
        {!minigame && !blocking && <InteractionPrompt touch={touch} />}
        {!minigame && !blocking && touch && <TouchControls />}
        <PanelHost />
        {!minigame && <DialogBox />}
        <LevelUpOverlay />
        <SleepSummary />
        <Tutorial />
      </div>
    </div>
  );
}
