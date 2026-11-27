/**
 * Emote-Rad: 8 animierte Emotes + vorgefertigte Kurznachrichten (kein freier Chat).
 */
import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { EMOTES, QUICK_MESSAGES } from '../data/achievements';
import { useGameStore } from '../stores/gameStore';
import { useOnlineStore } from '../stores/onlineStore';
import { useUiStore } from '../stores/uiStore';
import { unlockSource } from '../features/online/format';
import { Icon } from './Icon';

export function EmoteWheel() {
  const open = useUiStore((s) => s.emoteWheel);
  const unlocks = useGameStore(useShallow((s) => s.game?.unlocks ?? []));
  const online = useOnlineStore((s) => s.connection === 'online');
  const close = () => useUiStore.getState().setEmoteWheel(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 8) {
        const em = EMOTES[n - 1];
        if (em && (em.base || unlocks.includes(`emote:${em.id}`))) {
          useGameStore.getState().useEmote(em.id);
          close();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, unlocks]);
  if (!open) return null;
  return (
    <div className="emote-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="emote-wheel window" role="dialog" aria-label="Emotes">
        <div className="emote-head">
          <strong>Emotes</strong>
          <span className="muted small">{online ? 'Alle Spieler in deiner Nähe sehen es' : 'Offline: nur du siehst es'}</span>
          <button type="button" className="window-close" aria-label="Schliessen" onClick={close}>
            ✕
          </button>
        </div>
        <div className="emote-grid">
          {EMOTES.map((em, i) => {
            const unlocked = em.base || unlocks.includes(`emote:${em.id}`);
            return (
              <button
                key={em.id}
                type="button"
                className={`emote-btn ${unlocked ? '' : 'emote-locked'}`}
                disabled={!unlocked}
                title={unlocked ? `${em.name} [${i + 1}]` : `Gesperrt – ${unlockSource(`emote:${em.id}`) ?? 'später freischaltbar'}`}
                onClick={() => {
                  if (useGameStore.getState().useEmote(em.id)) close();
                }}
              >
                <Icon id={em.icon} size={36} />
                <span>{em.name}</span>
                {!unlocked && <Icon id="lock" size={14} className="emote-lock" />}
              </button>
            );
          })}
        </div>
        <div className="quick-list">
          {QUICK_MESSAGES.map((q, i) => (
            <button
              key={q}
              type="button"
              className="chip"
              onClick={() => {
                if (useGameStore.getState().useEmote('wave', i)) close();
              }}
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
