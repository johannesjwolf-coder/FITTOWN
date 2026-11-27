/**
 * Gemeinsame Aktivitäten: zusammen trainieren, joggen oder ein Wettrennen laufen. Lobby → Start → gemeinsamer
 * Fortschritt (servergeprüft) → Team-Belohnung.
 */
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { PlayerCard } from '../../components/PlayerCard';
import { EXERCISES, EXERCISE_MAP } from '../../data/exercises';
import * as api from '../../online/api';
import { claimActivityReward, createActivity, joinActivity, leaveActivity, startActivity } from '../../online/social';
import type { ActivityKind, ActivityParticipant, SharedActivity } from '../../online/types';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { displayName, formatDuration } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { runAction, useRemote } from '../online/useRemote';

export const ACTIVITY_INFO: Record<ActivityKind, { icon: string; label: string; text: string }> = {
  training: { icon: 'dumbbell', label: 'Gemeinsam trainieren', text: 'Sammelt zusammen erfolgreiche Sätze an den Geräten im Fitnessstudio.' },
  jogging: { icon: 'shoe', label: 'Zusammen joggen', text: 'Lauft gemeinsam Runden im Park – jede gewertete Runde zählt fürs Team.' },
  race: { icon: 'flag', label: 'Wettrennen', text: 'Wer läuft die schnellste Parkrunde? Freundschaftlich und fair.' },
};
const STATUS_TEXT: Record<SharedActivity['status'], string> = { lobby: 'Wartet auf Start', running: 'Läuft', finished: 'Beendet', cancelled: 'Abgebrochen' };

function progressText(a: SharedActivity, p: ActivityParticipant): string {
  if (a.kind === 'training') return `${p.progress.successful_sets}/${a.params.target_sets ?? 4} Sätze · ${p.progress.reps} Wdh.`;
  if (a.kind === 'race') return p.progress.best_lap != null ? `Beste Runde ${p.progress.best_lap.toFixed(1)} s` : 'Noch keine Runde';
  return `${p.progress.laps}/${a.params.target_laps ?? 3} Runden${p.progress.best_lap != null ? ` · Beste ${p.progress.best_lap.toFixed(1)} s` : ''}`;
}

/** Online-Freunde in derselben Welt (bzw. online) zur Aktivität einladen. */
export function ActivityInvite({ activity, compact }: { activity: SharedActivity; compact?: boolean }) {
  const friends = useOnlineStore(useShallow((s) => (s.social?.friends ?? []).filter((f) => f.presence?.online)));
  const [sent, setSent] = useState<string[]>([]);
  const inIt = new Set(activity.participants.map((p) => p.player.id));
  const list = friends.filter((f) => !inIt.has(f.id));
  if (!list.length)
    return compact ? null : (
      <p className="muted small">
        Gerade ist kein Freund online. Tippe in der Welt auf andere Spieler, um sie einzuladen.
      </p>
    );
  return (
    <div className="invite-chips">
      {list.slice(0, compact ? 4 : 12).map((f) => (
        <button
          key={f.id}
          type="button"
          className="chip"
          disabled={sent.includes(f.id)}
          onClick={async () => {
            if ((await runAction(() => api.sendInvitation(f.id, activity.kind, { activity_id: activity.id }), `${displayName(f)} eingeladen.`)) !== null) setSent((s) => [...s, f.id]);
          }}
        >
          <Icon id="friend_add" size={14} /> {displayName(f)}
          {sent.includes(f.id) ? ' ✓' : ''}
        </button>
      ))}
    </div>
  );
}

function ActivityView({ a, joined }: { a: SharedActivity; joined: boolean }) {
  const me = useOnlineStore((s) => s.user?.id ?? '');
  const [busy, setBusy] = useState(false);
  const info = ACTIVITY_INFO[a.kind];
  const host = a.participants.find((p) => p.player.id === a.host_id);
  const mine = a.participants.find((p) => p.player.id === me);
  const isHost = a.host_id === me;
  const open = a.status === 'lobby' || a.status === 'running';
  const max = a.params.max_participants ?? 6;
  const exercise = a.params.exercise_id ? EXERCISE_MAP[a.params.exercise_id] : null;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const unit = a.kind === 'training' ? 'Sätze' : a.kind === 'race' ? 'Läufer im Ziel' : 'Runden';
  return (
    <>
      <div className="activity-hero">
        <Icon id={info.icon} size={56} />
        <div className="activity-hero-info">
          <div className="career-tier-name">{info.label}</div>
          <div className="hero-chips">
            <span className={`status status-${a.status === 'running' ? 'active' : a.status === 'finished' ? 'completed' : 'claimed'}`}>{STATUS_TEXT[a.status]}</span>
            <span className="tag">
              {a.participants.length}/{max} dabei
            </span>
            {exercise && <span className="tag">{exercise.name}</span>}
            {a.kind === 'training' && !exercise && <span className="tag">Beliebige Übung</span>}
          </div>
          <div className="small">
            Gastgeber: <strong>{host ? displayName(host.player) : '–'}</strong>
            {a.status === 'running' && a.ends_at ? ` · endet in ${formatDuration(new Date(a.ends_at).getTime() - Date.now())}` : ''}
          </div>
        </div>
      </div>
      <p className="small">{info.text}</p>

      <div className="activity-progress">
        <div className="objective">
          <span className="small">
            Team: {Math.min(a.group_progress, a.group_target)}/{a.group_target} {unit}
          </span>
          <Bar value={a.group_progress} max={Math.max(1, a.group_target)} color={a.group_progress >= a.group_target ? 'var(--mint)' : 'var(--sky)'} height={12} />
        </div>
      </div>

      {a.status === 'lobby' && (
        <p className="small locked-note">
          <Icon id="clock" size={16} /> {isHost ? 'Lade Freunde ein und starte, sobald alle da sind.' : 'Warte, bis der Gastgeber startet.'} Erst nach dem Start zählen eure Leistungen.
        </p>
      )}
      {a.status === 'running' && joined && (
        <p className="small form-ok">
          {a.kind === 'training'
            ? `Los geht's! Trainiere im Fitnessstudio${exercise ? ` an „${exercise.name}“` : ''} – jeder servergeprüfte Satz zählt automatisch.`
            : 'Los geht’s! Lauf im Park über die Startlinie – jede gewertete Runde zählt automatisch.'}
        </p>
      )}

      <h3 className="section-title">Teilnehmende</h3>
      <ul className="player-list">
        {a.participants.map((p) => (
          <PlayerCard
            key={p.player.id}
            player={p.player}
            highlight={p.player.id === me}
            showPresence={false}
            sub={
              <span className="small">
                {p.player.id === a.host_id && <span className="role-tag role-owner">Gastgeber</span>} {progressText(a, p)}
              </span>
            }
            actions={p.completed ? <span className="tag tag-friend">✓ Geschafft</span> : undefined}
          />
        ))}
      </ul>

      {joined && open && (
        <>
          <h3 className="section-title">Freunde einladen</h3>
          <ActivityInvite activity={a} />
        </>
      )}

      <div className="button-row">
        {!joined && open && (
          <Button variant="primary" icon="friends" disabled={busy || a.participants.length >= max} onClick={() => void run(() => joinActivity(a.id))}>
            {a.participants.length >= max ? 'Voll' : 'Mitmachen'}
          </Button>
        )}
        {joined && isHost && a.status === 'lobby' && (
          <Button variant="primary" icon="star" disabled={busy} onClick={() => void run(startActivity)}>
            Jetzt starten
          </Button>
        )}
        {joined && a.status === 'finished' && mine && !mine.reward_claimed && (mine.completed || a.group_progress >= a.group_target) && (
          <Button variant="primary" icon="trophy" disabled={busy} onClick={() => void run(claimActivityReward)}>
            Team-Belohnung abholen
          </Button>
        )}
        {joined && open && (
          <Button
            variant="ghost"
            icon="logout"
            disabled={busy}
            onClick={() =>
              useUiStore.getState().askConfirm({
                title: 'Aktivität verlassen?',
                text: isHost && a.status === 'lobby' ? 'Als Gastgeber beendest du damit die Lobby.' : 'Dein bisheriger Fortschritt bleibt fürs Team erhalten.',
                confirmLabel: 'Verlassen',
                onConfirm: () => void leaveActivity(),
              })
            }
          >
            Verlassen
          </Button>
        )}
        {joined && !open && (
          <Button icon="check" disabled={busy} onClick={() => void run(leaveActivity)}>
            Abschliessen
          </Button>
        )}
      </div>
    </>
  );
}

function CreateActivity() {
  const inRoom = useOnlineStore((s) => Boolean(s.room));
  const [kind, setKind] = useState<ActivityKind>('training');
  const [exercise, setExercise] = useState<string>('');
  const [sets, setSets] = useState(4);
  const [laps, setLaps] = useState(3);
  const [max, setMax] = useState(4);
  const [busy, setBusy] = useState(false);
  if (!inRoom)
    return (
      <div className="online-notice">
        <Icon id="globe" size={44} />
        <h3>Keine Online-Welt</h3>
        <p>Gemeinsame Aktivitäten gibt es, sobald du mit Multiplayer in einer Online-Welt bist. Multiplayer schaltest du im Konto ein.</p>
        <Button icon="globe" onClick={() => useUiStore.getState().openPanel({ id: 'account', tab: 'cloud' })}>
          Zu den Online-Einstellungen
        </Button>
      </div>
    );
  return (
    <>
      <p className="small">Starte eine Aktivität und lade Freunde oder Spieler aus deiner Welt ein. Fortschritt wird vom Server geprüft – fair für alle.</p>
      <div className="kind-grid" role="radiogroup" aria-label="Art der Aktivität">
        {(Object.keys(ACTIVITY_INFO) as ActivityKind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={`kind-card ${kind === k ? 'kind-card-on' : ''}`} onClick={() => setKind(k)}>
            <Icon id={ACTIVITY_INFO[k].icon} size={36} />
            <strong>{ACTIVITY_INFO[k].label}</strong>
            <span className="muted small">{ACTIVITY_INFO[k].text}</span>
          </button>
        ))}
      </div>
      {kind === 'training' && (
        <>
          <div className="setting-row">
            <span className="setting-label">Übung</span>
            <div className="chips-row">
              <button type="button" className={`chip ${exercise === '' ? 'chip-active' : ''}`} onClick={() => setExercise('')}>
                Beliebig
              </button>
              {EXERCISES.map((e) => (
                <button key={e.id} type="button" className={`chip ${exercise === e.id ? 'chip-active' : ''}`} onClick={() => setExercise(e.id)}>
                  {e.name}
                </button>
              ))}
            </div>
          </div>
          <div className="setting-row">
            <span className="setting-label">Sätze pro Person</span>
            <div className="segmented" role="radiogroup" aria-label="Sätze pro Person">
              {[2, 3, 4, 6].map((n) => (
                <button key={n} type="button" className={sets === n ? 'seg-active' : ''} onClick={() => setSets(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      {kind === 'jogging' && (
        <div className="setting-row">
          <span className="setting-label">Runden pro Person</span>
          <div className="segmented" role="radiogroup" aria-label="Runden pro Person">
            {[1, 2, 3, 5].map((n) => (
              <button key={n} type="button" className={laps === n ? 'seg-active' : ''} onClick={() => setLaps(n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="setting-row">
        <span className="setting-label">Max. Teilnehmende</span>
        <div className="segmented" role="radiogroup" aria-label="Maximale Teilnehmende">
          {[2, 4, 6].map((n) => (
            <button key={n} type="button" className={max === n ? 'seg-active' : ''} onClick={() => setMax(n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="button-row">
        <Button
          variant="primary"
          icon={ACTIVITY_INFO[kind].icon}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const params: SharedActivity['params'] =
              kind === 'training' ? { target_sets: sets, max_participants: max, ...(exercise ? { exercise_id: exercise } : {}) } : kind === 'jogging' ? { target_laps: laps, max_participants: max } : { max_participants: max };
            const a = await createActivity(kind, params);
            setBusy(false);
            if (a) useUiStore.getState().toast('Aktivität erstellt – lade jetzt Mitspieler ein!', 'success', 'friends');
          }}
        >
          Aktivität erstellen
        </Button>
      </div>
    </>
  );
}

function Content({ activityId }: { activityId?: string }) {
  const mine = useOnlineStore((s) => s.activity);
  const id = activityId ?? mine?.id ?? null;
  const isMine = Boolean(mine && id && mine.id === id);
  const remote = useRemote(() => api.getActivity(id!), [id], Boolean(id && !isMine));
  if (!id) return <CreateActivity />;
  if (isMine && mine) return <ActivityView a={mine} joined />;
  if (remote.loading && !remote.data) return <LoadingBlock />;
  if (remote.error || !remote.data) return <ErrorBlock error={remote.error ?? 'Aktivität nicht gefunden.'} onRetry={() => void remote.reload()} />;
  return <ActivityView a={remote.data} joined={false} />;
}

export function ActivityPanel({ activityId }: { activityId?: string }) {
  return (
    <Panel title="Gemeinsame Aktivität" icon="friends" wide subtitle="Zusammen macht Training mehr Spass">
      <OnlineGate feature="Gemeinsame Aktivitäten">
        <Content activityId={activityId} />
      </OnlineGate>
    </Panel>
  );
}
