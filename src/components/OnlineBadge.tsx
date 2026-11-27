import { useShallow } from 'zustand/react/shallow';
import { useOnlineStore } from '../stores/onlineStore';
import { useUiStore } from '../stores/uiStore';
import { audio } from '../services/audioService';

/** Kompakte Online-Anzeige im HUD: Verbindung, Instanz und Spielerzahl. */
export function OnlineBadge() {
  const { status, connection, room, players, enabled } = useOnlineStore(
    useShallow((s) => ({ status: s.status, connection: s.connection, room: s.room, players: Object.keys(s.players).length, enabled: s.multiplayerEnabled })),
  );
  if (status === 'disabled') return null;
  const ui = useUiStore.getState;
  if (status !== 'ready') {
    return (
      <button type="button" className="online-badge" onClick={() => (audio.play('click'), ui().openPanel({ id: 'account' }))} title="Online-Konto">
        <span className="ob-dot ob-off" />
        <span className="ob-text">{status === 'loading' ? 'Verbinde…' : 'Gast'}</span>
      </button>
    );
  }
  const state = !enabled ? 'off' : connection === 'online' ? 'on' : connection === 'offline' ? 'off' : 'wait';
  const label = !enabled
    ? 'Multiplayer aus'
    : connection === 'online' && room
      ? `Welt ${room.instanceNo} · ${players + 1}/${room.capacity}`
      : connection === 'reconnecting'
        ? 'Verbinde neu…'
        : connection === 'connecting'
          ? 'Verbinde…'
          : 'Offline';
  return (
    <button
      type="button"
      className="online-badge"
      title={connection === 'online' ? `${players} andere Spieler in deiner Welt` : 'Multiplayer-Status'}
      onClick={() => {
        audio.play('click');
        ui().openPanel({ id: 'social', tab: 'here' });
      }}
    >
      <span className={`ob-dot ob-${state}`} />
      <span className="ob-text">{label}</span>
    </button>
  );
}
