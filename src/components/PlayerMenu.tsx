/**
 * Kontextmenü beim Antippen eines anderen Spielers in der Welt.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { EMOTES } from '../data/achievements';
import { getPublicProfile } from '../online/api';
import { useOnlineStore } from '../stores/onlineStore';
import { useGameStore } from '../stores/gameStore';
import { useUiStore } from '../stores/uiStore';
import { audio } from '../services/audioService';
import { useRemote } from '../features/online/useRemote';
import { displayName, presenceText, titleColor, titleName } from '../features/online/format';
import { acceptRequestFrom, addFriend, blockConfirm, inviteClub, inviteToActivity } from '../features/social/playerActions';
import { useSocialDialogs } from '../features/social/dialogs';
import { Icon } from './Icon';
import { RankBadge } from './RankBadge';

function MenuItem({ icon, label, onClick, disabled, danger }: { icon: string; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      className={`pm-item ${danger ? 'pm-danger' : ''}`}
      disabled={disabled}
      onClick={() => {
        audio.play('click');
        onClick();
      }}
    >
      <Icon id={icon} size={18} />
      <span>{label}</span>
    </button>
  );
}

export function PlayerMenu() {
  const menu = useUiStore((s) => s.playerMenu);
  const ready = useOnlineStore((s) => s.status === 'ready');
  const presence = useOnlineStore(useShallow((s) => (menu ? (s.players[menu.userId] ?? null) : null)));
  const hasClub = useOnlineStore((s) => Boolean(s.account?.club));
  const unlocks = useGameStore(useShallow((s) => s.game?.unlocks ?? []));
  const [emotes, setEmotes] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const profile = useRemote(() => getPublicProfile(menu!.userId), [menu?.userId], Boolean(menu && ready));
  const close = () => useUiStore.getState().setPlayerMenu(null);

  useEffect(() => setEmotes(false), [menu?.userId]);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [menu]);
  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const pad = 8;
    setPos({
      left: Math.max(pad, Math.min(window.innerWidth - r.width - pad, menu.x + 12)),
      top: Math.max(pad, Math.min(window.innerHeight - r.height - pad, menu.y - r.height / 2)),
    });
  }, [menu, emotes, profile.data]);

  if (!menu) return null;
  const p = profile.data;
  const name = p ? displayName(p) : (presence?.name ?? 'Spieler');
  const relation = p?.relation ?? 'none';
  const pres = p ? presenceText(p.presence) : null;
  const target = { id: menu.userId, name };
  const go = (fn: () => void) => {
    close();
    fn();
  };

  return (
    <div ref={ref} className="player-menu window" style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: -9999 }} role="menu" aria-label={`Aktionen für ${name}`}>
      <div className="pm-head">
        <RankBadge tier={p?.career_tier ?? presence?.tier ?? 'rookie'} size={22} />
        <div className="pm-title">
          <strong>{name}</strong>
          {(p?.title ?? presence?.title) && (
            <span className="small" style={{ color: titleColor(p?.title ?? presence?.title) }}>
              {titleName(p?.title ?? presence?.title)}
            </span>
          )}
          <span className="muted small">
            Lv {p?.level ?? presence?.level ?? '?'}
            {pres ? ` · ${pres.text}` : ''}
          </span>
        </div>
      </div>
      {!ready ? (
        <p className="muted small pm-note">Melde dich an, um mit anderen Spielern zu interagieren.</p>
      ) : emotes ? (
        <div className="pm-emotes">
          {EMOTES.filter((e) => e.base || unlocks.includes(`emote:${e.id}`)).map((e) => (
            <button key={e.id} type="button" className="pm-emote" title={e.name} onClick={() => go(() => useGameStore.getState().useEmote(e.id))}>
              <Icon id={e.icon} size={28} />
            </button>
          ))}
          <button type="button" className="pm-item" onClick={() => setEmotes(false)}>
            ← Zurück
          </button>
        </div>
      ) : (
        <div className="pm-items">
          <MenuItem icon="profile" label="Profil ansehen" onClick={() => go(() => useUiStore.getState().openPanel({ id: 'playerProfile', playerId: menu.userId }))} />
          {relation === 'none' && <MenuItem icon="friend_add" label="Freund hinzufügen" onClick={() => go(() => void addFriend(menu.userId))} />}
          {relation === 'request_received' && <MenuItem icon="friend_add" label="Anfrage annehmen" onClick={() => go(() => void acceptRequestFrom(menu.userId))} />}
          {relation === 'request_sent' && <MenuItem icon="friend_add" label="Anfrage gesendet" disabled onClick={() => undefined} />}
          {relation !== 'blocked' && (
            <>
              <MenuItem icon="dumbbell" label="Zum Training einladen" onClick={() => go(() => void inviteToActivity(menu.userId, 'training'))} />
              <MenuItem icon="shoe" label="Zum Joggen einladen" onClick={() => go(() => void inviteToActivity(menu.userId, 'jogging'))} />
              {relation === 'friend' && (
                <MenuItem icon="medal" label="Herausfordern" onClick={() => go(() => useSocialDialogs.getState().set({ challenge: target }))} />
              )}
              <MenuItem icon="emote" label="Emote senden" onClick={() => setEmotes(true)} />
              {hasClub && <MenuItem icon="club" label="In Club einladen" onClick={() => go(() => void inviteClub(menu.userId))} />}
            </>
          )}
          <MenuItem icon="block" label={relation === 'blocked' ? 'Blockiert' : 'Blockieren'} danger disabled={relation === 'blocked'} onClick={() => go(() => blockConfirm(menu.userId, name))} />
          <MenuItem icon="report" label="Melden" danger onClick={() => go(() => useSocialDialogs.getState().set({ report: target }))} />
        </div>
      )}
      {profile.error && <p className="muted small pm-note">{profile.error}</p>}
    </div>
  );
}
