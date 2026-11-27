import { CAREER_TIER_MAP, type CareerTierId } from '../data/career';
import { useUiStore } from '../stores/uiStore';
import { Button } from './Button';
import { Icon } from './Icon';

/** Grosse Feier beim Aufstieg in eine neue Karrierestufe. */
export function RankUpOverlay() {
  const rankUp = useUiStore((s) => s.rankUp);
  if (!rankUp) return null;
  const tier = CAREER_TIER_MAP[rankUp.tier as CareerTierId];
  if (!tier) return null;
  const close = () => useUiStore.getState().showRankUp(null);
  return (
    <div className="modal-backdrop rankup-backdrop" style={{ ['--tier' as string]: tier.color }}>
      <div className="window levelup rankup" role="alertdialog" aria-label={`Neuer Rang ${tier.name}`}>
        <div className="sparkles" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} style={{ ['--i' as string]: i }} />
          ))}
        </div>
        <div className="rankup-badge rank-shine">
          <Icon id={tier.badgeIcon} size={96} />
        </div>
        <div className="levelup-title rankup-title" style={{ color: tier.color }}>
          {tier.name.toUpperCase()}!
        </div>
        <div className="levelup-level">Road to Legend: neue Karrierestufe erreicht</div>
        <ul className="levelup-rewards">
          {tier.perks.map((p) => (
            <li key={p}>
              <Icon id="star" size={16} /> {p}
            </li>
          ))}
        </ul>
        <div className="button-row center">
          <Button
            onClick={() => {
              close();
              useUiStore.getState().openPanel({ id: 'career' });
            }}
          >
            Karriere ansehen
          </Button>
          <Button variant="primary" autoFocus onClick={close}>
            Weiter
          </Button>
        </div>
      </div>
    </div>
  );
}
