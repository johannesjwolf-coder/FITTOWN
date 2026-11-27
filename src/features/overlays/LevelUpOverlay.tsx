import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useUiStore } from '../../stores/uiStore';

/** Feierliche Level-up-Anzeige mit Belohnungen. */
export function LevelUpOverlay() {
  const levelUp = useUiStore((s) => s.levelUp);
  if (!levelUp) return null;
  const texts = levelUp.rewards.flatMap((r) => r.text);
  return (
    <div className="modal-backdrop levelup-backdrop">
      <div className="window levelup" role="alertdialog" aria-label="Level up">
        <div className="sparkles" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} style={{ ['--i' as string]: i }} />
          ))}
        </div>
        <Icon id="star" size={64} className="levelup-star" />
        <div className="levelup-title">LEVEL UP!</div>
        <div className="levelup-level">
          Du bist jetzt <strong>Level {levelUp.level}</strong>
        </div>
        <ul className="levelup-rewards">
          {texts.map((t, i) => (
            <li key={i}>
              <Icon id={t.includes('Coins') ? 'coin' : t.includes('Wohlbefinden') ? 'wellbeing' : 'star'} size={18} /> {t}
            </li>
          ))}
        </ul>
        <Button variant="primary" size="lg" autoFocus onClick={() => useUiStore.getState().closeLevelUp()}>
          Weiter
        </Button>
      </div>
    </div>
  );
}
