import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { EXERCISE_MAP, EXERCISES } from '../../data/exercises';
import { useFullGame } from '../../hooks/useGameState';
import { formatSeconds } from '../../utils/format';
import type { RecordEntry } from '../../types/game';

function recordText(r: RecordEntry): string {
  const ex = EXERCISE_MAP[r.exerciseId];
  const name = ex?.name ?? (r.exerciseId === 'jogging' ? 'Joggen' : r.exerciseId);
  switch (r.kind) {
    case 'load':
      return `${name}: ${r.value} ${ex?.unit ?? 'kg'}`;
    case 'reps':
      return `${name}: ${r.value} Wiederholungen`;
    case 'distance':
      return `${name}: ${r.value} m`;
    case 'lap':
      return `Joggen: Runde in ${r.value.toFixed(1)} s`;
    case 'laps':
      return `Joggen: ${r.value} Runden am Stück`;
  }
}

/** Trainingsstatistiken und persönliche Rekorde. */
export function StatsPanel() {
  const game = useFullGame();
  if (!game) return null;
  const s = game.stats;
  const j = s.jogging;
  return (
    <Panel title="Trainingsstatistik" icon="stats" wide>
      <div className="stat-tiles">
        <div className="stat-tile">
          <span>Einheiten</span>
          <strong>{s.totalSessions}</strong>
        </div>
        <div className="stat-tile">
          <span>Sätze</span>
          <strong>{s.totalSets}</strong>
        </div>
        <div className="stat-tile">
          <span>Wiederholungen</span>
          <strong>{s.totalReps}</strong>
        </div>
        <div className="stat-tile">
          <span>Trainings-XP</span>
          <strong>{s.totalXp}</strong>
        </div>
      </div>
      <h3 className="section-title">
        <Icon id="dumbbell" size={18} /> Übungen
      </h3>
      <div className="table-wrap">
        <table className="stats-table">
          <thead>
            <tr>
              <th>Übung</th>
              <th>Bestwert</th>
              <th>Wdh. @ Best</th>
              <th>Sätze</th>
              <th>Wdh.</th>
              <th>Einheiten</th>
              <th>XP</th>
            </tr>
          </thead>
          <tbody>
            {EXERCISES.map((ex) => {
              const st = s.byExercise[ex.id];
              return (
                <tr key={ex.id}>
                  <td>{ex.name}</td>
                  <td>
                    {st?.bestLoad ? `${st.bestLoad} ${ex.unit}` : '–'}
                    {ex.minigame === 'endurance' && st?.bestDistance ? ` · ${st.bestDistance} m` : ''}
                  </td>
                  <td>{st?.bestRepsAtBestLoad || '–'}</td>
                  <td>{st?.totalSets ?? 0}</td>
                  <td>{st?.totalReps ?? 0}</td>
                  <td>{st?.sessions ?? 0}</td>
                  <td>{st?.xpEarned ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h3 className="section-title">
        <Icon id="shoe" size={18} /> Joggen im Park
      </h3>
      <div className="stat-tiles">
        <div className="stat-tile">
          <span>Runden</span>
          <strong>{j.laps}</strong>
        </div>
        <div className="stat-tile">
          <span>Läufe</span>
          <strong>{j.runs}</strong>
        </div>
        <div className="stat-tile">
          <span>Beste Runde</span>
          <strong>{j.bestLapSeconds ? `${formatSeconds(j.bestLapSeconds)}` : '–'}</strong>
        </div>
        <div className="stat-tile">
          <span>Meiste Runden</span>
          <strong>{j.mostLapsInRun}</strong>
        </div>
        <div className="stat-tile">
          <span>Distanz</span>
          <strong>{(j.distance / 1000).toFixed(1)} km</strong>
        </div>
      </div>
      <h3 className="section-title">
        <Icon id="trophy" size={18} /> Persönliche Rekorde
      </h3>
      {s.records.length ? (
        <ul className="record-list">
          {[...s.records]
            .reverse()
            .slice(0, 12)
            .map((r, i) => (
              <li key={i}>
                <Icon id="trophy" size={16} /> {recordText(r)} <span className="muted small">· Tag {r.day}</span>
              </li>
            ))}
        </ul>
      ) : (
        <p className="muted">Noch keine Rekorde. Ab ins Fitnessstudio!</p>
      )}
    </Panel>
  );
}
