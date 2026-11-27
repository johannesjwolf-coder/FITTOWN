import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { EXERCISE_MAP, MUSCLE_LABELS, SKILL_LABELS } from '../../data/exercises';
import { useFullGame } from '../../hooks/useGameState';
import { audio } from '../../services/audioService';
import { useGameStore } from '../../stores/gameStore';
import { useOnlineStore } from '../../stores/onlineStore';
import { createActivity, startActivity } from '../../online/social';
import { ActivityInvite } from '../activity/ActivityPanel';
import { useUiStore } from '../../stores/uiStore';
import { NEED_IDS, NEED_LABELS } from '../../systems/needs';
import { diminishingMultiplier, isLoadUnlocked, setCosts } from '../../systems/training';
import type { MuscleId, SetOutcome } from '../../types/game';

const MINIGAME_HELP: Record<string, string> = {
  timing: 'Ein Marker pendelt über den Balken. Drücke Leertaste (oder tippe), wenn er im grünen Bereich ist – Gold gibt Perfekt-Bonus.',
  rhythm: 'Noten laufen auf die Linie zu. Triff jeden Schlag mit der Leertaste (oder tippe) genau im Takt.',
  endurance: 'Halte die Leertaste (oder den Knopf) gedrückt, um zu beschleunigen. Bleib im grünen Tempobereich und teile deine Puste ein.',
};

const RECORD_LABELS: Record<string, string> = {
  load: 'Höchstes Gewicht',
  reps: 'Mehr Wiederholungen',
  distance: 'Weiteste Strecke',
};

function OutcomeCard({ outcome, unit, repsPerSet, endurance }: { outcome: SetOutcome; unit: string; repsPerSet: number; endurance: boolean }) {
  const r = outcome.result;
  return (
    <div className={`outcome ${outcome.successful ? 'outcome-ok' : 'outcome-fail'}`}>
      <div className="outcome-head">
        <Icon id={outcome.successful ? 'trophy' : 'heart'} size={28} />
        <strong>{r.aborted ? 'Satz abgebrochen' : outcome.successful ? 'Satz geschafft!' : 'Satz nicht geschafft'}</strong>
      </div>
      <div className="outcome-grid">
        {endurance ? (
          <>
            <span>Strecke</span>
            <strong>{Math.round(r.distance ?? 0)} m</strong>
            <span>Im Zielbereich</span>
            <strong>{Math.round((r.zoneRatio ?? 0) * 100)} %</strong>
          </>
        ) : null}
        <span>{endurance ? 'Segmente' : 'Wiederholungen'}</span>
        <strong>
          {r.reps} / {repsPerSet}
        </strong>
        {!endurance && (
          <>
            <span>Perfekt</span>
            <strong>{r.perfect}</strong>
            <span>Fehlversuche</span>
            <strong>{r.misses}</strong>
          </>
        )}
        <span>Erfahrung</span>
        <strong>+{outcome.xp} XP</strong>
        <span>Fähigkeit</span>
        <strong>+{outcome.skillXp}</strong>
      </div>
      {outcome.newRecords.length > 0 && (
        <ul className="outcome-records">
          {outcome.newRecords.map((rec, i) => (
            <li key={i}>
              <Icon id="trophy" size={16} /> Rekord: {RECORD_LABELS[rec.kind] ?? rec.kind} – {rec.value}
              {rec.kind === 'load' ? ` ${unit}` : rec.kind === 'distance' ? ' m' : ''}
            </li>
          ))}
        </ul>
      )}
      {outcome.notes.length > 0 && <p className="muted small">{outcome.notes.join(' · ')}</p>}
    </div>
  );
}

/** Online-Box: verifizierte Wertung des letzten Satzes und gemeinsames Training. */
function TrainOnline({ exerciseId }: { exerciseId: string }) {
  const { status, inRoom, lastVerified, activity, me } = useOnlineStore(
    useShallow((s) => ({ status: s.status, inRoom: Boolean(s.room), lastVerified: s.lastVerified, activity: s.activity, me: s.user?.id ?? '' })),
  );
  const [busy, setBusy] = useState(false);
  if (status !== 'ready') return null;
  const recent = lastVerified && Date.now() - lastVerified.at < 10 * 60_000 ? lastVerified : null;
  const shared = activity && activity.kind === 'training' && (activity.status === 'lobby' || activity.status === 'running') ? activity : null;
  const counts = shared && (!shared.params.exercise_id || shared.params.exercise_id === exerciseId);
  const openActivity = () => useUiStore.getState().openPanel({ id: 'activity', activityId: shared?.id });
  return (
    <div className="train-online">
      <h3>
        <Icon id="friends" size={18} /> Gemeinsam trainieren
      </h3>
      {shared ? (
        <>
          <div>
            {shared.status === 'lobby' ? 'Lobby' : 'Läuft'} · {shared.participants.length} dabei · Team {Math.min(shared.group_progress, shared.group_target)}/{shared.group_target} Sätze
          </div>
          {!counts && <div className="muted small">Diese Übung zählt nicht – gewählt ist {EXERCISE_MAP[shared.params.exercise_id!]?.name ?? 'eine andere Übung'}.</div>}
          {shared.status === 'lobby' && shared.host_id === me && (
            <Button size="sm" variant="primary" icon="star" disabled={busy} onClick={async () => (setBusy(true), await startActivity(), setBusy(false))}>
              Jetzt starten
            </Button>
          )}
          {shared.status === 'lobby' && shared.host_id !== me && <div className="muted small">Wartet auf den Start durch den Gastgeber.</div>}
          <ActivityInvite activity={shared} compact />
          <Button size="sm" variant="ghost" onClick={openActivity}>
            Details
          </Button>
        </>
      ) : inRoom ? (
        <>
          <div className="muted small">Lade Freunde ein – eure Sätze zählen für ein gemeinsames Ziel.</div>
          <Button
            size="sm"
            icon="friends"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const a = await createActivity('training', { exercise_id: exerciseId, target_sets: 4 });
              setBusy(false);
              if (a) useUiStore.getState().toast('Gemeinsames Training erstellt – lade Freunde ein!', 'success', 'friends');
            }}
          >
            Gemeinsam trainieren
          </Button>
        </>
      ) : (
        <div className="muted small">Mit Multiplayer (Konto → Cloud & Multiplayer) kannst du hier zusammen mit Freunden trainieren.</div>
      )}
      {recent && (
        <div className={`verified-line ${recent.verified ? 'verified-ok' : 'verified-no'}`}>
          <Icon id={recent.verified ? 'check' : 'lock'} size={14} />
          {recent.verified
            ? `Letzter Satz verifiziert: +${recent.xp} Ranglisten-XP${recent.seasonPoints ? ` · +${recent.seasonPoints} Saisonpunkte` : ''}`
            : `Letzter Satz nicht gewertet${recent.reason ? ` (${recent.reason})` : ''} – lokal zählt er trotzdem.`}
        </div>
      )}
    </div>
  );
}

/** Trainingsgerät: Last wählen, Sätze im Minigame absolvieren, Ergebnis ansehen. */
export function TrainingPanel({ exerciseId }: { exerciseId: string }) {
  const game = useFullGame();
  const training = useGameStore((s) => s.activeTraining);
  const ex = EXERCISE_MAP[exerciseId];

  useEffect(() => {
    useGameStore.getState().openTraining(exerciseId);
    return () => useGameStore.getState().endTraining();
  }, [exerciseId]);

  if (!game || !ex) return null;
  const loadIndex = training?.exerciseId === exerciseId ? training.loadIndex : 0;
  const costs = setCosts(game, ex);
  const setsToday = game.daily.setsByExercise[ex.id] ?? 0;
  const nextMult = diminishingMultiplier(setsToday + 1);
  const skill = game.skills[ex.skill];
  const stats = game.stats.byExercise[ex.id];
  const endurance = ex.minigame === 'endurance';

  const startSet = () => {
    const store = useGameStore.getState();
    const prep = store.prepareSet();
    const ui = useUiStore.getState();
    if (!prep.ok) {
      ui.toast(prep.error, 'error');
      audio.play('error');
      return;
    }
    const li = store.activeTraining?.loadIndex ?? loadIndex;
    ui.startMinigame(prep.request, (outcome) => {
      const s = useGameStore.getState();
      if (outcome.kind === 'set') s.finishSet(outcome.result);
      else if (outcome.kind === 'aborted') s.finishSet({ exerciseId: ex.id, loadIndex: li, reps: 0, perfect: 0, misses: 0, aborted: true });
    });
  };

  const finish = () => {
    useGameStore.getState().endTraining();
    useUiStore.getState().closePanel();
    audio.play('close');
  };

  return (
    <Panel
      title={ex.name}
      icon={endurance ? 'endurance' : 'dumbbell'}
      wide
      onClose={finish}
      subtitle={
        <span>
          {SKILL_LABELS[ex.skill]} Level {skill.level} · Schwierigkeit {'★'.repeat(ex.difficulty)}
          {'☆'.repeat(5 - ex.difficulty)}
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={finish}>
            Training beenden
          </Button>
          <Button variant="primary" size="lg" icon="dumbbell" onClick={startSet}>
            {training?.setsDone ? 'Nächster Satz' : 'Satz starten'}
          </Button>
        </>
      }
    >
      <div className="training-layout">
        <div className="training-main">
          <p>{ex.description}</p>
          <p className="muted small">{MINIGAME_HELP[ex.minigame]}</p>
          <div className="muscle-tags">
            {Object.entries(ex.muscles).map(([m, share]) => (
              <span key={m} className="tag">
                {MUSCLE_LABELS[m as MuscleId]} {Math.round((share ?? 0) * 100)} %
              </span>
            ))}
          </div>
          <h3>{endurance ? 'Geschwindigkeit' : 'Gewicht'} wählen</h3>
          <div className="load-grid">
            {ex.loads.map((l, i) => {
              const unlocked = isLoadUnlocked(game, ex, i);
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!unlocked}
                  className={`load-btn ${i === loadIndex ? 'load-active' : ''}`}
                  title={unlocked ? `${l.value} ${ex.unit}` : `Ab ${SKILL_LABELS[ex.skill]} Level ${l.requiredLevel}`}
                  onClick={() => {
                    audio.play('click');
                    useGameStore.getState().selectLoad(i);
                  }}
                >
                  <strong>{l.value}</strong>
                  <small>{ex.unit}</small>
                  {!unlocked && (
                    <span className="load-lock">
                      <Icon id="lock" size={12} /> Lv {l.requiredLevel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {training?.lastOutcome && training.exerciseId === ex.id && (
            <OutcomeCard outcome={training.lastOutcome} unit={ex.unit} repsPerSet={ex.repsPerSet} endurance={endurance} />
          )}
        </div>
        <aside className="training-side">
          <h3>Pro Satz</h3>
          <ul className="cost-list">
            <li>
              <Icon id="energy" size={16} /> −{costs.energy} Energie
            </li>
            <li>
              <Icon id="regeneration" size={16} /> −{costs.regeneration} Regeneration
            </li>
            <li>
              <Icon id="satiety" size={16} /> −{costs.satiety} Sättigung
            </li>
            <li>
              <Icon id="clock" size={16} /> {ex.minutesPerSet} Min.
            </li>
          </ul>
          <div className={`today ${nextMult < 1 ? 'today-warn' : ''}`}>
            Heute: <strong>{setsToday}</strong> {setsToday === 1 ? 'Satz' : 'Sätze'}
            {nextMult < 1 ? <span> · nächster Satz nur {Math.round(nextMult * 100)} % XP</span> : <span> · volle XP</span>}
          </div>
          {training && training.setsDone > 0 && (
            <div className="session-sum">
              Diese Einheit: {training.setsDone} {training.setsDone === 1 ? 'Satz' : 'Sätze'} ({training.successfulSets} erfolgreich) · +{training.xpEarned} XP
            </div>
          )}
          <h3>Deine Verfassung</h3>
          <div className="mini-needs">
            {NEED_IDS.map((id) => (
              <div key={id} className="mini-need" title={NEED_LABELS[id]}>
                <Icon id={id} size={16} />
                <Bar value={game.needs[id]} color={`var(--c-${id})`} height={8} label={NEED_LABELS[id]} />
                <span>{Math.round(game.needs[id])}</span>
              </div>
            ))}
          </div>
          {stats && (
            <p className="muted small">
              Bestleistung: {stats.bestLoad ? `${stats.bestLoad} ${ex.unit}` : '–'}
              {endurance && stats.bestDistance ? ` · ${stats.bestDistance} m` : ''} · {stats.totalSets} {stats.totalSets === 1 ? 'Satz' : 'Sätze'} gesamt
            </p>
          )}
          <TrainOnline exerciseId={ex.id} />
        </aside>
      </div>
    </Panel>
  );
}
