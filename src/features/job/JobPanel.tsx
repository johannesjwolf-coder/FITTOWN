import { useState } from 'react';
import { Button } from '../../components/Button';
import { EffectList } from '../../components/EffectList';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { JOB_CONFIG } from '../../config/balancing';
import { useFullGame } from '../../hooks/useGameState';
import { audio } from '../../services/audioService';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { canStartShift, shiftPay } from '../../systems/jobs';
import { formatClock, formatDuration } from '../../utils/format';

const SHIFT = JOB_CONFIG.shelfShift;

/** Supermarkt-Job: Regale einräumen (Sortier-Minigame). */
export function JobPanel() {
  const game = useFullGame();
  const [last, setLast] = useState<{ correct: number; total: number; pay: number } | null>(null);
  if (!game) return null;
  const check = canStartShift(game);
  const left = Math.max(0, SHIFT.maxPerDay - game.daily.shiftsDone);

  const start = () => {
    const ui = useUiStore.getState();
    const c = canStartShift(useGameStore.getState().game!);
    if (!c.ok) {
      ui.toast(c.error, 'error');
      audio.play('error');
      return;
    }
    const intensity = Math.min(0.9, 0.3 + 0.05 * game.daily.shiftsDone + 0.02 * (game.player.level - 1));
    ui.startMinigame({ type: 'sorting', intensity, reps: SHIFT.items }, (outcome) => {
      if (outcome.kind !== 'sorting') return;
      const { correct, total } = outcome.result;
      if (useGameStore.getState().finishShift(correct, total)) setLast({ correct, total, pay: shiftPay(correct, total) });
    });
  };

  return (
    <Panel title={SHIFT.name} icon="cart" subtitle="Aushilfe im Supermarkt bei Theo">
      <div className="job">
        <p>
          Sortiere die Lieferung in die richtigen Regale: <strong>Kühlregal</strong> (links) oder <strong>Trockenregal</strong> (rechts). Je mehr
          richtig, desto mehr Lohn.
        </p>
        <ul className="info-list">
          <li>
            <Icon id="coin" size={16} /> Lohn: {Math.round(SHIFT.basePay * 0.5)}–{SHIFT.basePay} Grundlohn + {SHIFT.payPerCorrect} pro richtigem Artikel, +
            {SHIFT.perfectBonus} Bonus bei fehlerfreier Schicht (max. {shiftPay(SHIFT.items, SHIFT.items)} Coins)
          </li>
          <li>
            <Icon id="clock" size={16} /> Dauer: {formatDuration(SHIFT.minutes)} · geöffnet {formatClock(SHIFT.openFrom)}–{formatClock(SHIFT.openUntil)} Uhr
          </li>
          <li>
            <Icon id="calendar" size={16} /> Heute noch {left} von {SHIFT.maxPerDay} Schichten möglich
          </li>
          <li>
            <Icon id="xp" size={16} /> +{SHIFT.xp} XP
          </li>
        </ul>
        <EffectList effects={SHIFT.effects} />
        {last && (
          <div className="outcome outcome-ok">
            <div className="outcome-head">
              <Icon id="coin" size={24} />
              <strong>
                Letzte Schicht: {last.correct}/{last.total} richtig · +{last.pay} Coins
              </strong>
            </div>
          </div>
        )}
        {!check.ok && <p className="warn-note">{check.error}</p>}
        <Button variant="primary" size="lg" block icon="cart" disabled={!check.ok} onClick={start}>
          Schicht beginnen
        </Button>
      </div>
    </Panel>
  );
}
