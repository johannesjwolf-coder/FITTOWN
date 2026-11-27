/**
 * Clubs: suchen, gründen, beitreten/anfragen, eigener Club mit Mitgliedern, Rollen, Anfragen, Einladungen,
 * Wochenziel, Bearbeiten, Verlassen/Auflösen – plus Club-Rangliste.
 */
import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { PlayerCard } from '../../components/PlayerCard';
import { Tabs } from '../../components/Tabs';
import * as api from '../../online/api';
import { refreshAccount, refreshCounters } from '../../online/auth';
import { errorMessage } from '../../online/errors';
import type { ClubDetails, ClubLogo, ClubMember, ClubRole, ClubSummary, LeaderboardPeriod } from '../../online/types';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { ClubRows } from '../leaderboards/LeaderboardsPanel';
import { displayName, formatDateTime } from '../online/format';
import { ErrorBlock, LoadingBlock, OnlineGate } from '../online/OnlineGate';
import { runAction, useRemote } from '../online/useRemote';

export const CLUB_ICONS = [
  'club_dumbbell',
  'club_heart',
  'club_flame',
  'club_star',
  'club_leaf',
  'club_bolt',
  'club_shoe',
  'club_crown',
  'club_wave',
  'club_mountain',
  'club_paw',
  'club_sun',
];
const CLUB_COLORS = ['#f2c94c', '#6fbf73', '#5c9bd6', '#d0573f', '#9b7fc9', '#e98fb0', '#e8904a', '#3f7a52', '#34497a', '#f4ead2'];
const ROLE_LABEL: Record<ClubRole, string> = { owner: 'Leitung', admin: 'Admin', member: 'Mitglied' };
const ROLE_ORDER: Record<ClubRole, number> = { owner: 0, admin: 1, member: 2 };

type Tab = 'mine' | 'browse' | 'create' | 'ranking';

export function ClubLogoBadge({ logo, size = 22, large }: { logo: ClubLogo; size?: number; large?: boolean }) {
  return (
    <span className={`club-logo ${large ? 'club-logo-lg' : ''}`} style={{ background: logo.color }}>
      <Icon id={logo.icon} size={large ? 48 : size} />
    </span>
  );
}

function ClubRow({ club, action, onOpen }: { club: ClubSummary; action?: React.ReactNode; onOpen: () => void }) {
  return (
    <li className="club-row">
      <button type="button" className="lb-player" onClick={onOpen} aria-label={`Club ${club.name} ansehen`}>
        <ClubLogoBadge logo={club.logo} />
        <span className="club-row-info">
          <span className="lb-line">
            <span className="club-tag">[{club.tag}]</span>
            <strong>{club.name}</strong>
          </span>
          {club.description && <span className="small">{club.description}</span>}
          <span className="muted small">
            Lv {club.level} · {club.members}/{club.max_members} Mitglieder · {club.visibility === 'public' ? 'Öffentlich' : 'Auf Anfrage'}
          </span>
        </span>
      </button>
      {action}
    </li>
  );
}

async function joinOrRequest(club: ClubSummary, after?: () => void) {
  const r = await runAction(() => api.joinClub(club.id));
  if (!r) return;
  if (r.status === 'joined') {
    useUiStore.getState().toast(`Willkommen bei ${club.name}!`, 'success', 'club');
    await refreshAccount();
    void refreshCounters();
  } else {
    useUiStore.getState().toast('Beitrittsanfrage gesendet – die Club-Leitung entscheidet.', 'info', 'club');
  }
  after?.();
}

// ───────────── Clubs finden ─────────────

function BrowseTab({ inClub, onOpen }: { inClub: boolean; onOpen: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 350);
    return () => window.clearTimeout(t);
  }, [q]);
  const res = useRemote(() => api.searchClubs(query, 30), [query]);
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <>
      <div className="search-row">
        <Icon id="compass" size={22} />
        <input className="text-input" placeholder="Club-Name oder Kürzel suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {inClub && <p className="muted small">Du bist bereits in einem Club. Um zu wechseln, verlasse zuerst deinen aktuellen Club.</p>}
      {res.loading && !res.data ? (
        <LoadingBlock text="Suche Clubs …" />
      ) : res.error ? (
        <ErrorBlock error={res.error} onRetry={() => void res.reload()} />
      ) : !res.data?.length ? (
        <div className="empty-state">
          <Icon id="club" size={44} />
          <p>{query ? 'Kein Club gefunden.' : 'Noch keine Clubs – gründe den ersten!'}</p>
        </div>
      ) : (
        <ul className="club-list">
          {res.data.map((c) => {
            const full = c.members >= c.max_members;
            return (
              <ClubRow
                key={c.id}
                club={c}
                onOpen={() => onOpen(c.id)}
                action={
                  !inClub && (
                    <Button
                      size="sm"
                      variant={c.visibility === 'public' ? 'primary' : 'secondary'}
                      disabled={full || busy === c.id}
                      title={full ? 'Dieser Club ist voll' : undefined}
                      onClick={async () => {
                        setBusy(c.id);
                        await joinOrRequest(c, () => void res.reload());
                        setBusy(null);
                      }}
                    >
                      {full ? 'Voll' : c.visibility === 'public' ? 'Beitreten' : 'Anfragen'}
                    </Button>
                  )
                }
              />
            );
          })}
        </ul>
      )}
    </>
  );
}

// ───────────── Club gründen ─────────────

function LogoPicker({ logo, onChange }: { logo: ClubLogo; onChange: (l: ClubLogo) => void }) {
  return (
    <>
      <div className="logo-picker" role="radiogroup" aria-label="Logo">
        {CLUB_ICONS.map((icon) => (
          <button
            key={icon}
            type="button"
            role="radio"
            aria-checked={logo.icon === icon}
            className={`logo-pick ${logo.icon === icon ? 'logo-pick-on' : ''}`}
            onClick={() => onChange({ ...logo, icon })}
          >
            <Icon id={icon} size={28} />
          </button>
        ))}
      </div>
      <div className="swatches" role="radiogroup" aria-label="Farbe">
        {CLUB_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={logo.color === color}
            aria-label={`Farbe ${color}`}
            className={`swatch ${logo.color === color ? 'swatch-active' : ''}`}
            style={{ background: color }}
            onClick={() => onChange({ ...logo, color })}
          />
        ))}
      </div>
    </>
  );
}

function CreateTab({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [desc, setDesc] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [logo, setLogo] = useState<ClubLogo>({ icon: 'club_dumbbell', color: '#f2c94c' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameOk = name.trim().length >= 3 && name.trim().length <= 24;
  const tagOk = /^[A-Z0-9]{2,5}$/.test(tag);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameOk || !tagOk) {
      setError('Name: 3–24 Zeichen · Kürzel: 2–5 Buchstaben oder Zahlen.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createClub(name.trim(), tag, logo, desc.trim(), visibility);
      useUiStore.getState().toast(`Club „${name.trim()}“ gegründet!`, 'success', 'club');
      await refreshAccount();
      void refreshCounters();
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <div className="club-form-preview">
        <ClubLogoBadge logo={logo} size={26} />
        <span className="club-tag">[{tag || 'TAG'}]</span>
        <strong>{name.trim() || 'Dein Club'}</strong>
      </div>
      <label className="form-field">
        <span className="form-label">Name</span>
        <input className="text-input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="z. B. Parkläufer" />
        <span className="form-hint">3–24 Zeichen, eindeutig.</span>
      </label>
      <label className="form-field">
        <span className="form-label">Kürzel</span>
        <input className="text-input" value={tag} maxLength={5} onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="PARK" />
        <span className="form-hint">2–5 Buchstaben oder Zahlen – erscheint vor den Namen eurer Mitglieder.</span>
      </label>
      <div className="form-field">
        <span className="form-label">Logo & Farbe</span>
        <LogoPicker logo={logo} onChange={setLogo} />
      </div>
      <label className="form-field">
        <span className="form-label">Beschreibung (optional)</span>
        <textarea className="text-input" rows={2} maxLength={200} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Wer seid ihr, was trainiert ihr?" />
      </label>
      <div className="setting-row">
        <span className="setting-label">Beitritt</span>
        <div className="segmented" role="radiogroup" aria-label="Beitritt">
          <button type="button" role="radio" aria-checked={visibility === 'public'} className={visibility === 'public' ? 'seg-active' : ''} onClick={() => setVisibility('public')}>
            Offen
          </button>
          <button type="button" role="radio" aria-checked={visibility === 'private'} className={visibility === 'private' ? 'seg-active' : ''} onClick={() => setVisibility('private')}>
            Auf Anfrage
          </button>
        </div>
      </div>
      {error && <div className="form-error">{error}</div>}
      <Button type="submit" variant="primary" icon="club" disabled={busy || !nameOk || !tagOk}>
        Club gründen
      </Button>
    </form>
  );
}

// ───────────── Club-Ansicht ─────────────

function MemberManage({ m, myRole, clubName, reload }: { m: ClubMember; myRole: ClubRole; clubName: string; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const name = displayName(m.player);
  const ui = useUiStore.getState;
  const canKick = myRole === 'owner' || (myRole === 'admin' && m.role === 'member');
  const isOwner = myRole === 'owner';
  if (!canKick && !isOwner) return null;
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setOpen(false);
    if ((await runAction(fn, ok)) !== null) reload();
  };
  return (
    <div className="friend-actions">
      <Button size="sm" icon="settings" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Verwalten
      </Button>
      {open && (
        <div className="friend-more">
          {isOwner && m.role === 'member' && (
            <Button size="sm" icon="star" onClick={() => void act(() => api.setClubRole(m.player.id, 'admin'), `${name} ist jetzt Admin.`)}>
              Zum Admin machen
            </Button>
          )}
          {isOwner && m.role === 'admin' && (
            <Button size="sm" icon="profile" onClick={() => void act(() => api.setClubRole(m.player.id, 'member'), `${name} ist jetzt Mitglied.`)}>
              Zum Mitglied machen
            </Button>
          )}
          {isOwner && (
            <Button
              size="sm"
              icon="badge_gold"
              onClick={() => {
                setOpen(false);
                ui().askConfirm({
                  title: 'Club-Leitung übergeben?',
                  text: `${name} wird neue Leitung von ${clubName}. Du wirst Admin.`,
                  confirmLabel: 'Übergeben',
                  onConfirm: async () => {
                    if ((await runAction(() => api.transferClubOwnership(m.player.id), 'Club-Leitung übergeben.')) !== null) reload();
                  },
                });
              }}
            >
              Leitung übergeben
            </Button>
          )}
          {canKick && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setOpen(false);
                ui().askConfirm({
                  title: `${name} entfernen?`,
                  text: `${name} wird aus ${clubName} entfernt.`,
                  confirmLabel: 'Entfernen',
                  danger: true,
                  onConfirm: async () => {
                    if ((await runAction(() => api.kickClubMember(m.player.id), `${name} wurde entfernt.`)) !== null) reload();
                  },
                });
              }}
            >
              Aus dem Club entfernen
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function InviteBox({ club }: { club: ClubDetails }) {
  const friends = useOnlineStore(useShallow((s) => s.social?.friends ?? []));
  const memberIds = useMemo(() => new Set(club.members.map((m) => m.player.id)), [club.members]);
  const candidates = friends.filter((f) => !memberIds.has(f.id) && !f.club_tag);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 350);
    return () => window.clearTimeout(t);
  }, [q]);
  const res = useRemote(() => api.searchPlayers(query, 8), [query], query.length >= 2);
  const invite = async (id: string) => {
    if ((await runAction(() => api.inviteToClub(id), 'Club-Einladung gesendet.')) !== null) setSent((s) => [...s, id]);
  };
  return (
    <>
      {candidates.length > 0 && (
        <>
          <p className="small">Freunde ohne Club:</p>
          <div className="invite-chips">
            {candidates.slice(0, 10).map((f) => (
              <button key={f.id} type="button" className="chip" disabled={sent.includes(f.id)} onClick={() => void invite(f.id)}>
                <Icon id="friend_add" size={14} /> {displayName(f)}
                {sent.includes(f.id) ? ' ✓' : ''}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="search-row">
        <Icon id="compass" size={20} />
        <input className="text-input" placeholder="Spieler suchen (Benutzername) …" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {query.length >= 2 &&
        (res.loading ? (
          <LoadingBlock text="Suche …" />
        ) : res.error ? (
          <ErrorBlock error={res.error} onRetry={() => void res.reload()} />
        ) : res.data?.length ? (
          <ul className="player-list">
            {res.data
              .filter((p) => p.relation !== 'self')
              .map((p) => (
                <PlayerCard
                  key={p.id}
                  player={p}
                  showPresence={false}
                  actions={
                    memberIds.has(p.id) ? (
                      <span className="tag">Mitglied</span>
                    ) : (
                      <Button size="sm" icon="club" disabled={sent.includes(p.id)} onClick={() => void invite(p.id)}>
                        {sent.includes(p.id) ? 'Eingeladen' : 'Einladen'}
                      </Button>
                    )
                  }
                />
              ))}
          </ul>
        ) : (
          <p className="muted small">Niemand gefunden.</p>
        ))}
    </>
  );
}

function EditBox({ club, reload }: { club: ClubDetails; reload: () => void }) {
  const [desc, setDesc] = useState(club.club.description);
  const [visibility, setVisibility] = useState(club.club.visibility);
  const [logo, setLogo] = useState<ClubLogo>(club.club.logo);
  const [busy, setBusy] = useState(false);
  const dirty = desc !== club.club.description || visibility !== club.club.visibility || logo.icon !== club.club.logo.icon || logo.color !== club.club.logo.color;
  return (
    <div className="account-form">
      <div className="form-field">
        <span className="form-label">Logo & Farbe</span>
        <LogoPicker logo={logo} onChange={setLogo} />
      </div>
      <label className="form-field">
        <span className="form-label">Beschreibung</span>
        <textarea className="text-input" rows={2} maxLength={200} value={desc} onChange={(e) => setDesc(e.target.value)} />
      </label>
      <div className="setting-row">
        <span className="setting-label">Beitritt</span>
        <div className="segmented" role="radiogroup" aria-label="Beitritt">
          <button type="button" className={visibility === 'public' ? 'seg-active' : ''} onClick={() => setVisibility('public')}>
            Offen
          </button>
          <button type="button" className={visibility === 'private' ? 'seg-active' : ''} onClick={() => setVisibility('private')}>
            Auf Anfrage
          </button>
        </div>
      </div>
      <Button
        variant="primary"
        icon="save"
        disabled={!dirty || busy}
        onClick={async () => {
          setBusy(true);
          const r = await runAction(() => api.updateClub({ description: desc.trim(), visibility, logo }), 'Club aktualisiert.');
          setBusy(false);
          if (r !== null) {
            reload();
            void refreshAccount();
          }
        }}
      >
        Speichern
      </Button>
    </div>
  );
}

function ClubView({ clubId, myClubId, onBack, onLeft }: { clubId: string; myClubId: string | null; onBack?: () => void; onLeft: () => void }) {
  const me = useOnlineStore((s) => s.user?.id ?? '');
  const res = useRemote(() => api.getClub(clubId), [clubId]);
  const [section, setSection] = useState<'members' | 'invite' | 'edit'>('members');
  const [busy, setBusy] = useState(false);
  const ui = useUiStore.getState;
  if (res.loading && !res.data) return <LoadingBlock />;
  if (res.error || !res.data) return <ErrorBlock error={res.error ?? 'Club nicht gefunden.'} onRetry={() => void res.reload()} />;
  const d = res.data;
  const c = d.club;
  const reload = () => void res.reload();
  const myRole = d.my_role;
  const isMember = Boolean(myRole);
  const isAdmin = myRole === 'owner' || myRole === 'admin';
  const members = [...d.members].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || b.weekly_points - a.weekly_points);
  const full = c.members >= c.max_members;
  const ownerAlone = myRole === 'owner' && d.members.length <= 1;

  const leave = () =>
    ui().askConfirm({
      title: ownerAlone ? 'Club verlassen und auflösen?' : `${c.name} verlassen?`,
      text: ownerAlone ? 'Du bist das einzige Mitglied – der Club wird dabei aufgelöst.' : 'Du kannst später wieder beitreten oder einen anderen Club wählen.',
      confirmLabel: 'Verlassen',
      danger: true,
      onConfirm: async () => {
        if ((await runAction(() => api.leaveClub(), 'Du hast den Club verlassen.')) !== null) {
          await refreshAccount();
          onLeft();
        }
      },
    });
  const disband = () =>
    ui().askConfirm({
      title: `${c.name} auflösen?`,
      text: 'Alle Mitglieder verlieren ihre Mitgliedschaft. Das kann nicht rückgängig gemacht werden.',
      confirmLabel: 'Endgültig auflösen',
      danger: true,
      onConfirm: async () => {
        if ((await runAction(() => api.disbandClub(), 'Club aufgelöst.')) !== null) {
          await refreshAccount();
          onLeft();
        }
      },
    });

  return (
    <div>
      {onBack && (
        <Button size="sm" variant="ghost" onClick={onBack}>
          ‹ Zurück
        </Button>
      )}
      <div className="club-hero" style={{ ['--club' as string]: c.logo.color }}>
        <ClubLogoBadge logo={c.logo} large />
        <div className="club-hero-info">
          <div className="club-hero-name">
            <span className="club-tag">[{c.tag}]</span>
            {c.name}
          </div>
          <div className="hero-chips">
            <span className="lv-chip">Club-Level {c.level}</span>
            <span className="tag">
              {c.members}/{c.max_members} Mitglieder
            </span>
            <span className="tag">{c.visibility === 'public' ? 'Offen' : 'Auf Anfrage'}</span>
            {myRole && <span className={`role-tag role-${myRole}`}>Du: {ROLE_LABEL[myRole]}</span>}
          </div>
          <div className="muted small">{c.xp.toLocaleString('de-CH')} Club-XP · Club-XP entstehen aus den Wochenpunkten aller Mitglieder</div>
        </div>
      </div>
      {c.description && <p className="club-desc">{c.description}</p>}

      <div className={`weekly-goal ${d.weekly.completed ? 'weekly-done' : ''}`}>
        <div className="weekly-goal-head">
          <strong>
            <Icon id="flag" size={18} /> Wochenziel
          </strong>
          <span className={`status status-${d.weekly.completed ? 'completed' : 'active'}`}>{d.weekly.completed ? 'Geschafft!' : `Woche ${d.weekly.week_key}`}</span>
        </div>
        <div className="objective">
          <span className="small">
            {Math.min(d.weekly.progress, d.weekly.target).toLocaleString('de-CH')}/{d.weekly.target.toLocaleString('de-CH')} Punkte
          </span>
          <Bar value={d.weekly.progress} max={Math.max(1, d.weekly.target)} color={d.weekly.completed ? 'var(--mint)' : 'var(--sky)'} height={10} />
        </div>
        <p className="muted small">Gemeinsam gesammelte, servergeprüfte Saisonpunkte dieser Woche. Jede Aktivität zählt – niemand muss grinden.</p>
      </div>

      {!isMember && (
        <div className="button-row">
          {myClubId ? (
            <p className="muted small">Du bist bereits in einem anderen Club.</p>
          ) : (
            <Button
              variant="primary"
              icon="club"
              disabled={busy || full}
              onClick={async () => {
                setBusy(true);
                await joinOrRequest(c, reload);
                setBusy(false);
              }}
            >
              {full ? 'Club ist voll' : c.visibility === 'public' ? 'Beitreten' : 'Beitritt anfragen'}
            </Button>
          )}
        </div>
      )}

      {isMember && (
        <Tabs
          tabs={[
            { id: 'members' as const, label: 'Mitglieder', icon: 'friends', badge: isAdmin ? d.pending_requests.length || undefined : undefined },
            { id: 'invite' as const, label: 'Einladen', icon: 'friend_add' },
            ...(isAdmin ? [{ id: 'edit' as const, label: 'Bearbeiten', icon: 'settings' }] : []),
          ]}
          value={section}
          onChange={setSection}
        />
      )}

      {(!isMember || section === 'members') && (
        <>
          {isAdmin && d.pending_requests.length > 0 && (
            <>
              <h3 className="section-title">Beitrittsanfragen</h3>
              <ul className="player-list">
                {d.pending_requests.map((r) => (
                  <PlayerCard
                    key={r.id}
                    player={r.player}
                    showPresence={false}
                    sub={<span className="muted small">{formatDateTime(r.created_at)}</span>}
                    actions={
                      <>
                        <Button size="sm" variant="success" onClick={async () => (await runAction(() => api.respondClubRequest(r.id, true), `${displayName(r.player)} ist jetzt Mitglied.`)) !== null && reload()}>
                          Annehmen
                        </Button>
                        <Button size="sm" variant="ghost" onClick={async () => (await runAction(() => api.respondClubRequest(r.id, false))) !== null && reload()}>
                          Ablehnen
                        </Button>
                      </>
                    }
                  />
                ))}
              </ul>
            </>
          )}
          <h3 className="section-title">
            Mitglieder <span className="muted small">({d.members.length})</span>
          </h3>
          {members.length ? (
            <ul className="player-list">
              {members.map((m) => (
                <PlayerCard
                  key={m.player.id}
                  player={m.player}
                  highlight={m.player.id === me}
                  sub={
                    <span className="small">
                      <span className={`role-tag role-${m.role}`}>{ROLE_LABEL[m.role]}</span> · diese Woche {m.weekly_points.toLocaleString('de-CH')} Pkt.
                    </span>
                  }
                  actions={myRole && m.player.id !== me ? <MemberManage m={m} myRole={myRole} clubName={c.name} reload={reload} /> : undefined}
                />
              ))}
            </ul>
          ) : (
            <p className="muted small">Die Mitgliederliste ist nur für Mitglieder sichtbar.</p>
          )}
        </>
      )}
      {isMember && section === 'invite' && <InviteBox club={d} />}
      {isMember && section === 'edit' && isAdmin && <EditBox key={`${c.description}${c.visibility}${c.logo.icon}${c.logo.color}`} club={d} reload={reload} />}

      {isMember && (
        <div className="button-row club-actions">
          {myRole !== 'owner' || ownerAlone ? (
            <Button variant="ghost" icon="logout" onClick={leave}>
              Club verlassen
            </Button>
          ) : (
            <span className="muted small">Als Leitung übergibst du die Leitung zuerst („Verwalten“ → „Leitung übergeben“) oder löst den Club auf.</span>
          )}
          {myRole === 'owner' && (
            <Button variant="danger" size="sm" onClick={disband}>
              Club auflösen
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function RankingTab() {
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  return (
    <>
      <div className="lb-controls">
        <div className="segmented" role="radiogroup" aria-label="Zeitraum">
          {(['week', 'season'] as LeaderboardPeriod[]).map((p) => (
            <button key={p} type="button" className={period === p ? 'seg-active' : ''} onClick={() => setPeriod(p)}>
              {p === 'week' ? 'Woche' : 'Saison'}
            </button>
          ))}
        </div>
      </div>
      <p className="muted small lb-hint">Fair für kleine Clubs: gewertet wird der Durchschnitt der besten 10 aktiven Mitglieder.</p>
      <ClubRows key={period} period={period} />
    </>
  );
}

export function ClubsPanel({ clubId }: { clubId?: string }) {
  const myClubId = useOnlineStore((s) => s.account?.club?.id ?? null);
  const [tab, setTab] = useState<Tab>(myClubId && (!clubId || clubId === myClubId) ? 'mine' : 'browse');
  const [viewId, setViewId] = useState<string | null>(clubId && clubId !== myClubId ? clubId : null);
  const [prevClub, setPrevClub] = useState(myClubId);
  if (prevClub !== myClubId) {
    // Beitritt/Gründung → „Mein Club“, Austritt → „Clubs finden“
    setPrevClub(myClubId);
    setTab(myClubId ? 'mine' : 'browse');
    setViewId(null);
  }
  const tabs = myClubId
    ? [
        { id: 'mine' as const, label: 'Mein Club', icon: 'club' },
        { id: 'browse' as const, label: 'Clubs finden', icon: 'compass' },
        { id: 'ranking' as const, label: 'Rangliste', icon: 'leaderboard' },
      ]
    : [
        { id: 'browse' as const, label: 'Clubs finden', icon: 'compass' },
        { id: 'create' as const, label: 'Gründen', icon: 'star' },
        { id: 'ranking' as const, label: 'Rangliste', icon: 'leaderboard' },
      ];
  const effTab = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
  return (
    <Panel title="Clubs" icon="club" wide subtitle="Gemeinsam trainieren, Wochenziele schaffen, zusammen aufsteigen">
      <OnlineGate feature="Clubs">
        <Tabs
          tabs={tabs}
          value={effTab}
          onChange={(t) => {
            setTab(t);
            setViewId(null);
          }}
        />
        {viewId ? (
          <ClubView key={viewId} clubId={viewId} myClubId={myClubId} onBack={() => setViewId(null)} onLeft={() => setViewId(null)} />
        ) : effTab === 'mine' && myClubId ? (
          <ClubView key={myClubId} clubId={myClubId} myClubId={myClubId} onLeft={() => setTab('browse')} />
        ) : effTab === 'create' ? (
          <CreateTab onCreated={() => setTab('mine')} />
        ) : effTab === 'ranking' ? (
          <RankingTab />
        ) : (
          <BrowseTab inClub={Boolean(myClubId)} onOpen={(id) => (id === myClubId ? setTab('mine') : setViewId(id))} />
        )}
      </OnlineGate>
    </Panel>
  );
}
