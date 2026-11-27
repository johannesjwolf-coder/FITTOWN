import type { NeedId, NeedsDelta } from '../types/game';
import { NEED_IDS, NEED_LABELS } from '../systems/needs';
import { formatSigned } from '../utils/format';
import { Icon } from './Icon';

/** Kompakte Darstellung von Bedürfnis-Veränderungen (+15 Sättigung …). */
export function EffectList({ effects, minutes }: { effects: NeedsDelta; minutes?: number }) {
  const entries = NEED_IDS.filter((id) => effects[id]).map((id) => [id, effects[id] ?? 0] as [NeedId, number]);
  return (
    <ul className="effects">
      {entries.map(([id, v]) => (
        <li key={id} className={v > 0 ? 'eff-pos' : 'eff-neg'} title={NEED_LABELS[id]}>
          <Icon id={id} size={16} />
          {formatSigned(v)} <span className="eff-label">{NEED_LABELS[id]}</span>
        </li>
      ))}
      {minutes ? (
        <li className="eff-time">
          <Icon id="clock" size={16} />
          {minutes} Min.
        </li>
      ) : null}
    </ul>
  );
}
