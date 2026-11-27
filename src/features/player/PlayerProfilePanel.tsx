/**
 * Öffentliches Spielerprofil (respektiert die Privatsphäre-Einstellungen des Spielers – serverseitig gefiltert).
 */
import { Button } from '../../components/Button';
import { CharacterPreview } from '../../components/CharacterPreview';
import { Icon } from '../../components/Icon';
import { LeagueBadge, RankBadge } from '../../components/RankBadge';
import { Panel } from '../../components/Panel';
import { ACHIEVEMENT_MAP, RARITY_INFO } from '../../data/achievements';
import { CAREER_TIER_MAP, type CareerTierId } from '../../data/career';
import { getPublicProfile } from '../../online/api';
import { joinFriendWorld } from '../../online/social';
import { useOnlineStore } from '../../stores/onlineStore';
import { displayName, formatDateTime, formatPlaySeconds, LEAGUE_NAMES, presenceText, titleColor, titleName } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { useRemote } from '../online/useRemote';
import { useSocialDialogs } from '../social/dialogs';
import { acceptRequestFrom, addFriend, blockConfirm, inviteToActivity, removeFriendConfirm, unblock } from '../social/playerActions';

const RECORD_LABELS: Record<string, string> = {
  best_bench: 'Bankdrücken',
  best_lat: 'Latzug',
  best_curl: 'Bizepscurls',
  best_lap: 'Schnellste Runde',
  best_treadmill_distance: 'Laufband-Satz',
  best_minigame_score: 'Minigame-Wertung',
};

function Content({ playerId }: { playerId: string }) {
  const me = useOnlineStore((s) => s.user?.id);
  const myRoom = useOnlineStore((s) => s.room?.roomId ?? null);
  const res = useRemote(() => getPublicProfile(playerId), [playerId]);
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error || !res.data) return <ErrorBlock error={res.error ?? 'Profil nicht gefunden.'} onRetry={() => void res.reload()} />;
  const p = res.data;
  const name = displayName(p);
  const tier = CAREER_TIER_MAP[p.career_tier as CareerTierId] ?? CAREER_TIER_MAP.rookie;
  const pres = presenceText(p.presence);
  const self = p.id === me || p.relation === 'self';
  const reload = () => void res.reload();
  return (
    <div className="pprofile">
      <div className="profile-hero">
        <div className="profile-hero-portrait">
          <CharacterPreview appearance={p.appearance} scale={3} anim="idle" />
        </div>
        <div className="profile-hero-info">
          <div className="hero-name">
            <RankBadge tier={p.career_tier} size={30} shine />
            <strong>{name}</strong>
          </div>
          <div className="muted">@{p.username}</div>
          {titleName(p.title) && (
            <div className="hero-title" style={{ color: titleColor(p.title) }}>
              „{titleName(p.title)}“
            </div>
          )}
          <div className="hero-chips">
            <span className="lv-chip">Level {p.level}</span>
            <span className="tag" style={{ borderColor: tier.colorDark }}>
              {tier.name}
            </span>
            {p.prestige > 0 && <span className="prestige-chip">Prestige {p.prestige}</span>}
            {p.club && (
              <span className="club-tag">
                [{p.club.tag}] {p.club.name}
              </span>
            )}
          </div>
          <div className={`presence ${pres.online ? 'presence-on' : ''}`}>
            <span className="presence-dot" />
            {pres.text}
          </div>
          <div className="muted small">
            Dabei seit {formatDateTime(p.created_at)} · Spielzeit {formatPlaySeconds(p.play_seconds)}
          </div>
        </div>
      </div>

      {!self && (
        <div className="button-row">
          {p.relation === 'none' && (
            <Button variant="primary" icon="friend_add" onClick={async () => (await addFriend(p.id)) && reload()}>
              Freund hinzufügen
            </Button>
          )}
          {p.relation === 'request_received' && (
            <Button variant="success" icon="friend_add" onClick={async () => (await acceptRequestFrom(p.id), reload())}>
              Anfrage annehmen
            </Button>
          )}
          {p.relation === 'request_sent' && <span className="tag">Anfrage gesendet</span>}
          {p.relation === 'friend' && p.presence?.online && p.presence.room_id && p.presence.room_id !== myRoom && (
            <Button variant="success" icon="globe" onClick={() => void joinFriendWorld(p.id)}>
              Welt beitreten
            </Button>
          )}
          {p.relation !== 'blocked' && (
            <>
              <Button icon="dumbbell" onClick={() => void inviteToActivity(p.id, 'training')}>
                Training
              </Button>
              <Button icon="shoe" onClick={() => void inviteToActivity(p.id, 'jogging')}>
                Joggen
              </Button>
            </>
          )}
          {p.relation === 'friend' && (
            <Button icon="medal" onClick={() => useSocialDialogs.getState().set({ challenge: { id: p.id, name } })}>
              Herausfordern
            </Button>
          )}
          {p.relation === 'friend' && (
            <Button variant="ghost" onClick={() => removeFriendConfirm(p.id, name)}>
              Entfernen
            </Button>
          )}
          {p.relation === 'blocked' ? (
            <Button onClick={async () => (await unblock(p.id), reload())}>Blockierung aufheben</Button>
          ) : (
            <Button variant="ghost" onClick={() => blockConfirm(p.id, name, reload)}>
              Blockieren
            </Button>
          )}
          <Button variant="ghost" onClick={() => useSocialDialogs.getState().set({ report: { id: p.id, name } })}>
            Melden
          </Button>
        </div>
      )}

      {!p.stats ? (
        <div className="locked-note">
          <Icon id="lock" size={18} /> Dieses Profil ist privat. Statistiken sind nur für Freunde sichtbar.
        </div>
      ) : (
        <>
          <h3 className="section-title">
            <Icon id="stats" size={20} /> Verifizierte Statistiken
          </h3>
          <div className="stat-tiles">
            <div className="stat-tile">
              <span>Sätze</span>
              <strong>{p.stats.total_sets}</strong>
            </div>
            <div className="stat-tile">
              <span>Wiederholungen</span>
              <strong>{p.stats.total_reps}</strong>
            </div>
            <div className="stat-tile">
              <span>Runden</span>
              <strong>{p.stats.laps}</strong>
            </div>
            <div className="stat-tile">
              <span>Laufstrecke</span>
              <strong>{(p.stats.jog_distance / 1000).toFixed(1)} km</strong>
            </div>
            <div className="stat-tile">
              <span>Challenges</span>
              <strong>{p.stats.challenges_completed}</strong>
            </div>
            <div className="stat-tile">
              <span>Achievements</span>
              <strong>{p.stats.achievements_verified}</strong>
            </div>
          </div>
          {p.records && p.records.length > 0 && (
            <>
              <h3 className="section-title">
                <Icon id="trophy" size={20} /> Persönliche Rekorde
              </h3>
              <ul className="record-list">
                {p.records.map((r) => (
                  <li key={r.key}>
                    <Icon id="trophy" size={16} /> {RECORD_LABELS[r.key] ?? r.key}: <strong>{r.key.includes('lap') ? `${r.value.toFixed(1)} s` : r.key.includes('distance') ? `${r.value} m` : r.key.includes('score') ? r.value : `${r.value} kg`}</strong>
                    <span className="muted small">{formatDateTime(r.achieved_at)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {p.achievements && p.achievements.length > 0 && (
            <>
              <h3 className="section-title">
                <Icon id="medal" size={20} /> Achievements ({p.achievements.length})
              </h3>
              <div className="ach-mini">
                {p.achievements.map((id) => {
                  const a = ACHIEVEMENT_MAP[id];
                  if (!a) return null;
                  return (
                    <span key={id} className="ach-chip" style={{ borderColor: RARITY_INFO[a.rarity].color }} title={`${a.name} – ${a.description}`}>
                      <Icon id={a.icon} size={18} /> {a.name}
                    </span>
                  );
                })}
              </div>
            </>
          )}
          {p.season_history && p.season_history.length > 0 && (
            <>
              <h3 className="section-title">
                <Icon id="season" size={20} /> Saison-Archiv
              </h3>
              <ul className="record-list">
                {p.season_history.map((s) => (
                  <li key={s.season_id}>
                    <LeagueBadge league={s.league} size={20} /> {s.name}: {LEAGUE_NAMES[s.league]} · {s.points} Pkt.{s.rank ? ` · Platz ${s.rank}` : ''}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

export function PlayerProfilePanel({ playerId }: { playerId?: string }) {
  return (
    <Panel title="Spielerprofil" icon="profile" wide>
      <OnlineGate feature="Spielerprofile">{playerId ? <Content playerId={playerId} /> : <p className="muted">Kein Spieler ausgewählt.</p>}</OnlineGate>
    </Panel>
  );
}
