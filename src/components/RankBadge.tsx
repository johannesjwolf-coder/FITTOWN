import { memo } from 'react';
import { CAREER_TIER_MAP, type CareerTierId } from '../data/career';
import { Icon } from './Icon';

/** Karriere-Rangabzeichen (optional mit animiertem Glanz). */
export const RankBadge = memo(function RankBadge({ tier, size = 24, shine, className }: { tier: string; size?: number; shine?: boolean; className?: string }) {
  const t = CAREER_TIER_MAP[tier as CareerTierId] ?? CAREER_TIER_MAP.rookie;
  return (
    <span className={`rank-badge ${shine ? 'rank-shine' : ''} ${className ?? ''}`} title={`Karrierestufe ${t.name}`} style={{ ['--tier' as string]: t.color }}>
      <Icon id={t.badgeIcon} size={size} />
    </span>
  );
});

export const LeagueBadge = memo(function LeagueBadge({ league, size = 24 }: { league: string; size?: number }) {
  return (
    <span className="rank-badge" title={`Liga ${league}`}>
      <Icon id={`league_${league}`} size={size} />
    </span>
  );
});
