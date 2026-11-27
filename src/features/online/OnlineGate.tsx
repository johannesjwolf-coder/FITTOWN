/**
 * Zeigt Inhalte nur, wenn man online angemeldet ist – sonst eine freundliche Erklärung
 * (Gastmodus bleibt immer vollständig spielbar).
 */
import type { ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { refreshAccount } from '../../online/auth';

export function OnlineNotice({ feature }: { feature: string }) {
  const status = useOnlineStore((s) => s.status);
  const lastError = useOnlineStore((s) => s.lastError);
  const openAccount = () => useUiStore.getState().openPanel({ id: 'account' });
  if (status === 'disabled')
    return (
      <div className="online-notice">
        <Icon id="cloud" size={44} />
        <h3>Online-Funktionen nicht eingerichtet</h3>
        <p>
          Auf dieser Version ist noch kein Online-Server verbunden. {feature} braucht ein Konto – alles andere in FitTown funktioniert im Gastmodus
          vollständig und offline.
        </p>
      </div>
    );
  if (status === 'loading')
    return (
      <div className="online-notice">
        <div className="spinner" aria-label="Lädt" />
        <p>Verbinde mit FitTown Online …</p>
      </div>
    );
  if (status === 'error')
    return (
      <div className="online-notice">
        <Icon id="cloud" size={44} />
        <h3>Keine Verbindung</h3>
        <p>{lastError ?? 'Der Online-Server ist gerade nicht erreichbar.'}</p>
        <Button icon="globe" onClick={() => void refreshAccount()}>
          Erneut versuchen
        </Button>
      </div>
    );
  const text =
    status === 'needs_verification'
      ? 'Bitte bestätige zuerst deine E-Mail-Adresse.'
      : status === 'needs_username'
        ? 'Wähle noch deinen Benutzernamen, dann geht es los.'
        : `Melde dich an oder erstelle ein kostenloses Konto, um ${feature} zu nutzen.`;
  return (
    <div className="online-notice">
      <Icon id="login" size={44} />
      <h3>{feature}</h3>
      <p>{text}</p>
      <Button variant="primary" icon="login" onClick={openAccount}>
        {status === 'signed_out' ? 'Anmelden / Registrieren' : 'Zum Konto'}
      </Button>
      <p className="muted small">Dein Spielstand bleibt erhalten – Gäste spielen ohne Ranglisten und Multiplayer.</p>
    </div>
  );
}

export function OnlineGate({ feature, children }: { feature: string; children: ReactNode }) {
  const ready = useOnlineStore((s) => s.status === 'ready');
  if (!ready) return <OnlineNotice feature={feature} />;
  return <>{children}</>;
}

export function LoadingBlock({ text = 'Lädt …' }: { text?: string }) {
  return (
    <div className="online-loading">
      <div className="spinner" aria-hidden />
      <span>{text}</span>
    </div>
  );
}

export function ErrorBlock({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="online-error">
      <span>⚠ {error}</span>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          Erneut laden
        </Button>
      )}
    </div>
  );
}
