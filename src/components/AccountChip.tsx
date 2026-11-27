import { useShallow } from 'zustand/react/shallow';
import { useOnlineStore } from '../stores/onlineStore';
import { useUiStore } from '../stores/uiStore';
import { audio } from '../services/audioService';
import { Icon } from './Icon';

/** Konto-Chip im Hauptmenü (Gast / angemeldet als …). */
export function AccountChip() {
  const { status, username } = useOnlineStore(useShallow((s) => ({ status: s.status, username: s.profile?.username ?? null })));
  if (status === 'disabled') return null;
  const text =
    status === 'ready' && username
      ? `@${username}`
      : status === 'loading'
        ? 'Verbinde …'
        : status === 'needs_verification'
          ? 'E-Mail bestätigen'
          : status === 'needs_username'
            ? 'Benutzername wählen'
            : status === 'error'
              ? 'Offline'
              : 'Gast · Anmelden';
  return (
    <button
      type="button"
      className={`account-chip ${status === 'ready' ? 'account-chip-on' : ''}`}
      onClick={() => {
        audio.play('open');
        useUiStore.getState().openPanel({ id: 'account' });
      }}
    >
      <Icon id={status === 'ready' ? 'profile' : 'login'} size={20} />
      <span>{text}</span>
    </button>
  );
}
