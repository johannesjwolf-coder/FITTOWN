import { memo, type ReactNode } from 'react';
import type { PlayerSummary } from '../online/types';
import { displayName, presenceText, titleColor, titleName } from '../features/online/format';
import { useUiStore } from '../stores/uiStore';
import { CharacterPreview } from './CharacterPreview';
import { RankBadge } from './RankBadge';

/** Kompakte Spielerzeile mit Porträt, Name, Titel, Rang, Präsenz und Aktionen. */
export const PlayerCard = memo(function PlayerCard({
  player,
  actions,
  sub,
  showPresence = true,
  highlight,
}: {
  player: PlayerSummary;
  actions?: ReactNode;
  sub?: ReactNode;
  showPresence?: boolean;
  highlight?: boolean;
}) {
  const pres = presenceText(player.presence);
  const open = () => useUiStore.getState().openPanel({ id: 'playerProfile', playerId: player.id });
  return (
    <li className={`player-card ${highlight ? 'player-card-me' : ''}`}>
      <button type="button" className="player-portrait" onClick={open} aria-label={`Profil von ${displayName(player)}`}>
        <CharacterPreview appearance={player.appearance} scale={1.25} anim="idle" animate={false} shadow={false} />
      </button>
      <div className="player-info">
        <button type="button" className="player-name" onClick={open}>
          <RankBadge tier={player.career_tier} size={18} />
          {player.club_tag && <span className="club-tag">[{player.club_tag}]</span>}
          <strong>{displayName(player)}</strong>
          <span className="muted small">@{player.username}</span>
        </button>
        <div className="player-meta">
          <span className="lv-chip">Lv {player.level}</span>
          {player.prestige > 0 && <span className="prestige-chip">★{player.prestige}</span>}
          {titleName(player.title) && (
            <span className="title-chip" style={{ color: titleColor(player.title) }}>
              {titleName(player.title)}
            </span>
          )}
        </div>
        {showPresence && (
          <div className={`presence ${pres.online ? 'presence-on' : ''}`}>
            <span className="presence-dot" />
            {pres.text}
          </div>
        )}
        {sub}
      </div>
      {actions && <div className="player-actions">{actions}</div>}
    </li>
  );
});
