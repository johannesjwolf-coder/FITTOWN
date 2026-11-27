/**
 * Konto: Anmelden, Registrieren, E-Mail-Bestätigung, Passwort vergessen/neu setzen, Benutzername,
 * Profil, Privatsphäre, Cloud-Speicherstand, Multiplayer, Abmelden und Konto löschen.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '../../components/Button';
import { CharacterPreview } from '../../components/CharacterPreview';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { RankBadge } from '../../components/RankBadge';
import { Tabs } from '../../components/Tabs';
import * as api from '../../online/api';
import {
  claimUsername,
  deleteAccount,
  refreshAccount,
  requestPasswordReset,
  resendVerification,
  signIn,
  signOut,
  signUp,
  updatePassword,
} from '../../online/auth';
import { scheduleCloudPush } from '../../online/cloudSync';
import { errorMessage } from '../../online/errors';
import { DEFAULT_PRIVACY, type OnlineVisibility, type PlayerStatus, type PrivacySettings } from '../../online/types';
import { useGameStore } from '../../stores/gameStore';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { careerTier } from '../../systems/career';
import { formatPlaySeconds, relativeTime, STATUS_LABELS } from '../online/format';
import { OnlineNotice } from '../online/OnlineGate';

type Msg = { ok: boolean; text: string } | null;

function Message({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return <div className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</div>;
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="form-field">
      <span className="form-label">{label}</span>
      {children}
      {hint && <span className="form-hint">{hint}</span>}
    </label>
  );
}

// ───────────── Gast: Anmelden / Registrieren / Passwort vergessen ─────────────

type GuestTab = 'login' | 'register' | 'forgot';

function GuestForms({ initial }: { initial: GuestTab }) {
  const [tab, setTab] = useState<GuestTab>(initial);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setMsg({ ok: false, text: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
    if (tab !== 'forgot' && password.length < 8) return setMsg({ ok: false, text: 'Das Passwort muss mindestens 8 Zeichen lang sein.' });
    if (tab === 'register' && password !== password2) return setMsg({ ok: false, text: 'Die Passwörter stimmen nicht überein.' });
    setBusy(true);
    const r = tab === 'login' ? await signIn(mail, password) : tab === 'register' ? await signUp(mail, password) : await requestPasswordReset(mail);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok && tab === 'login') useUiStore.getState().toast(r.message, 'success', 'login');
  };

  return (
    <div className="account-guest">
      <div className="account-intro">
        <Icon id="globe" size={40} />
        <div>
          <strong>FitTown Online</strong>
          <p className="muted small">Freunde, Multiplayer, Ranglisten, Saisons, Clubs und Cloud-Speicherstand. Kostenlos – und dein bisheriger Spielstand wird übernommen.</p>
        </div>
      </div>
      <Tabs
        tabs={[
          { id: 'login', label: 'Anmelden', icon: 'login' },
          { id: 'register', label: 'Registrieren', icon: 'friend_add' },
          { id: 'forgot', label: 'Passwort vergessen' },
        ]}
        value={tab}
        onChange={(t) => {
          setTab(t);
          setMsg(null);
        }}
        className="tabs-scroll"
      />
      <form className="account-form" onSubmit={submit} noValidate>
        <Field label="E-Mail">
          <input className="text-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="du@beispiel.ch" />
        </Field>
        {tab !== 'forgot' && (
          <Field label="Passwort" hint={tab === 'register' ? 'Mindestens 8 Zeichen.' : undefined}>
            <input
              className="text-input"
              type="password"
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        {tab === 'register' && (
          <Field label="Passwort wiederholen">
            <input className="text-input" type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
          </Field>
        )}
        <Message msg={msg} />
        <Button type="submit" variant="primary" block icon={tab === 'forgot' ? 'cloud' : 'login'} disabled={busy}>
          {busy ? 'Bitte warten …' : tab === 'login' ? 'Anmelden' : tab === 'register' ? 'Konto erstellen' : 'Link zum Zurücksetzen senden'}
        </Button>
      </form>
      <p className="muted small">Wir zeigen deine E-Mail-Adresse niemals öffentlich an. Gäste spielen ohne Konto weiter – nur ohne Online-Funktionen.</p>
    </div>
  );
}

function VerifyEmail() {
  const email = useOnlineStore((s) => s.user?.email ?? '');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="online-notice">
      <Icon id="bell" size={44} />
      <h3>Bitte bestätige deine E-Mail</h3>
      <p>
        Wir haben einen Bestätigungslink an <strong>{email || 'deine Adresse'}</strong> geschickt. Öffne ihn auf diesem Gerät – danach bist du automatisch
        angemeldet.
      </p>
      <Message msg={msg} />
      <div className="button-row center">
        <Button
          disabled={busy || !email}
          onClick={async () => {
            setBusy(true);
            const r = await resendVerification(email);
            setBusy(false);
            setMsg({ ok: r.ok, text: r.message });
          }}
        >
          Erneut senden
        </Button>
        <Button variant="primary" onClick={() => void refreshAccount()}>
          Ich habe bestätigt
        </Button>
        <Button variant="ghost" onClick={() => void signOut()}>
          Abmelden
        </Button>
      </div>
    </div>
  );
}

function ResetPassword() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) return setMsg({ ok: false, text: 'Das Passwort muss mindestens 8 Zeichen lang sein.' });
    if (pw !== pw2) return setMsg({ ok: false, text: 'Die Passwörter stimmen nicht überein.' });
    setBusy(true);
    const r = await updatePassword(pw);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
  };
  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <h3 className="section-title">
        <Icon id="lock" size={20} /> Neues Passwort festlegen
      </h3>
      <Field label="Neues Passwort" hint="Mindestens 8 Zeichen.">
        <input className="text-input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      </Field>
      <Field label="Passwort wiederholen">
        <input className="text-input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </Field>
      <Message msg={msg} />
      <Button type="submit" variant="primary" block disabled={busy}>
        Passwort speichern
      </Button>
    </form>
  );
}

function ClaimUsername() {
  const gameName = useGameStore((s) => s.game?.player.name ?? '');
  const [username, setUsername] = useState(() => gameName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16));
  const [display, setDisplay] = useState(gameName);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const valid = /^[a-z0-9_]{3,16}$/.test(username);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return setMsg({ ok: false, text: 'Benutzername: 3–16 Zeichen, nur Kleinbuchstaben, Zahlen und _.' });
    if (display.trim().length < 2) return setMsg({ ok: false, text: 'Der Anzeigename muss mindestens 2 Zeichen lang sein.' });
    setBusy(true);
    const r = await claimUsername(username, display.trim());
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) useUiStore.getState().toast(r.message, 'success', 'globe');
  };
  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <h3 className="section-title">
        <Icon id="profile" size={20} /> Wähle deinen Benutzernamen
      </h3>
      <p className="muted small">Dein Benutzername ist eindeutig und öffentlich sichtbar (z. B. in Ranglisten). Er kann nicht geändert werden.</p>
      <Field label="Benutzername" hint="3–16 Zeichen: a–z, 0–9 und _">
        <div className="input-prefix">
          <span>@</span>
          <input className="text-input" value={username} maxLength={16} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
        </div>
      </Field>
      <Field label="Anzeigename" hint="So heisst du über deinem Charakter (2–24 Zeichen).">
        <input className="text-input" value={display} maxLength={24} onChange={(e) => setDisplay(e.target.value)} />
      </Field>
      <Message msg={msg} />
      <Button type="submit" variant="primary" block disabled={busy || !valid}>
        Los geht&apos;s
      </Button>
      <Button variant="ghost" block onClick={() => void signOut()}>
        Abmelden
      </Button>
    </form>
  );
}

// ───────────── Angemeldet ─────────────

function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="setting-row">
      <span className="setting-label">
        {label}
        {hint && <small className="muted setting-hint">{hint}</small>}
      </span>
      <button type="button" role="switch" aria-checked={value} aria-label={label} className={`switch ${value ? 'on' : ''}`} onClick={() => onChange(!value)}>
        <span />
      </button>
    </div>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="setting-row">
      <span className="setting-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={o.id === value} className={o.id === value ? 'seg-active' : ''} onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const VIS: { id: OnlineVisibility; label: string }[] = [
  { id: 'everyone', label: 'Alle' },
  { id: 'friends', label: 'Freunde' },
  { id: 'nobody', label: 'Niemand' },
];

async function saveProfile(patch: Parameters<typeof api.updateProfile>[0], okText = 'Gespeichert.') {
  try {
    const profile = await api.updateProfile(patch);
    const s = useOnlineStore.getState();
    s.set({ profile, account: s.account ? { ...s.account, profile } : s.account });
    useUiStore.getState().toast(okText, 'success');
  } catch (e) {
    useUiStore.getState().toast(errorMessage(e), 'error');
  }
}

function ProfileTab() {
  const profile = useOnlineStore((s) => s.profile);
  const email = useOnlineStore((s) => s.user?.email ?? '');
  const club = useOnlineStore((s) => s.account?.club ?? null);
  const stats = useOnlineStore((s) => s.account?.stats ?? null);
  const tier = useGameStore((s) => (s.game ? careerTier(s.game).id : (profile?.career_tier ?? 'rookie')));
  const [display, setDisplay] = useState(profile?.display_name ?? '');
  if (!profile) return null;
  const status = profile.status;
  return (
    <div className="account-profile">
      <div className="profile-hero">
        <div className="profile-hero-portrait">
          <CharacterPreview appearance={profile.appearance} scale={3} anim="idle" />
        </div>
        <div className="profile-hero-info">
          <div className="hero-name">
            <RankBadge tier={tier} size={28} shine />
            <strong>{profile.display_name}</strong>
          </div>
          <div className="muted">@{profile.username}</div>
          <div className="hero-chips">
            <span className="lv-chip">Ranglisten-Level {profile.level}</span>
            {club && (
              <span className="club-tag">
                [{club.tag}] {club.name}
              </span>
            )}
          </div>
          <div className="muted small">
            {email} · nur für dich sichtbar
            <br />
            Spielzeit online: {formatPlaySeconds(profile.play_seconds)}
            {stats ? ` · ${stats.total_sets} verifizierte Sätze` : ''}
          </div>
        </div>
      </div>
      <h3 className="section-title">Status</h3>
      <div className="segmented status-seg" role="radiogroup" aria-label="Eigener Status">
        {(['online', 'busy', 'invisible'] as PlayerStatus[]).map((st) => (
          <button
            key={st}
            type="button"
            role="radio"
            aria-checked={status === st}
            className={status === st ? 'seg-active' : ''}
            onClick={() => void saveProfile({ status: st }, `Status: ${STATUS_LABELS[st]}`)}
          >
            {STATUS_LABELS[st]}
          </button>
        ))}
      </div>
      <p className="muted small">„Unsichtbar“: Du siehst andere Spieler, aber niemand sieht dich in der Welt oder in der Freundesliste online.</p>
      <h3 className="section-title">Anzeigename</h3>
      <div className="inline-form">
        <input className="text-input" value={display} maxLength={24} onChange={(e) => setDisplay(e.target.value)} />
        <Button disabled={display.trim().length < 2 || display.trim() === profile.display_name} onClick={() => void saveProfile({ displayName: display.trim() })}>
          Speichern
        </Button>
      </div>
      <p className="muted small">Dein Aussehen wird automatisch mit deinem Charakter synchronisiert. Titel wählst du in „Road to Legend“.</p>
    </div>
  );
}

function PrivacyTab() {
  const privacy = useOnlineStore(useShallow((s) => s.profile?.privacy ?? DEFAULT_PRIVACY));
  const update = (patch: Partial<PrivacySettings>) => void saveProfile({ privacy: { ...privacy, ...patch } }, 'Privatsphäre gespeichert.');
  return (
    <section className="settings-section">
      <Segmented label="Online-Status sehen dürfen" value={privacy.online_status} options={VIS} onChange={(v) => update({ online_status: v })} />
      <Segmented label="Einladungen von" value={privacy.invites} options={VIS} onChange={(v) => update({ invites: v })} />
      <Segmented
        label="Freundschaftsanfragen"
        value={privacy.friend_requests}
        options={[
          { id: 'everyone', label: 'Erlaubt' },
          { id: 'nobody', label: 'Aus' },
        ]}
        onChange={(v) => update({ friend_requests: v })}
      />
      <Toggle label="In globalen Ranglisten erscheinen" value={privacy.show_on_leaderboards} onChange={(v) => update({ show_on_leaderboards: v })} />
      <Toggle
        label="Öffentliches Profil"
        hint="Statistiken, Erfolge und Saisons auch für Nicht-Freunde sichtbar"
        value={privacy.profile_public}
        onChange={(v) => update({ profile_public: v })}
      />
      <p className="muted small">Deine E-Mail-Adresse und dein Spielstand sind niemals öffentlich.</p>
    </section>
  );
}

function CloudTab() {
  const cloud = useOnlineStore(useShallow((s) => s.cloud));
  const mp = useOnlineStore((s) => s.multiplayerEnabled);
  const connection = useOnlineStore((s) => s.connection);
  const room = useOnlineStore(useShallow((s) => s.room));
  const hasGame = useGameStore((s) => Boolean(s.game));
  return (
    <div>
      <section className="settings-section">
        <h3 className="section-title">
          <Icon id="cloud" size={20} /> Cloud-Speicherstand
        </h3>
        <p className="small">
          {cloud.syncing
            ? 'Synchronisiere …'
            : cloud.lastSyncAt
              ? `Zuletzt gesichert ${relativeTime(new Date(cloud.lastSyncAt).toISOString())}`
              : 'Noch nicht in dieser Sitzung gesichert.'}
        </p>
        {cloud.error && <div className="form-error">{cloud.error}</div>}
        <Button
          icon="cloud"
          disabled={!hasGame || cloud.syncing}
          onClick={() => {
            const g = useGameStore.getState().game;
            if (g) {
              scheduleCloudPush(g, true);
              useUiStore.getState().toast('Cloud-Sicherung gestartet.', 'info', 'cloud');
            }
          }}
        >
          Jetzt sichern
        </Button>
        <p className="muted small">Dein Spiel speichert immer zuerst lokal und sichert automatisch in die Cloud. So kannst du auf jedem Gerät weiterspielen.</p>
      </section>
      <section className="settings-section">
        <h3 className="section-title">
          <Icon id="globe" size={20} /> Multiplayer
        </h3>
        <Toggle
          label="Andere Spieler in der Welt"
          hint="Aus: Du spielst allein, Ranglisten & Freunde funktionieren weiter"
          value={mp}
          onChange={(v) => useOnlineStore.getState().set({ multiplayerEnabled: v })}
        />
        <p className="small">
          Verbindung:{' '}
          <strong>
            {connection === 'online' ? `verbunden${room ? ` · Welt ${room.instanceNo}` : ''}` : connection === 'offline' ? 'nicht verbunden' : 'verbinde …'}
          </strong>
        </p>
      </section>
    </div>
  );
}

function DangerTab() {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <section className="settings-section">
        <h3 className="section-title">
          <Icon id="logout" size={20} /> Abmelden
        </h3>
        <p className="small">Du spielst danach im Gastmodus weiter. Dein lokaler Spielstand bleibt auf diesem Gerät.</p>
        <Button icon="logout" onClick={() => void signOut()}>
          Abmelden
        </Button>
      </section>
      <section className="settings-section">
        <h3 className="section-title">Konto löschen</h3>
        <p className="small">
          Löscht dein Online-Konto mit Profil, Freundschaften, Club-Mitgliedschaft, Ranglisteneinträgen und Cloud-Speicherstand endgültig. Dein lokaler
          Spielstand auf diesem Gerät bleibt erhalten.
        </p>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() =>
            useUiStore.getState().askConfirm({
              title: 'Konto endgültig löschen?',
              text: 'Das kann nicht rückgängig gemacht werden. Alle Online-Daten werden gelöscht – dein lokaler Spielstand bleibt.',
              confirmLabel: 'Endgültig löschen',
              danger: true,
              onConfirm: async () => {
                setBusy(true);
                const r = await deleteAccount();
                setBusy(false);
                useUiStore.getState().toast(r.message, r.ok ? 'success' : 'error');
              },
            })
          }
        >
          Konto löschen
        </Button>
      </section>
    </div>
  );
}

type ReadyTab = 'profile' | 'privacy' | 'cloud' | 'account';

function SignedIn({ initial }: { initial: ReadyTab }) {
  const [tab, setTab] = useState<ReadyTab>(initial);
  return (
    <>
      <Tabs
        tabs={[
          { id: 'profile', label: 'Profil', icon: 'profile' },
          { id: 'privacy', label: 'Privatsphäre', icon: 'lock' },
          { id: 'cloud', label: 'Cloud & Multiplayer', icon: 'cloud' },
          { id: 'account', label: 'Konto', icon: 'settings' },
        ]}
        value={tab}
        onChange={setTab}
        className="tabs-scroll"
      />
      {tab === 'profile' && <ProfileTab />}
      {tab === 'privacy' && <PrivacyTab />}
      {tab === 'cloud' && <CloudTab />}
      {tab === 'account' && <DangerTab />}
    </>
  );
}

export function AccountPanel({ tab }: { tab?: string }) {
  const { status, recovery } = useOnlineStore(useShallow((s) => ({ status: s.status, recovery: s.recoveryMode })));
  useEffect(() => {
    if (status === 'error') void refreshAccount();
  }, [status]);
  let body: React.ReactNode;
  if (status === 'disabled' || status === 'loading' || status === 'error') body = <OnlineNotice feature="FitTown Online" />;
  else if (recovery || tab === 'reset') body = recovery ? <ResetPassword /> : <GuestForms initial="forgot" />;
  else if (status === 'signed_out') body = <GuestForms initial={tab === 'register' ? 'register' : tab === 'forgot' ? 'forgot' : 'login'} />;
  else if (status === 'needs_verification') body = <VerifyEmail />;
  else if (status === 'needs_username') body = <ClaimUsername />;
  else body = <SignedIn initial={(['profile', 'privacy', 'cloud', 'account'] as ReadyTab[]).includes(tab as ReadyTab) ? (tab as ReadyTab) : 'profile'} />;
  return (
    <Panel title="FitTown Online" icon="globe" subtitle={status === 'ready' ? 'Konto & Einstellungen' : 'Konto'} className="account-panel">
      {body}
    </Panel>
  );
}

