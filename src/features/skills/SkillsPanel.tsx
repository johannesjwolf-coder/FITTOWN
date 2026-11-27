import { Bar } from '../../components/Bar';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { EXERCISES, SKILL_IDS, SKILL_LABELS } from '../../data/exercises';
import { RECIPES } from '../../data/recipes';
import { useFullGame } from '../../hooks/useGameState';
import { cookingMultiplier, skillXpToNext } from '../../systems/progression';
import type { GameState, SkillId } from '../../types/game';

const DESCRIPTIONS: Record<SkillId, string> = {
  strength: 'Steigt durch Bankdrücken, Bizepscurls und Latzug. Schaltet schwerere Gewichte frei.',
  endurance: 'Steigt durch Laufband und Joggen. Schaltet höhere Laufband-Stufen frei und gibt mehr Puste.',
  mobility: 'Steigt durch Dehnen und Joggen. Wird im kommenden Skilltree wichtig.',
  cooking: 'Steigt durch Kochen. Mahlzeiten wirken stärker und neue Rezepte werden freigeschaltet.',
};

const FUTURE_BRANCHES = [
  { icon: 'strength', name: 'Krafttraining', text: 'Effizienteres Training, neue Gewichte' },
  { icon: 'endurance', name: 'Ausdauer', text: 'Verbesserte Ausdauer, neue Sportarten' },
  { icon: 'cooking', name: 'Ernährung & Kochen', text: 'Neue Rezepte, bessere Mahlzeiten' },
  { icon: 'regeneration', name: 'Regeneration', text: 'Schnellere Erholung, besserer Schlaf' },
  { icon: 'coin', name: 'Alltag & Wirtschaft', text: 'Bessere Jobs, Rabatte' },
];

function nextUnlocks(game: GameState, skill: SkillId): string[] {
  const lvl = game.skills[skill].level;
  if (skill === 'cooking')
    return [
      ...RECIPES.filter((r) => r.requiredCookingLevel > lvl).map((r) => `Lv ${r.requiredCookingLevel}: Rezept „${r.name}“`),
      `Mahlzeiten-Effekte aktuell ×${cookingMultiplier(game).toFixed(2)} (+5 % pro Level)`,
    ];
  const out: string[] = [];
  for (const ex of EXERCISES.filter((e) => e.skill === skill)) {
    const next = ex.loads.find((l) => l.requiredLevel > lvl);
    if (next) out.push(`Lv ${next.requiredLevel}: ${ex.name} ${next.value} ${ex.unit}`);
  }
  if (skill === 'mobility') out.push('Weitere Vorteile folgen mit dem Skilltree.');
  return out.length ? out : ['Alle Lasten freigeschaltet – stark!'];
}

/** Fähigkeiten & Vorschau auf den Skilltree. */
export function SkillsPanel() {
  const game = useFullGame();
  if (!game) return null;
  return (
    <Panel title="Fähigkeiten" icon="skills" wide>
      <div className="skill-grid">
        {SKILL_IDS.map((id) => {
          const p = game.skills[id];
          const need = skillXpToNext(p.level);
          return (
            <div key={id} className="skill-card">
              <div className="skill-head">
                <Icon id={id} size={32} />
                <div className="grow">
                  <strong>{SKILL_LABELS[id]}</strong>
                  <div className="small muted">Level {p.level} / 20</div>
                </div>
                <span className="level-badge small-badge">{p.level}</span>
              </div>
              <Bar value={p.xp} max={need} color="var(--c-xp)" height={10} />
              <div className="small muted">
                {p.xp} / {need} XP
              </div>
              <p className="small">{DESCRIPTIONS[id]}</p>
              <ul className="unlock-list">
                {nextUnlocks(game, id)
                  .slice(0, 3)
                  .map((t) => (
                    <li key={t}>
                      <Icon id="lock" size={12} /> {t}
                    </li>
                  ))}
              </ul>
            </div>
          );
        })}
      </div>
      <h3 className="section-title">
        <Icon id="star" size={18} /> Skilltree – bald verfügbar
      </h3>
      <div className="skilltree-preview">
        {FUTURE_BRANCHES.map((b) => (
          <div key={b.name} className="branch locked">
            <Icon id={b.icon} size={28} />
            <strong>{b.name}</strong>
            <span className="small">{b.text}</span>
            <span className="tag">In Planung</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
