import { Button } from '../../components/Button';
import { EffectList } from '../../components/EffectList';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { ACTIVITY_CONFIG } from '../../config/balancing';
import { useGameValue } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { canSleepNow } from '../../systems/time';
import { formatClock } from '../../utils/format';

/** Bett: Schlafen bis zum Morgen oder Nickerchen. */
export function BedPanel() {
  const minutes = useGameValue((g) => Math.floor(g.time.minutes), 420);
  const canSleep = canSleepNow(minutes);
  const close = () => useUiStore.getState().closePanel();
  return (
    <Panel title="Bett" icon="moon" subtitle={`Es ist ${formatClock(minutes)} Uhr`}>
      <div className="bed-options">
        <button
          type="button"
          className="option-card"
          disabled={!canSleep}
          onClick={() => {
            close();
            useGameStore.getState().sleep();
          }}
        >
          <Icon id="moon" size={40} />
          <div>
            <strong>Schlafen bis 07:00</strong>
            <p className="small">
              {canSleep
                ? 'Beendet den Tag, füllt Energie und Regeneration auf und speichert das Spiel.'
                : 'Ab 18:00 Uhr kannst du schlafen gehen. Vorher hilft ein Nickerchen.'}
            </p>
          </div>
        </button>
        <button
          type="button"
          className="option-card"
          onClick={() => {
            close();
            useGameStore.getState().nap();
          }}
        >
          <Icon id="sun" size={40} />
          <div>
            <strong>Nickerchen (2 Std.)</strong>
            <EffectList effects={ACTIVITY_CONFIG.nap.effects} minutes={ACTIVITY_CONFIG.nap.minutes} />
          </div>
        </button>
        <Button variant="ghost" block onClick={close}>
          Doch nicht
        </Button>
      </div>
    </Panel>
  );
}
