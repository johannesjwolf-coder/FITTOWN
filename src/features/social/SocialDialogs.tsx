/**
 * Modale Dialoge: Spieler melden, Freund herausfordern.
 */
import { useState } from 'react';
import { Button } from '../../components/Button';
import * as api from '../../online/api';
import { errorMessage } from '../../online/errors';
import type { FriendChallengeMetric } from '../../online/types';
import { useUiStore } from '../../stores/uiStore';
import { useSocialDialogs } from './dialogs';

const REASONS = [
  { id: 'name', label: 'Unangemessener Name' },
  { id: 'harassment', label: 'Belästigung / Spam' },
  { id: 'cheating', label: 'Schummeln' },
  { id: 'other', label: 'Sonstiges' },
];

export const CHALLENGE_METRICS: { id: FriendChallengeMetric; label: string; hint: string }[] = [
  { id: 'reps', label: 'Meiste Wiederholungen', hint: 'Erfolgreiche Wiederholungen im Zeitraum' },
  { id: 'lap_time', label: 'Schnellste Runde', hint: 'Beste Parkrunde im Zeitraum' },
  { id: 'minigame_score', label: 'Beste Minigame-Wertung', hint: 'Höchste Satzwertung im Zeitraum' },
  { id: 'weekly_points', label: 'Meiste Saisonpunkte', hint: 'Gesammelte Saisonpunkte im Zeitraum' },
];

function ReportDialog() {
  const target = useSocialDialogs((s) => s.report);
  const [reason, setReason] = useState('name');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  if (!target) return null;
  const close = () => {
    useSocialDialogs.getState().set({ report: null });
    setDetails('');
  };
  const send = async () => {
    setBusy(true);
    try {
      await api.reportPlayer(target.id, reason, details.trim().slice(0, 500), { source: 'ui' });
      useUiStore.getState().toast('Danke! Die Meldung wurde an die Moderation übermittelt.', 'success', 'report');
      close();
    } catch (e) {
      useUiStore.getState().toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="window confirm social-dialog" role="dialog" aria-label="Spieler melden">
        <h2 className="window-title">{target.name} melden</h2>
        <div className="choice-list">
          {REASONS.map((r) => (
            <label key={r.id} className={`choice ${reason === r.id ? 'choice-on' : ''}`}>
              <input type="radio" name="reason" checked={reason === r.id} onChange={() => setReason(r.id)} />
              {r.label}
            </label>
          ))}
        </div>
        <textarea className="text-input" rows={3} maxLength={500} placeholder="Optional: Was ist passiert?" value={details} onChange={(e) => setDetails(e.target.value)} />
        <div className="confirm-actions">
          <Button variant="ghost" onClick={close}>
            Abbrechen
          </Button>
          <Button variant="danger" icon="report" disabled={busy} onClick={send}>
            Melden
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChallengeDialog() {
  const target = useSocialDialogs((s) => s.challenge);
  const [metric, setMetric] = useState<FriendChallengeMetric>('reps');
  const [hours, setHours] = useState(48);
  const [busy, setBusy] = useState(false);
  if (!target) return null;
  const close = () => useSocialDialogs.getState().set({ challenge: null });
  const send = async () => {
    setBusy(true);
    try {
      await api.createFriendChallenge(target.id, metric, hours);
      useUiStore.getState().toast(`Herausforderung an ${target.name} gesendet!`, 'success', 'medal');
      close();
    } catch (e) {
      useUiStore.getState().toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="window confirm social-dialog" role="dialog" aria-label="Herausforderung">
        <h2 className="window-title">{target.name} herausfordern</h2>
        <p className="muted small">Nur servergeprüfte Ergebnisse zählen. Wer im Zeitraum besser ist, gewinnt.</p>
        <div className="choice-list">
          {CHALLENGE_METRICS.map((m) => (
            <label key={m.id} className={`choice ${metric === m.id ? 'choice-on' : ''}`}>
              <input type="radio" name="metric" checked={metric === m.id} onChange={() => setMetric(m.id)} />
              <span>
                <strong>{m.label}</strong>
                <small className="muted"> · {m.hint}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="setting-row">
          <span className="setting-label">Dauer</span>
          <div className="segmented">
            {[24, 48, 72, 168].map((h) => (
              <button key={h} type="button" className={hours === h ? 'seg-active' : ''} onClick={() => setHours(h)}>
                {h === 168 ? '1 Woche' : `${h} h`}
              </button>
            ))}
          </div>
        </div>
        <div className="confirm-actions">
          <Button variant="ghost" onClick={close}>
            Abbrechen
          </Button>
          <Button variant="primary" icon="medal" disabled={busy} onClick={send}>
            Herausfordern
          </Button>
        </div>
      </div>
    </div>
  );
}

export function SocialDialogs() {
  return (
    <>
      <ReportDialog />
      <ChallengeDialog />
    </>
  );
}
