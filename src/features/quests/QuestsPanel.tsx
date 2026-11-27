import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { DAILY_QUEST_MAP, QUESTS } from '../../data/quests';
import { useFullGame } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { describeReward, objectiveTarget } from '../../systems/quests';
import type { QuestStatus } from '../../types/game';

const STATUS_LABEL: Record<QuestStatus, string> = {
  locked: 'Gesperrt',
  active: 'Aktiv',
  completed: 'Erfüllt',
  claimed: 'Abgeschlossen',
};

const ORDER: Record<QuestStatus, number> = { completed: 0, active: 1, locked: 2, claimed: 3 };

/** Questbuch mit Hauptquests und Tagesaufgaben. */
export function QuestsPanel() {
  const game = useFullGame();
  if (!game) return null;
  const quests = [...QUESTS].sort((a, b) => ORDER[game.quests[a.id]?.status ?? 'locked'] - ORDER[game.quests[b.id]?.status ?? 'locked']);
  return (
    <Panel title="Questbuch" icon="quest" wide>
      <section>
        <h3 className="section-title">
          <Icon id="calendar" size={18} /> Tagesaufgaben · Tag {game.dailyQuests.day}
        </h3>
        <ul className="quest-list">
          {game.dailyQuests.quests.map((dq, i) => {
            const t = DAILY_QUEST_MAP[dq.templateId];
            if (!t) return null;
            return (
              <li key={dq.templateId} className={`quest quest-${dq.status}`}>
                <div className="quest-head">
                  <strong>{t.title}</strong>
                  <span className={`status status-${dq.status}`}>{STATUS_LABEL[dq.status]}</span>
                </div>
                <div className="objective">
                  <span>{t.objective.label}</span>
                  <Bar value={dq.progress} max={t.objective.count} color="var(--c-xp)" height={8} />
                  <span className="obj-count">
                    {Math.min(dq.progress, t.objective.count)}/{t.objective.count}
                  </span>
                </div>
                <div className="quest-foot">
                  <span className="reward">
                    <Icon id="coin" size={14} /> {describeReward(t.reward)}
                  </span>
                  {dq.status === 'completed' && (
                    <Button variant="success" size="sm" icon="check" onClick={() => useGameStore.getState().claimDaily(i)}>
                      Belohnung abholen
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="muted small">Neue Tagesaufgaben gibt es jeden Morgen nach dem Aufwachen.</p>
      </section>
      <section>
        <h3 className="section-title">
          <Icon id="quest" size={18} /> Quests
        </h3>
        <ul className="quest-list">
          {quests.map((q) => {
            const st = game.quests[q.id] ?? { status: 'locked' as const, progress: [] };
            return (
              <li key={q.id} className={`quest quest-${st.status}`}>
                <div className="quest-head">
                  <strong>
                    {st.status === 'locked' && <Icon id="lock" size={14} />} {q.title}
                  </strong>
                  <span className={`status status-${st.status}`}>{STATUS_LABEL[st.status]}</span>
                </div>
                <p className="small">{st.status === 'locked' ? 'Schliesse zuerst andere Quests ab.' : q.description}</p>
                {st.status !== 'locked' &&
                  q.objectives.map((o, i) => {
                    const target = objectiveTarget(o);
                    const val = Math.min(target, st.status === 'claimed' ? target : (st.progress[i] ?? 0));
                    return (
                      <div className="objective" key={i}>
                        <span>{o.label}</span>
                        <Bar value={val} max={target} color="var(--c-xp)" height={8} />
                        <span className="obj-count">
                          {val}/{target}
                        </span>
                      </div>
                    );
                  })}
                <div className="quest-foot">
                  <span className="reward">
                    <Icon id="star" size={14} /> {describeReward(q.reward)}
                  </span>
                  {st.status === 'completed' && (
                    <Button variant="success" size="sm" icon="check" onClick={() => useGameStore.getState().claimQuest(q.id)}>
                      Belohnung abholen
                    </Button>
                  )}
                  {st.status === 'claimed' && <Icon id="check" size={18} />}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </Panel>
  );
}
