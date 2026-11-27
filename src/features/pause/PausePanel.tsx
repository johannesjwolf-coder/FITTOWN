import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { useGameValue } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { formatClock, weekdayOf } from '../../utils/format';
import { goToMenu } from '../settings/saveActions';

/** Pause-Menü. */
export function PausePanel() {
  const day = useGameValue((g) => g.time.day, 1);
  const minutes = useGameValue((g) => Math.floor(g.time.minutes), 420);
  const name = useGameValue((g) => g.player.name, '');
  const ui = useUiStore.getState;
  return (
    <Panel title="Pause" icon="pause" subtitle={`${name} · Tag ${day}, ${weekdayOf(day)} · ${formatClock(minutes)} Uhr`}>
      <div className="pause-menu">
        <Button variant="primary" size="lg" block icon="heart" onClick={() => ui().closePanel()}>
          Weiterspielen
        </Button>
        <Button
          size="lg"
          block
          icon="save"
          onClick={async () => {
            if (await useGameStore.getState().saveNow()) ui().toast('Spiel gespeichert.', 'success', 'save');
          }}
        >
          Speichern
        </Button>
        <Button size="lg" block icon="settings" onClick={() => ui().openPanel({ id: 'settings' })}>
          Einstellungen
        </Button>
        <Button size="lg" block icon="quest" onClick={() => ui().openPanel({ id: 'help' })}>
          Steuerung & Hilfe
        </Button>
        <Button size="lg" block variant="ghost" icon="home" onClick={() => void goToMenu()}>
          Speichern & Hauptmenü
        </Button>
      </div>
    </Panel>
  );
}
