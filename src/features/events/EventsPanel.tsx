/**
 * Event-Kalender: aktive, kommende und beendete Wettbewerbe mit Regeln, Ort, Teilnahme, Ergebnissen und Belohnungen.
 */
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { claimEventReward, getEventResults, joinEvent } from '../../online/api';
import { refreshEvents } from '../../online/social';
import type { EventInstance } from '../../online/types';
import { useGameStore } from '../../stores/gameStore';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { refreshCounters } from '../../online/auth';
import { displayName, formatDateTime, formatDuration, MAP_LABELS } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { runAction, runOk, useRemote } from '../online/useRemote';

const KIND_ICON: Record<EventInstance['kind'], string> = { race: 'shoe', strength: 'strength', cooking: 'cooking', team: 'friends', festival: 'star' };
const STATUS_LABEL: Record<EventInstance['status'], string> = { upcoming: 'Demnächst', active: 'Läuft', finished: 'Beendet' };

function scoreText(ev: EventInstance, v: number | null): string {
  if (v === null || v === undefined) return '–';
  if (ev.metric === 'fastest_lap') return `${v.toFixed(1)} s`;
  if (ev.metric === 'distance') return `${(v / 1000).toFixed(2)} km`;
  if (ev.metric === 'strength_score') return `${v.toFixed(1)} kg`;
  return `${Math.round(v)} Pkt.`;
}

function Results({ ev }: { ev: EventInstance }) {
  const res = useRemote(() => getEventResults(ev.id, 20), [ev.id]);
  if (res.loading && !res.data) return <LoadingBlock text="Ergebnisse laden …" />;
  if (res.error) return <ErrorBlock error={res.error} onRetry={() => void res.reload()} />;
  const d = res.data;
  if (!d || !d.entries.length) return <p className="muted small">Noch keine gültigen Ergebnisse.</p>;
  return (
    <>
      <ol className="lb-list">
        {d.entries.map((e) => (
          <li key={e.player.id} className={`lb-row ${e.rank <= 3 ? `lb-top lb-top-${e.rank}` : ''}`}>
            <span className="lb-rank">#{e.rank}</span>
            <button type="button" className="lb-player" onClick={() => useUiStore.getState().openPanel({ id: 'playerProfile', playerId: e.player.id })}>
              <span className="lb-name">
                <strong>{displayName(e.player)}</strong>
                <small className="muted">@{e.player.username}</small>
              </span>
            </button>
            <span className="lb-value">{scoreText(ev, e.score)}</span>
          </li>
        ))}
      </ol>
      {d.me && <p className="small">Deine Platzierung: #{d.me.rank} · {scoreText(ev, d.me.score)}</p>}
    </>
  );
}

const STATUS_CLASS: Record<EventInstance['status'], string> = { upcoming: 'active', active: 'completed', finished: 'claimed' };

function EventDetail({ ev: raw, onBack }: { ev: EventInstance; onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [joinedNow, setJoinedNow] = useState(false);
  const ev = joinedNow && !raw.joined ? { ...raw, joined: true, participants: raw.participants + 1 } : raw;
  const now = Date.now();
  const start = new Date(ev.starts_at).getTime();
  const end = new Date(ev.ends_at).getTime();
  const join = async () => {
    setBusy(true);
    const ok = await runOk(() => joinEvent(ev.id), `Angemeldet für „${ev.name}“!`);
    setBusy(false);
    if (ok) {
      setJoinedNow(true);
      void refreshEvents();
    }
  };
  const claim = async () => {
    setBusy(true);
    const r = await runAction(() => claimEventReward(ev.id));
    setBusy(false);
    if (r) {
      useGameStore.getState().applyLocalReward(r.reward, `event:${ev.id}`, `Event-Belohnung (Platz ${r.rank}) erhalten!`);
      void refreshEvents();
      void refreshCounters();
    }
  };
  return (
    <div className="event-detail">
      <Button size="sm" variant="ghost" onClick={onBack}>
        ‹ Alle Events
      </Button>
      <div className="event-hero">
        <Icon id={KIND_ICON[ev.kind]} size={48} />
        <div>
          <div className="career-tier-name">{ev.name}</div>
          <span className={`status status-${STATUS_CLASS[ev.status]}`}>{STATUS_LABEL[ev.status]}</span>
          <div className="small">
            {formatDateTime(ev.starts_at)} – {formatDateTime(ev.ends_at)}
            {ev.status === 'active' ? ` · endet in ${formatDuration(end - now)}` : ev.status === 'upcoming' ? ` · startet in ${formatDuration(start - now)}` : ''}
          </div>
          <div className="small">
            {ev.participants} Teilnehmende{ev.joined ? ' · du bist dabei' : ''}
            {ev.my_best !== null ? ` · deine Bestleistung: ${scoreText(ev, ev.my_best)}` : ''}
          </div>
        </div>
      </div>
      <p>{ev.description}</p>
      <h3 className="section-title">Regeln</h3>
      <ul className="prose-list">
        {ev.rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <div className="event-loc">
        <Icon id="flag" size={20} />
        <span>
          Ort: <strong>{ev.location.label}</strong> ({MAP_LABELS[ev.location.map] ?? ev.location.map})
        </span>
        <Button
          size="sm"
          icon="compass"
          onClick={() => {
            useGameStore.getState().setNavTarget({ mapId: ev.location.map, x: ev.location.x, y: ev.location.y, label: ev.name, kind: 'event' });
            useUiStore.getState().closePanel();
          }}
        >
          Hinführen
        </Button>
      </div>
      <h3 className="section-title">Belohnungen</h3>
      <ul className="record-list">
        {ev.rewards.map((r, i) => (
          <li key={i}>
            <Icon id={i === 0 ? 'trophy_gold' : 'medal'} size={16} /> {i === 0 ? 'Platz 1' : r.rank_max >= 1000 ? 'Alle Teilnehmenden' : `bis Platz ${r.rank_max}`}: {r.reward.coins} Coins
            {r.title ? ` · Titel` : ''}
            {r.reward.unlocks.some((u) => u.startsWith('trophy:')) ? ' · Trophäe' : ''}
          </li>
        ))}
      </ul>
      <div className="button-row">
        {!ev.joined && ev.status !== 'finished' && (
          <Button variant="primary" icon="event" disabled={busy} onClick={join}>
            Teilnehmen
          </Button>
        )}
        {ev.joined && ev.status === 'finished' && !ev.reward_claimed && (
          <Button variant="primary" icon="trophy" disabled={busy} onClick={claim}>
            Belohnung abholen
          </Button>
        )}
      </div>
      {ev.joined && ev.status === 'upcoming' && <p className="small info-note">Du bist angemeldet! Sobald das Event startet, zählen deine servergeprüften Leistungen automatisch.</p>}
      {ev.joined && ev.status === 'active' && (
        <p className="small form-ok">
          Du bist angemeldet! Jede servergeprüfte {ev.kind === 'race' ? 'Parkrunde' : 'Bankdrück-Serie'} während der Laufzeit zählt automatisch.
        </p>
      )}
      <h3 className="section-title">{ev.status === 'finished' ? 'Endergebnis' : 'Zwischenstand'}</h3>
      <Results ev={ev} />
    </div>
  );
}

export function EventsPanel({ eventId }: { eventId?: string }) {
  const events = useOnlineStore((s) => s.events);
  const ready = useOnlineStore((s) => s.status === 'ready');
  const [sel, setSel] = useState<string | null>(eventId ?? null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!ready) return;
    setLoading(true);
    void refreshEvents().finally(() => setLoading(false));
  }, [ready]);
  const selected = events.find((e) => e.id === sel) ?? null;
  const groups: { title: string; list: EventInstance[] }[] = [
    { title: 'Läuft gerade', list: events.filter((e) => e.status === 'active') },
    { title: 'Demnächst', list: events.filter((e) => e.status === 'upcoming') },
    { title: 'Beendet', list: events.filter((e) => e.status === 'finished') },
  ];
  return (
    <Panel title="Events & Wettbewerbe" icon="event" wide subtitle="Echte Termine nach Serverzeit">
      <OnlineGate feature="Events">
        {selected ? (
          <EventDetail ev={selected} onBack={() => setSel(null)} />
        ) : loading && !events.length ? (
          <LoadingBlock />
        ) : !events.length ? (
          <div className="empty-state">
            <Icon id="calendar" size={44} />
            <p>Gerade sind keine Events geplant. Schau bald wieder vorbei!</p>
          </div>
        ) : (
          groups
            .filter((g) => g.list.length)
            .map((g) => (
              <div key={g.title}>
                <h3 className="section-title">{g.title}</h3>
                <ul className="event-list">
                  {g.list.map((e) => (
                    <li key={e.id}>
                      <button type="button" className={`event-card event-${e.status}`} onClick={() => setSel(e.id)}>
                        <Icon id={KIND_ICON[e.kind]} size={36} />
                        <span className="event-card-text">
                          <strong>{e.name}</strong>
                          <span className="small">
                            {formatDateTime(e.starts_at)} – {formatDateTime(e.ends_at)}
                          </span>
                          <span className="muted small">
                            {e.location.label} · {e.participants} Teilnehmende
                          </span>
                        </span>
                        {e.joined && <span className="tag tag-friend">Dabei</span>}
                        {e.status === 'finished' && e.joined && !e.reward_claimed && <span className="tab-badge">!</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
        )}
      </OnlineGate>
    </Panel>
  );
}
