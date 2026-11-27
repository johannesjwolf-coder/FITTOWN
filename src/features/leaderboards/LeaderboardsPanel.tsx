/**
 * Ranglisten: ausschliesslich servervalidierte Leistungen. Global/Freunde, Allzeit/Saison/Woche, Suche, Seiten,
 * eigene Platzierung auch ausserhalb der Top 100.
 */
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { CharacterPreview } from '../../components/CharacterPreview';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { RankBadge } from '../../components/RankBadge';
import { Tabs } from '../../components/Tabs';
import { getClubLeaderboard, getLeaderboard } from '../../online/api';
import type { ClubLeaderboardRow, LeaderboardBoard, LeaderboardPeriod, LeaderboardRow, LeaderboardScope } from '../../online/types';
import { useUiStore } from '../../stores/uiStore';
import { BOARD_INFO, displayName, formatBoardValue, relativeTime, titleColor, titleName } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { useRemote } from '../online/useRemote';

type Board = LeaderboardBoard | 'clubs';
const BOARDS: Board[] = ['level', 'strength', 'endurance', 'fastest_lap', 'minigame', 'challenges', 'achievements', 'season', 'clubs'];
const PAGE = 50;
const MAX = 100;

function Row({ row, board, me }: { row: LeaderboardRow; board: LeaderboardBoard; me?: boolean }) {
  const p = row.player;
  return (
    <li className={`lb-row ${me ? 'lb-me' : ''} ${row.rank <= 3 ? `lb-top lb-top-${row.rank}` : ''}`}>
      <span className="lb-rank">{row.rank <= 3 ? <Icon id={row.rank === 1 ? 'trophy_gold' : row.rank === 2 ? 'trophy_silver' : 'trophy_bronze'} size={22} /> : `#${row.rank}`}</span>
      <button type="button" className="lb-player" onClick={() => useUiStore.getState().openPanel({ id: 'playerProfile', playerId: p.id })}>
        <CharacterPreview appearance={p.appearance} scale={0.9} anim="idle" animate={false} shadow={false} />
        <span className="lb-name">
          <span className="lb-line">
            <RankBadge tier={p.career_tier} size={16} />
            {p.club_tag && <span className="club-tag">[{p.club_tag}]</span>}
            <strong>{displayName(p)}</strong>
          </span>
          {titleName(p.title) ? (
            <small style={{ color: titleColor(p.title) }}>{titleName(p.title)}</small>
          ) : (
            <small className="muted">@{p.username}</small>
          )}
        </span>
      </button>
      <span className="lb-value">{formatBoardValue(board, row.value, row.detail)}</span>
    </li>
  );
}

export function ClubRows({ period }: { period: LeaderboardPeriod }) {
  const [offset, setOffset] = useState(0);
  const res = useRemote(() => getClubLeaderboard(period, offset, PAGE), [period, offset]);
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error) return <ErrorBlock error={res.error} onRetry={() => void res.reload()} />;
  const data = res.data;
  if (!data || !data.entries.length) return <p className="muted small empty-state">Noch keine Clubs in dieser Wertung.</p>;
  const row = (r: ClubLeaderboardRow, me = false) => (
    <li key={`${me ? 'me' : ''}${r.club.id}`} className={`lb-row ${me ? 'lb-me' : ''}`}>
      <span className="lb-rank">#{r.rank}</span>
      <button type="button" className="lb-player" onClick={() => useUiStore.getState().openPanel({ id: 'clubs', clubId: r.club.id })}>
        <span className="club-logo" style={{ background: r.club.logo.color }}>
          <Icon id={r.club.logo.icon} size={22} />
        </span>
        <span className="lb-name">
          <span className="lb-line">
            <span className="club-tag">[{r.club.tag}]</span>
            <strong>{r.club.name}</strong>
          </span>
          <small className="muted">
            Lv {r.club.level} · {r.club.members} Mitglieder
          </small>
        </span>
      </button>
      <span className="lb-value">{Math.round(r.score).toLocaleString('de-CH')}</span>
    </li>
  );
  return (
    <>
      <ol className="lb-list">{data.entries.map((r) => row(r))}</ol>
      {data.me && !data.entries.some((e) => e.club.id === data.me!.club.id) && (
        <>
          <div className="lb-gap">Dein Club</div>
          <ol className="lb-list">{row(data.me, true)}</ol>
        </>
      )}
      <Pager offset={offset} total={Math.min(data.total, MAX)} onChange={setOffset} />
    </>
  );
}

function Pager({ offset, total, onChange }: { offset: number; total: number; onChange: (o: number) => void }) {
  if (total <= PAGE) return null;
  return (
    <div className="pager">
      <Button size="sm" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - PAGE))}>
        ‹ Zurück
      </Button>
      <span className="small">
        Plätze {offset + 1}–{Math.min(offset + PAGE, total)}
      </span>
      <Button size="sm" disabled={offset + PAGE >= total} onClick={() => onChange(offset + PAGE)}>
        Weiter ›
      </Button>
    </div>
  );
}

function PlayerRows({ board, period, scope, search }: { board: LeaderboardBoard; period: LeaderboardPeriod; scope: LeaderboardScope; search: string }) {
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(0), [board, period, scope, search]);
  const res = useRemote(() => getLeaderboard({ board, period, scope, offset, limit: PAGE, search: search || undefined }), [board, period, scope, offset, search]);
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error) return <ErrorBlock error={res.error} onRetry={() => void res.reload()} />;
  const page = res.data;
  if (!page) return null;
  const meInList = page.me && page.entries.some((e) => e.player.id === page.me!.player.id);
  return (
    <>
      {page.entries.length ? (
        <ol className="lb-list">
          {page.entries.map((r) => (
            <Row key={r.player.id} row={r} board={board} me={page.me?.player.id === r.player.id} />
          ))}
        </ol>
      ) : (
        <div className="empty-state">
          <Icon id="leaderboard" size={44} />
          <p>{search ? 'Niemand gefunden.' : scope === 'friends' ? 'Noch keine Einträge von dir oder deinen Freunden.' : 'Noch keine verifizierten Einträge – sei die erste Person!'}</p>
        </div>
      )}
      {page.me && !meInList && (
        <>
          <div className="lb-gap">Deine Platzierung</div>
          <ol className="lb-list">
            <Row row={page.me} board={board} me />
          </ol>
        </>
      )}
      {!page.me && <p className="muted small">Du hast in dieser Wertung noch keinen verifizierten Eintrag (oder bist in den Privatsphäre-Einstellungen ausgeblendet).</p>}
      <Pager offset={offset} total={Math.min(page.total, MAX)} onChange={setOffset} />
      <p className="muted small lb-updated">
        {page.total > 0 && `${page.total.toLocaleString('de-CH')} Einträge · `}
        {page.updated_at ? `aktualisiert ${relativeTime(page.updated_at)}` : 'Live-Daten'}
      </p>
    </>
  );
}

export function LeaderboardsPanel() {
  const [board, setBoard] = useState<Board>('level');
  const [scope, setScope] = useState<LeaderboardScope>('global');
  const [period, setPeriod] = useState<LeaderboardPeriod>('alltime');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setSearch(q.trim()), 400);
    return () => window.clearTimeout(t);
  }, [q]);
  const info = BOARD_INFO[board];
  const periods: { id: LeaderboardPeriod; label: string }[] =
    board === 'season' ? [{ id: 'season', label: 'Saison' }] : board === 'clubs' ? [{ id: 'week', label: 'Woche' }, { id: 'season', label: 'Saison' }] : board === 'level' || board === 'achievements' ? [{ id: 'alltime', label: 'Allzeit' }] : [
          { id: 'alltime', label: 'Allzeit' },
          { id: 'season', label: 'Saison' },
          { id: 'week', label: 'Woche' },
        ];
  const effPeriod = periods.some((p) => p.id === period) ? period : periods[0].id;
  return (
    <Panel title="Ranglisten" icon="leaderboard" wide subtitle="Nur verifizierte, serverseitig geprüfte Leistungen">
      <OnlineGate feature="Ranglisten">
        <Tabs tabs={BOARDS.map((b) => ({ id: b, label: BOARD_INFO[b].label, icon: BOARD_INFO[b].icon }))} value={board} onChange={setBoard} className="tabs-scroll" />
        <div className="lb-controls">
          {board !== 'clubs' && (
            <div className="segmented" role="radiogroup" aria-label="Bereich">
              {(['global', 'friends'] as LeaderboardScope[]).map((s) => (
                <button key={s} type="button" className={scope === s ? 'seg-active' : ''} onClick={() => setScope(s)}>
                  {s === 'global' ? 'Global' : 'Freunde'}
                </button>
              ))}
            </div>
          )}
          {periods.length > 1 && (
            <div className="segmented" role="radiogroup" aria-label="Zeitraum">
              {periods.map((p) => (
                <button key={p.id} type="button" className={effPeriod === p.id ? 'seg-active' : ''} onClick={() => setPeriod(p.id)}>
                  {p.label}
                </button>
              ))}
            </div>
          )}
          {board !== 'clubs' && <input className="text-input lb-search" placeholder="Spieler suchen …" value={q} onChange={(e) => setQ(e.target.value)} />}
        </div>
        <p className="muted small lb-hint">
          <Icon id={info.icon} size={14} /> {info.hint}
        </p>
        {board === 'clubs' ? (
          <ClubRows period={effPeriod} />
        ) : (
          <PlayerRows board={board} period={effPeriod} scope={scope} search={search} />
        )}
      </OnlineGate>
    </Panel>
  );
}
