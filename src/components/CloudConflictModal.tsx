import { useState } from 'react';
import { resolveUseCloud, resolveUseLocal } from '../online/cloudSync';
import { useOnlineStore } from '../stores/onlineStore';
import { formatDateTime } from '../features/online/format';
import { Button } from './Button';
import { Icon } from './Icon';

/** Konflikt zwischen lokalem Spielstand und Cloud-Spielstand – der Spieler entscheidet. */
export function CloudConflictModal() {
  const conflict = useOnlineStore((s) => s.cloud.conflict);
  const [busy, setBusy] = useState(false);
  if (!conflict) return null;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop">
      <div className="window confirm cloud-conflict" role="alertdialog" aria-label="Spielstand-Konflikt">
        <h2 className="window-title">
          <Icon id="cloud" size={28} /> Welcher Spielstand?
        </h2>
        <p className="confirm-text">Auf diesem Gerät und in der Cloud liegen unterschiedliche Spielstände. Welchen möchtest du weiterspielen?</p>
        <div className="conflict-grid">
          <div className="conflict-card">
            <strong>Dieses Gerät</strong>
            <span>{conflict.localSummary}</span>
            <span className="muted small">{conflict.localSavedAt ? formatDateTime(conflict.localSavedAt) : 'unbekannt'}</span>
            <Button disabled={busy} icon="save" onClick={() => void run(resolveUseLocal)}>
              Lokal behalten
            </Button>
          </div>
          <div className="conflict-card">
            <strong>Cloud</strong>
            <span>{conflict.cloudSummary}</span>
            <span className="muted small">{formatDateTime(conflict.cloudSavedAt)}</span>
            <Button variant="primary" disabled={busy} icon="cloud" onClick={() => void run(resolveUseCloud)}>
              Cloud laden
            </Button>
          </div>
        </div>
        <p className="muted small">Der nicht gewählte lokale Stand bleibt als Backup erhalten.</p>
      </div>
    </div>
  );
}
