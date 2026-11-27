import { useUiStore } from '../stores/uiStore';
import { Button } from './Button';

/** Globale Bestätigungsabfrage (z. B. Kauf, Spielstand löschen). */
export function ConfirmModal() {
  const confirm = useUiStore((s) => s.confirm);
  const close = () => useUiStore.getState().askConfirm(null);
  if (!confirm) return null;
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="window confirm" role="alertdialog" aria-label={confirm.title}>
        <h2 className="window-title">{confirm.title}</h2>
        <p className="confirm-text">{confirm.text}</p>
        <div className="confirm-actions">
          <Button variant="ghost" onClick={close}>
            Abbrechen
          </Button>
          <Button
            variant={confirm.danger ? 'danger' : 'primary'}
            autoFocus
            onClick={() => {
              const fn = confirm.onConfirm;
              close();
              fn();
            }}
          >
            {confirm.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
