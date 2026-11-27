import { Bar } from '../../components/Bar';
import { CharacterPreview } from '../../components/CharacterPreview';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { BODY_TYPES } from '../../data/appearance';
import { MUSCLE_IDS, MUSCLE_LABELS } from '../../data/exercises';
import { getItem } from '../../data/items';
import { useFullGame } from '../../hooks/useGameState';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { NEED_IDS, NEED_LABELS } from '../../systems/needs';
import { muscleXpToNext, xpToNext } from '../../systems/progression';
import type { EquipSlot } from '../../types/game';

const EQUIP_LABELS: Record<EquipSlot, string> = { hands: 'Hände', wrist: 'Handgelenk', feet: 'Füsse' };

/** Charakterprofil: Aussehen, Level, Bedürfnisse, Ausrüstung, Muskelgruppen. */
export function ProfilePanel() {
  const game = useFullGame();
  const reduce = useReducedMotion();
  if (!game) return null;
  const p = game.player;
  const need = xpToNext(p.level);
  const muscleTotal = MUSCLE_IDS.reduce((n, m) => n + game.muscles[m].level, 0);
  return (
    <Panel title="Profil" icon="profile" wide>
      <div className="profile-layout">
        <div className="profile-card">
          <div className="preview-pedestal small-pedestal">
            <CharacterPreview appearance={p.appearance} scale={4} anim="idle" animate={!reduce} />
          </div>
          <h3 className="profile-name">{p.name}</h3>
          <div className="muted small">{BODY_TYPES.find((b) => b.id === p.appearance.bodyType)?.name} · Tag {game.time.day}</div>
          <div className="profile-level">
            <span className="level-badge">
              <small>LV</small>
              {p.level}
            </span>
            <div className="grow">
              <Bar value={p.xp} max={need} color="var(--c-xp)" height={10} />
              <span className="small">
                {p.xp} / {need} XP bis Level {p.level + 1}
              </span>
            </div>
          </div>
          <div className="coin-inline">
            <Icon id="coin" size={18} /> <strong>{p.coins}</strong> Coins
          </div>
          <h4>Ausrüstung</h4>
          <ul className="equip-list">
            {(Object.keys(EQUIP_LABELS) as EquipSlot[]).map((slot) => {
              const id = game.equipment[slot];
              const def = id ? getItem(id) : undefined;
              return (
                <li key={slot}>
                  <span className="muted small">{EQUIP_LABELS[slot]}</span>
                  {def ? (
                    <span>
                      <Icon id={def.icon} size={18} /> {def.name}
                    </span>
                  ) : (
                    <span className="muted">–</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="profile-stats">
          <h3 className="section-title">Bedürfnisse</h3>
          {NEED_IDS.map((id) => (
            <div key={id} className="stat-row">
              <Icon id={id} size={18} />
              <span className="stat-label">{NEED_LABELS[id]}</span>
              <Bar value={game.needs[id]} color={`var(--c-${id})`} height={10} />
              <span className="stat-val">{Math.round(game.needs[id])}</span>
            </div>
          ))}
          <h3 className="section-title">Muskelgruppen</h3>
          {MUSCLE_IDS.map((m) => {
            const pr = game.muscles[m];
            return (
              <div key={m} className="stat-row">
                <Icon id={m === 'legs' || m === 'core' ? 'endurance' : 'strength'} size={18} />
                <span className="stat-label">{MUSCLE_LABELS[m]}</span>
                <Bar value={pr.xp} max={muscleXpToNext(pr.level)} color="var(--tomato)" height={10} />
                <span className="stat-val">Lv {pr.level}</span>
              </div>
            );
          })}
          <p className="muted small">Gesamtentwicklung: {muscleTotal} Stufen über alle Muskelgruppen.</p>
        </div>
      </div>
    </Panel>
  );
}
