/**
 * Community-Ziele: Alle Spieler arbeiten gemeinsam an grossen Zielen. Erreichte Ziele verändern die Stadt dauerhaft.
 */
import { useState } from 'react';
import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { TITLE_MAP } from '../../data/achievements';
import { claimCommunityReward, getCommunityGoals } from '../../online/api';
import { refreshCounters } from '../../online/auth';
import { refreshCommunityUnlocks } from '../../online/social';
import type { CommunityGoal } from '../../online/types';
import { useGameStore } from '../../stores/gameStore';
import { formatDateTime, formatDuration } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { runAction, useRemote } from '../online/useRemote';

const METRIC: Record<CommunityGoal['metric'], { icon: string; label: string; fmt: (v: number) => string }> = {
  distance_m: { icon: 'shoe', label: 'gelaufene Kilometer', fmt: (v) => `${(v / 1000).toLocaleString('de-CH', { maximumFractionDigits: 1 })} km` },
  sets: { icon: 'dumbbell', label: 'erfolgreiche Trainingssätze', fmt: (v) => `${Math.round(v).toLocaleString('de-CH')} Sätze` },
  activities: { icon: 'friends', label: 'gemeinsame Aktivitäten', fmt: (v) => `${Math.round(v).toLocaleString('de-CH')} Aktivitäten` },
  meals: { icon: 'cooking', label: 'gekochte Mahlzeiten', fmt: (v) => `${Math.round(v).toLocaleString('de-CH')} Mahlzeiten` },
};

const UNLOCK_TEXT: Record<string, string> = {
  'community:marathon_arch': 'Ein Marathon-Torbogen im Park',
  'community:garden': 'Ein erweiterter Stadtgarten',
  'community:market_stand': 'Ein neuer Marktstand',
};

function rewardText(g: CommunityGoal): string {
  const parts: string[] = [];
  if (g.reward.coins) parts.push(`${g.reward.coins} Coins`);
  for (const u of g.reward.unlocks) {
    const [kind, id] = u.split(':');
    if (kind === 'title') parts.push(`Titel „${TITLE_MAP[id]?.name ?? id}“`);
    else if (kind === 'trophy') parts.push('Trophäe');
    else if (kind === 'emote') parts.push('Emote');
    else if (kind === 'style') parts.push('Kleidungsstil');
  }
  return parts.join(' · ') || 'Ruhm und Ehre';
}

function GoalCard({ g, onChanged }: { g: CommunityGoal; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const m = METRIC[g.metric] ?? { icon: 'community', label: g.metric, fmt: (v: number) => String(Math.round(v)) };
  const done = Boolean(g.completed_at);
  const ends = new Date(g.ends_at).getTime();
  const share = g.progress > 0 ? (g.my_contribution / g.progress) * 100 : 0;
  return (
    <li className={`community-card ${done ? 'community-done' : ''}`}>
      <div className="community-head">
        <Icon id={m.icon} size={32} />
        <strong>{g.title}</strong>
        <span className={`status status-${done ? 'completed' : 'active'}`}>{done ? 'Erreicht!' : 'Läuft'}</span>
      </div>
      <p className="small">{g.description}</p>
      <div className="community-bar">
        <Bar value={Math.min(g.progress, g.target)} max={Math.max(1, g.target)} color={done ? 'var(--mint)' : 'var(--mustard)'} height={14} label={m.label} />
      </div>
      <div className="small">
        <strong>{m.fmt(Math.min(g.progress, g.target))}</strong> von {m.fmt(g.target)} · {Math.min(100, Math.floor((g.progress / Math.max(1, g.target)) * 100))} %
      </div>
      <div className="muted small">
        Dein Beitrag: {m.fmt(g.my_contribution)}
        {share >= 0.1 ? ` (${share.toLocaleString('de-CH', { maximumFractionDigits: 1 })} %)` : ''}
        {done
          ? ` · erreicht ${formatDateTime(g.completed_at!)}`
          : ends > Date.now()
            ? ` · noch ${formatDuration(ends - Date.now())}`
            : ' · beendet'}
      </div>
      {g.unlock_key && (
        <p className="small">
          <Icon id={done ? 'check' : 'lock'} size={14} /> Für alle: {UNLOCK_TEXT[g.unlock_key] ?? 'Eine Veränderung in der Stadt'}
          {done ? ' – schon in der Stadt zu sehen!' : ''}
        </p>
      )}
      <div className="community-foot">
        <span className="small">Belohnung für Mitwirkende: {rewardText(g)}</span>
        {done && !g.reward_claimed && g.my_contribution > 0 && (
          <Button
            size="sm"
            variant="primary"
            icon="star"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await runAction(() => claimCommunityReward(g.id));
              setBusy(false);
              if (r) {
                useGameStore.getState().applyLocalReward(r.reward, `community:${g.id}`, `Community-Belohnung „${g.title}“ erhalten!`);
                void refreshCounters();
                onChanged();
              }
            }}
          >
            Belohnung abholen
          </Button>
        )}
        {done && g.reward_claimed && <span className="tag">Abgeholt</span>}
        {done && !g.reward_claimed && g.my_contribution <= 0 && <span className="muted small">Nur für Mitwirkende</span>}
      </div>
    </li>
  );
}

function Goals() {
  const res = useRemote(() => getCommunityGoals(), []);
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error) return <ErrorBlock error={res.error} onRetry={() => void res.reload()} />;
  const goals = res.data ?? [];
  const reload = () => {
    void res.reload();
    void refreshCommunityUnlocks();
  };
  if (!goals.length)
    return (
      <div className="empty-state">
        <Icon id="community" size={44} />
        <p>Gerade läuft kein Community-Ziel. Bald geht es weiter!</p>
      </div>
    );
  const active = goals.filter((g) => !g.completed_at);
  const done = goals.filter((g) => g.completed_at);
  return (
    <>
      {active.length > 0 && (
        <>
          <h3 className="section-title">Aktuelle Ziele</h3>
          <ul className="community-list">
            {active.map((g) => (
              <GoalCard key={g.id} g={g} onChanged={reload} />
            ))}
          </ul>
        </>
      )}
      {done.length > 0 && (
        <>
          <h3 className="section-title">Erreicht</h3>
          <ul className="community-list">
            {done.map((g) => (
              <GoalCard key={g.id} g={g} onChanged={reload} />
            ))}
          </ul>
        </>
      )}
      <div className="button-row">
        <Button size="sm" icon="community" onClick={reload}>
          Aktualisieren
        </Button>
      </div>
    </>
  );
}

export function CommunityPanel() {
  return (
    <Panel title="Community-Ziele" icon="community" wide subtitle="Die ganze Stadt arbeitet zusammen – jede servergeprüfte Aktivität zählt">
      <OnlineGate feature="Community-Ziele">
        <p className="muted small">
          Laufen, Trainieren, gemeinsame Aktivitäten und Kochen tragen automatisch bei. Erreichte Ziele verändern FitTown dauerhaft für alle.
        </p>
        <Goals />
      </OnlineGate>
    </Panel>
  );
}
