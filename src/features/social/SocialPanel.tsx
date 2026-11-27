/**
 * Social: Freunde (online/offline), Anfragen, Spielersuche, Blockierte, Freundschafts-Challenges, Mitspieler im Raum.
 */
import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '../../components/Button';
import { CharacterPreview } from '../../components/CharacterPreview';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { PlayerCard } from '../../components/PlayerCard';
import { RankBadge } from '../../components/RankBadge';
import { Tabs } from '../../components/Tabs';
import * as api from '../../online/api';
import { inviteToWorld, joinFriendWorld, refreshSocial } from '../../online/social';
import type { FriendChallenge, PlayerSummary } from '../../online/types';
import { useGameStore } from '../../stores/gameStore';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { displayName, formatDateTime, MAP_LABELS, STATUS_LABELS, titleName } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { runAction, runOk, useRemote } from '../online/useRemote';
import { useSocialDialogs } from './dialogs';
import { CHALLENGE_METRICS } from './SocialDialogs';
import { addFriend, blockConfirm, cancelRequest, inviteToActivity, removeFriendConfirm, respondRequest, unblock } from './playerActions';

type SocialTab = 'friends' | 'requests' | 'search' | 'here' | 'challenges' | 'blocked';

function FriendActions({ f }: { f: PlayerSummary }) {
  const [open, setOpen] = useState(false);
  const myRoom = useOnlineStore((s) => s.room?.roomId ?? null);
  const inRoom = Boolean(myRoom);
  const online = Boolean(f.presence?.online);
  const name = displayName(f);
  const sameWorld = Boolean(myRoom && f.presence?.room_id === myRoom);
  return (
    <div className="friend-actions">
      {sameWorld && <span className="tag tag-friend">In deiner Welt</span>}
      {online && f.presence?.room_id && !sameWorld && (
        <Button size="sm" variant="success" icon="globe" title="In dieselbe Welt wechseln" onClick={() => void joinFriendWorld(f.id)}>
          Beitreten
        </Button>
      )}
      <Button size="sm" icon="settings" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Mehr
      </Button>
      {open && (
        <div className="friend-more">
          {inRoom && !sameWorld && (
            <Button size="sm" icon="globe" onClick={() => void inviteToWorld(f.id)}>
              In meine Welt einladen
            </Button>
          )}
          <Button size="sm" icon="dumbbell" onClick={() => void inviteToActivity(f.id, 'training')}>
            Gemeinsam trainieren
          </Button>
          <Button size="sm" icon="shoe" onClick={() => void inviteToActivity(f.id, 'jogging')}>
            Zusammen joggen
          </Button>
          <Button size="sm" icon="medal" onClick={() => useSocialDialogs.getState().set({ challenge: { id: f.id, name } })}>
            Herausfordern
          </Button>
          <Button size="sm" variant="ghost" onClick={() => removeFriendConfirm(f.id, name)}>
            Entfernen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => blockConfirm(f.id, name)}>
            Blockieren
          </Button>
          <Button size="sm" variant="ghost" onClick={() => useSocialDialogs.getState().set({ report: { id: f.id, name } })}>
            Melden
          </Button>
        </div>
      )}
    </div>
  );
}

/** Ladezustand der Social-Übersicht – mit Fehleranzeige statt endlosem Spinner. */
function SocialLoading() {
  const err = useOnlineStore((s) => s.lastError);
  if (err) return <ErrorBlock error={err} onRetry={() => void refreshSocial()} />;
  return <LoadingBlock />;
}

function FriendsTab() {
  const friends = useOnlineStore((s) => s.social?.friends ?? null);
  if (!friends) return <SocialLoading />;
  if (!friends.length)
    return (
      <div className="empty-state">
        <Icon id="friends" size={44} />
        <p>Noch keine Freunde. Suche nach Spielern oder tippe in der Welt auf andere Spieler, um eine Anfrage zu senden.</p>
      </div>
    );
  const online = friends.filter((f) => f.presence?.online);
  const offline = friends.filter((f) => !f.presence?.online);
  return (
    <>
      <h3 className="section-title">
        Online <span className="muted small">({online.length})</span>
      </h3>
      {online.length ? (
        <ul className="player-list">
          {online.map((f) => (
            <PlayerCard key={f.id} player={f} actions={<FriendActions f={f} />} />
          ))}
        </ul>
      ) : (
        <p className="muted small">Gerade ist niemand online.</p>
      )}
      {offline.length > 0 && (
        <>
          <h3 className="section-title">
            Offline <span className="muted small">({offline.length})</span>
          </h3>
          <ul className="player-list">
            {offline.map((f) => (
              <PlayerCard key={f.id} player={f} actions={<FriendActions f={f} />} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function RequestsTab() {
  const social = useOnlineStore(useShallow((s) => ({ incoming: s.social?.incoming ?? null, outgoing: s.social?.outgoing ?? [] })));
  if (!social.incoming) return <SocialLoading />;
  return (
    <>
      <h3 className="section-title">Eingegangen</h3>
      {social.incoming.length ? (
        <ul className="player-list">
          {social.incoming.map((r) => (
            <PlayerCard
              key={r.id}
              player={r.from}
              showPresence={false}
              sub={<span className="muted small">{formatDateTime(r.created_at)}</span>}
              actions={
                <div className="friend-actions">
                  <Button size="sm" variant="success" onClick={() => void respondRequest(r.id, true)}>
                    Annehmen
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void respondRequest(r.id, false)}>
                    Ablehnen
                  </Button>
                </div>
              }
            />
          ))}
        </ul>
      ) : (
        <p className="muted small">Keine offenen Anfragen.</p>
      )}
      <h3 className="section-title">Gesendet</h3>
      {social.outgoing.length ? (
        <ul className="player-list">
          {social.outgoing.map((r) => (
            <PlayerCard
              key={r.id}
              player={r.to}
              showPresence={false}
              sub={<span className="muted small">gesendet {formatDateTime(r.created_at)}</span>}
              actions={
                <Button size="sm" variant="ghost" onClick={() => void cancelRequest(r.id)}>
                  Zurückziehen
                </Button>
              }
            />
          ))}
        </ul>
      ) : (
        <p className="muted small">Keine gesendeten Anfragen.</p>
      )}
    </>
  );
}

function SearchTab() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(q.trim()), 350);
    return () => window.clearTimeout(t);
  }, [q]);
  const res = useRemote(() => api.searchPlayers(debounced, 20), [debounced], debounced.length >= 2);
  return (
    <>
      <div className="search-row">
        <Icon id="compass" size={22} />
        <input className="text-input" placeholder="Benutzername suchen (mind. 2 Zeichen)" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      {debounced.length < 2 ? (
        <p className="muted small">Finde Freunde über ihren Benutzernamen, z. B. „lina_runs“.</p>
      ) : res.loading ? (
        <LoadingBlock text="Suche …" />
      ) : res.error ? (
        <ErrorBlock error={res.error} onRetry={() => void res.reload()} />
      ) : res.data && res.data.length ? (
        <ul className="player-list">
          {res.data.map((p) => (
            <PlayerCard
              key={p.id}
              player={p}
              actions={
                p.relation === 'none' ? (
                  <Button size="sm" variant="primary" icon="friend_add" onClick={async () => (await addFriend(p.id)) && void res.reload()}>
                    Hinzufügen
                  </Button>
                ) : (
                  <span className="tag">{p.relation === 'friend' ? 'Freund' : p.relation === 'request_sent' ? 'Angefragt' : p.relation === 'request_received' ? 'Fragt dich an' : p.relation === 'self' ? 'Du' : ''}</span>
                )
              }
            />
          ))}
        </ul>
      ) : (
        <p className="muted small">Niemand gefunden.</p>
      )}
    </>
  );
}

function HereTab() {
  const players = useOnlineStore(useShallow((s) => Object.values(s.players)));
  const room = useOnlineStore(useShallow((s) => s.room));
  const connection = useOnlineStore((s) => s.connection);
  const friends = useOnlineStore(useShallow((s) => (s.social?.friends ?? []).map((f) => f.id)));
  if (connection !== 'online' || !room)
    return (
      <div className="empty-state">
        <Icon id="globe" size={44} />
        <p>Du bist gerade in keiner Online-Welt. Mit aktiviertem Multiplayer verbindest du dich automatisch.</p>
        <Button size="sm" icon="globe" onClick={() => useUiStore.getState().openPanel({ id: 'account', tab: 'cloud' })}>
          Multiplayer-Einstellungen
        </Button>
      </div>
    );
  return (
    <>
      <p className="small">
        Welt {room.instanceNo} · {players.length + 1}/{room.capacity} Spieler
      </p>
      {players.length ? (
        <ul className="player-list">
          {players.map((p) => (
            <li key={p.uid} className="player-card">
              <button type="button" className="player-portrait" onClick={() => useUiStore.getState().openPanel({ id: 'playerProfile', playerId: p.uid })}>
                <CharacterPreview appearance={p.appearance} scale={1.25} anim="idle" animate={false} shadow={false} />
              </button>
              <div className="player-info">
                <div className="player-name">
                  <RankBadge tier={p.tier} size={18} />
                  {p.club_tag && <span className="club-tag">[{p.club_tag}]</span>}
                  <strong>{p.name}</strong>
                  <span className="muted small">@{p.username}</span>
                </div>
                <div className="player-meta">
                  <span className="lv-chip">Lv {p.level}</span>
                  {titleName(p.title) && <span className="title-chip">{titleName(p.title)}</span>}
                  {friends.includes(p.uid) && <span className="tag tag-friend">Freund</span>}
                </div>
                <div className="presence presence-on">
                  <span className="presence-dot" />
                  {STATUS_LABELS[p.status] ?? 'Online'} · {MAP_LABELS[p.map] ?? p.map}
                  {p.activity?.startsWith('train') ? ' · trainiert' : p.activity === 'jog' ? ' · joggt' : ''}
                </div>
              </div>
              <div className="player-actions">
                {!friends.includes(p.uid) && (
                  <Button size="sm" icon="friend_add" onClick={() => void addFriend(p.uid)}>
                    Hinzufügen
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Gerade ist sonst niemand in deiner Welt – die Bewohner von FitTown leisten dir Gesellschaft.</p>
      )}
    </>
  );
}

const STATUS_TEXT: Record<FriendChallenge['status'], string> = {
  pending: 'Wartet auf Antwort',
  active: 'Läuft',
  finished: 'Beendet',
  declined: 'Abgelehnt',
  cancelled: 'Abgebrochen',
};

function ChallengesTab() {
  const me = useOnlineStore((s) => s.user?.id ?? '');
  const res = useRemote(() => api.getFriendChallenges(), []);
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error) return <ErrorBlock error={res.error} onRetry={() => void res.reload()} />;
  const list = res.data ?? [];
  if (!list.length)
    return (
      <div className="empty-state">
        <Icon id="medal" size={44} />
        <p>Noch keine Herausforderungen. Fordere Freunde über „Mehr → Herausfordern“ heraus.</p>
      </div>
    );
  return (
    <ul className="challenge-list">
      {list.map((c) => {
        const mine = c.creator.id === me;
        const other = mine ? c.opponent : c.creator;
        const myScore = mine ? c.creator_score : c.opponent_score;
        const theirScore = mine ? c.opponent_score : c.creator_score;
        const metric = CHALLENGE_METRICS.find((m) => m.id === c.metric);
        const won = c.status === 'finished' && c.winner_id === me;
        return (
          <li key={c.id} className={`challenge-card ${won ? 'challenge-won' : ''}`}>
            <div className="challenge-head">
              <strong>{metric?.label ?? c.metric}</strong>
              <span className={`status status-${c.status === 'active' ? 'active' : c.status === 'finished' ? 'completed' : 'claimed'}`}>{STATUS_TEXT[c.status]}</span>
            </div>
            <div className="challenge-vs">
              <span>Du: {myScore ?? '–'}</span>
              <span className="muted">vs.</span>
              <span>
                {displayName(other)}: {theirScore ?? '–'}
              </span>
            </div>
            {c.ends_at && <div className="muted small">{c.status === 'finished' ? 'Beendet' : 'Endet'} {formatDateTime(c.ends_at)}</div>}
            {c.status === 'finished' && (
              <div className="small">{c.winner_id ? (won ? '🏆 Du hast gewonnen!' : `${displayName(other)} hat gewonnen.`) : 'Unentschieden.'}</div>
            )}
            <div className="button-row">
              {c.status === 'pending' && !mine && (
                <>
                  <Button size="sm" variant="success" onClick={async () => (await runOk(() => api.respondFriendChallenge(c.id, true), 'Challenge angenommen!')) && void res.reload()}>
                    Annehmen
                  </Button>
                  <Button size="sm" variant="ghost" onClick={async () => (await runOk(() => api.respondFriendChallenge(c.id, false))) && void res.reload()}>
                    Ablehnen
                  </Button>
                </>
              )}
              {c.status === 'finished' && !c.reward_claimed && (
                <Button
                  size="sm"
                  variant="primary"
                  icon="star"
                  onClick={async () => {
                    const r = await runAction(() => api.claimFriendChallengeReward(c.id));
                    if (r) {
                      useGameStore.getState().applyLocalReward(r.reward, `fchallenge:${c.id}`, 'Challenge-Belohnung erhalten!');
                      void res.reload();
                    }
                  }}
                >
                  Belohnung abholen
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function BlockedTab() {
  const blocked = useOnlineStore((s) => s.social?.blocked ?? null);
  if (!blocked) return <SocialLoading />;
  if (!blocked.length) return <p className="muted small">Du hast niemanden blockiert.</p>;
  return (
    <ul className="player-list">
      {blocked.map((p) => (
        <PlayerCard
          key={p.id}
          player={p}
          showPresence={false}
          actions={
            <Button size="sm" onClick={() => void unblock(p.id)}>
              Freigeben
            </Button>
          }
        />
      ))}
    </ul>
  );
}

export function SocialPanel({ tab: initial }: { tab?: string }) {
  const [tab, setTab] = useState<SocialTab>((['friends', 'requests', 'search', 'here', 'challenges', 'blocked'] as SocialTab[]).includes(initial as SocialTab) ? (initial as SocialTab) : 'friends');
  const counts = useOnlineStore(
    useShallow((s) => ({
      incoming: s.social?.incoming.length ?? 0,
      online: s.social?.friends.filter((f) => f.presence?.online).length ?? 0,
      here: Object.keys(s.players).length,
      unread: s.unread,
    })),
  );
  const ready = useOnlineStore((s) => s.status === 'ready');
  useEffect(() => {
    if (ready) void refreshSocial();
  }, [ready]);
  const tabs = useMemo(
    () => [
      { id: 'friends' as const, label: 'Freunde', icon: 'friends', badge: counts.online || undefined },
      { id: 'requests' as const, label: 'Anfragen', icon: 'friend_add', badge: counts.incoming || undefined },
      { id: 'search' as const, label: 'Suche', icon: 'compass' },
      { id: 'here' as const, label: 'In dieser Welt', icon: 'globe', badge: counts.here || undefined },
      { id: 'challenges' as const, label: 'Challenges', icon: 'medal' },
      { id: 'blocked' as const, label: 'Blockiert', icon: 'block' },
    ],
    [counts.online, counts.incoming, counts.here],
  );
  return (
    <Panel
      title="Social"
      icon="friends"
      wide
      subtitle={
        ready ? (
          <button type="button" className="link-btn" onClick={() => useUiStore.getState().openPanel({ id: 'notifications' })}>
            <Icon id="bell" size={14} /> Benachrichtigungen{counts.unread ? ` (${counts.unread})` : ''}
          </button>
        ) : (
          'Freunde, Anfragen, Challenges'
        )
      }
    >
      <OnlineGate feature="Freunde & Social">
        <Tabs tabs={tabs} value={tab} onChange={setTab} className="tabs-scroll" />
        <div className="social-body">
          {tab === 'friends' && <FriendsTab />}
          {tab === 'requests' && <RequestsTab />}
          {tab === 'search' && <SearchTab />}
          {tab === 'here' && <HereTab />}
          {tab === 'challenges' && <ChallengesTab />}
          {tab === 'blocked' && <BlockedTab />}
        </div>
      </OnlineGate>
    </Panel>
  );
}
