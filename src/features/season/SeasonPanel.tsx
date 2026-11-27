/**
 * Saison & Online-Challenges: Punkte, Liga, Fortschritt, Archiv, Belohnungen und tägliche/wöchentliche Challenges.
 * Keine Streaks – verpasste Tage haben keine Nachteile.
 */
import { useEffect, useState } from 'react';
import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { LeagueBadge } from '../../components/RankBadge';
import { Tabs } from '../../components/Tabs';
import { claimOnlineChallenge, claimSeasonRewards, getOnlineChallenges, getSeason } from '../../online/api';
import type { OnlineChallenge } from '../../online/types';
import { useGameStore } from '../../stores/gameStore';
import { refreshCounters } from '../../online/auth';
import { formatDateTime, formatDuration, LEAGUE_NAMES } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { runAction, useRemote } from '../online/useRemote';

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

function SeasonOverviewView() {
  const res = useRemote(() => getSeason(), []);
  const now = useNow();
  const [busy, setBusy] = useState(false);
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error || !res.data) return <ErrorBlock error={res.error ?? 'Keine Saisondaten.'} onRetry={() => void res.reload()} />;
  const s = res.data;
  const end = new Date(s.season.ends_at).getTime();
  const leagueIdx = s.leagues.findIndex((l) => l.id === s.me.league);
  const cur = s.leagues[leagueIdx];
  const nextMin = s.me.next_league_points;
  const claim = async () => {
    setBusy(true);
    const r = await runAction(() => claimSeasonRewards());
    setBusy(false);
    if (!r) return;
    if (!r.claimed.length) {
      useGameStore.getState().refreshProgress();
      return;
    }
    for (const c of r.claimed)
      useGameStore.getState().applyLocalReward(c.reward, `season:${c.season_id}`, `Saisonbelohnung (${LEAGUE_NAMES[c.league]}) erhalten!`);
    void refreshCounters();
    void res.reload();
  };
  return (
    <>
      <div className="season-hero">
        <LeagueBadge league={s.me.league} size={72} />
        <div className="season-info">
          <div className="career-tier-name">{s.season.name}</div>
          <div className="small">
            Liga <strong>{LEAGUE_NAMES[s.me.league]}</strong> · {s.me.points.toLocaleString('de-CH')} Punkte{s.me.rank ? ` · Platz ${s.me.rank}` : ''}
          </div>
          <div className="small">Endet in {formatDuration(end - now)} ({formatDateTime(s.season.ends_at)})</div>
          {s.me.next_league && nextMin !== null ? (
            <div className="season-progress">
              <Bar value={s.me.points - (cur?.min_points ?? 0)} max={Math.max(1, nextMin - (cur?.min_points ?? 0))} color="var(--mustard)" height={10} />
              <span className="small">
                Noch {Math.max(0, nextMin - s.me.points)} Punkte bis {LEAGUE_NAMES[s.me.next_league]}
              </span>
            </div>
          ) : (
            <div className="small">Höchste Liga erreicht – stark!</div>
          )}
        </div>
      </div>
      {s.unclaimed_rewards > 0 && (
        <div className="reward-banner">
          <Icon id="trophy" size={24} />
          <span>Du hast {s.unclaimed_rewards} Saisonbelohnung{s.unclaimed_rewards === 1 ? '' : 'en'} zum Abholen.</span>
          <Button variant="primary" disabled={busy} onClick={claim}>
            Abholen
          </Button>
        </div>
      )}
      <h3 className="section-title">Ligen</h3>
      <ul className="league-list">
        {s.leagues.map((l) => (
          <li key={l.id} className={`league-row ${l.id === s.me.league ? 'league-cur' : ''}`}>
            <LeagueBadge league={l.id} size={28} />
            <strong>{LEAGUE_NAMES[l.id]}</strong>
            <span className="muted small">{l.top_percent ? `Top ${l.top_percent} %` : l.id === 'champion' ? 'Master + Top 10' : `ab ${l.min_points.toLocaleString('de-CH')} Punkten`}</span>
          </li>
        ))}
      </ul>
      <p className="muted small">
        Saisonpunkte gibt es für abwechslungsreiche, servergeprüfte Aktivitäten. Tageskappen verhindern Grind – Pausen kosten nichts. Am Saisonende gibt es
        kosmetische Belohnungen; Level, Coins und Inventar bleiben erhalten.
      </p>
      {s.history.length > 0 && (
        <>
          <h3 className="section-title">Archiv</h3>
          <ul className="record-list">
            {s.history.map((h) => (
              <li key={h.season_id}>
                <LeagueBadge league={h.league} size={20} /> {h.name}: {LEAGUE_NAMES[h.league]} · {h.points} Pkt.{h.rank ? ` · Platz ${h.rank}` : ''}
                {!h.reward_claimed && <span className="tag">Belohnung offen</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function ChallengeCard({ c, onClaimed }: { c: OnlineChallenge; onClaimed: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <li className={`quest ${c.claimed ? 'quest-claimed' : c.completed ? 'quest-completed' : ''}`}>
      <div className="quest-head">
        <strong>{c.title}</strong>
        <span className={`status status-${c.claimed ? 'claimed' : c.completed ? 'completed' : 'active'}`}>{c.claimed ? 'Abgeholt' : c.completed ? 'Geschafft!' : 'Aktiv'}</span>
      </div>
      <p className="small">{c.description}</p>
      <div className="objective">
        <span className="small">
          {Math.min(c.progress, c.target)}/{c.target}
        </span>
        <Bar value={c.progress} max={c.target} color={c.completed ? 'var(--mint)' : 'var(--sky)'} height={8} />
      </div>
      <div className="quest-foot">
        <span className="reward small">
          +{c.reward.xp} XP · +{c.reward.season_points} Saisonpunkte{c.reward.local.coins ? ` · ${c.reward.local.coins} Coins` : ''}
        </span>
        {c.completed && !c.claimed && (
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await runAction(() => claimOnlineChallenge(c.template_id, c.period_key));
              setBusy(false);
              if (r) {
                useGameStore.getState().applyLocalReward(r.reward, `challenge:${c.template_id}:${c.period_key}`, `Challenge „${c.title}“ abgeschlossen!`);
                void refreshCounters();
                onClaimed();
              }
            }}
          >
            Belohnung abholen
          </Button>
        )}
      </div>
    </li>
  );
}

function ChallengesView() {
  const res = useRemote(() => getOnlineChallenges(), []);
  const now = useNow();
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error || !res.data) return <ErrorBlock error={res.error ?? 'Keine Challenges.'} onRetry={() => void res.reload()} />;
  const d = res.data;
  return (
    <>
      <h3 className="section-title">
        <Icon id="sun" size={20} /> Heute <span className="muted small">· neu in {formatDuration(new Date(d.daily_resets_at).getTime() - now)}</span>
      </h3>
      <ul className="quest-list">
        {d.daily.map((c) => (
          <ChallengeCard key={`${c.template_id}${c.period_key}`} c={c} onClaimed={() => void res.reload()} />
        ))}
      </ul>
      <h3 className="section-title">
        <Icon id="calendar" size={20} /> Diese Woche <span className="muted small">· neu in {formatDuration(new Date(d.weekly_resets_at).getTime() - now)}</span>
      </h3>
      <ul className="quest-list">
        {d.weekly.map((c) => (
          <ChallengeCard key={`${c.template_id}${c.period_key}`} c={c} onClaimed={() => void res.reload()} />
        ))}
      </ul>
      <p className="muted small">Online-Challenges laufen nach echter Serverzeit (UTC) – unabhängig von deiner Spielzeit. Verpasst ist nicht schlimm: Es gibt keine Serien und keine Strafen.</p>
    </>
  );
}

export function SeasonPanel({ tab: initial }: { tab?: string }) {
  const [tab, setTab] = useState<'season' | 'challenges'>(initial === 'challenges' ? 'challenges' : 'season');
  return (
    <Panel title="Saison & Challenges" icon="season" wide>
      <OnlineGate feature="Saisons & Online-Challenges">
        <Tabs
          tabs={[
            { id: 'season', label: 'Saison', icon: 'season' },
            { id: 'challenges', label: 'Challenges', icon: 'medal' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'season' ? <SeasonOverviewView /> : <ChallengesView />}
      </OnlineGate>
    </Panel>
  );
}
