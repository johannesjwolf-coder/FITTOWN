import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bar } from '../../components/Bar';
import { IconButton } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { OnlineBadge } from '../../components/OnlineBadge';
import { RankBadge } from '../../components/RankBadge';
import { useGameValue } from '../../hooks/useGameState';
import { audio } from '../../services/audioService';
import { useGameStore } from '../../stores/gameStore';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore, type PanelId } from '../../stores/uiStore';
import { careerTier, claimableMilestones } from '../../systems/career';
import { NEED_IDS, NEED_LABELS, needMood } from '../../systems/needs';
import { xpToNext } from '../../systems/progression';
import { questCounts } from '../../systems/quests';
import type { NeedId } from '../../types/game';
import { formatClock, formatSeconds, weekdayShortOf } from '../../utils/format';

const NEED_COLORS: Record<NeedId, string> = {
  energy: 'var(--c-energy)',
  satiety: 'var(--c-satiety)',
  regeneration: 'var(--c-regeneration)',
  wellbeing: 'var(--c-wellbeing)',
};

const ClockPill = memo(function ClockPill() {
  const day = useGameValue((g) => g.time.day, 1);
  // Nur bei Minutenwechsel neu rendern
  const minute = useGameValue((g) => Math.floor(g.time.minutes), 420);
  const hour = Math.floor(minute / 60) % 24;
  const night = hour >= 20 || hour < 6;
  const late = minute >= 23 * 60;
  return (
    <div className={`hud-pill clock-pill ${late ? 'pill-warn' : ''}`} title={late ? 'Zeit zum Schlafen!' : 'Spielzeit'}>
      <Icon id={night ? 'moon' : 'sun'} size={20} />
      <span className="pill-day">
        TAG {day} · {weekdayShortOf(day)}
      </span>
      <span className="pill-time">{formatClock(minute)}</span>
    </div>
  );
});

const CoinPill = memo(function CoinPill() {
  const coins = useGameValue((g) => g.player.coins, 0);
  const [bump, setBump] = useState(false);
  useEffect(() => {
    setBump(true);
    const t = window.setTimeout(() => setBump(false), 350);
    return () => window.clearTimeout(t);
  }, [coins]);
  return (
    <div className={`hud-pill coin-pill ${bump ? 'bump' : ''}`} title="Coins">
      <Icon id="coin" size={20} />
      <span className="pill-coins">{coins}</span>
    </div>
  );
});

const LevelBlock = memo(function LevelBlock() {
  const level = useGameValue((g) => g.player.level, 1);
  const xp = useGameValue((g) => g.player.xp, 0);
  const tier = useGameValue((g) => careerTier(g).id, 'rookie');
  const need = xpToNext(level);
  return (
    <button
      type="button"
      className="hud-level"
      title={`Level ${level} – ${xp}/${need} XP`}
      onClick={() => useUiStore.getState().togglePanel('profile')}
    >
      <span className="level-badge">
        <small>LV</small>
        {level}
      </span>
      <RankBadge tier={tier} size={18} className="hud-rank" />
      <span className="level-xp">
        <Bar value={xp} max={need} color="var(--c-xp)" height={8} label="Erfahrung" />
        <span className="level-xp-text">
          {xp}/{need} XP
        </span>
      </span>
    </button>
  );
});

const NeedRow = memo(function NeedRow({ id }: { id: NeedId }) {
  const value = useGameValue((g) => Math.round(g.needs[id]), 0);
  const mood = needMood(id, value);
  return (
    <div className={`need-row need-${mood}`} title={`${NEED_LABELS[id]}: ${value}/100`}>
      <Icon id={id} size={18} />
      <Bar value={value} color={NEED_COLORS[id]} height={9} label={NEED_LABELS[id]} low={mood === 'low'} />
      <span className="need-value">{value}</span>
    </div>
  );
});

function NeedBars() {
  return (
    <div className="hud-needs">
      {NEED_IDS.map((id) => (
        <NeedRow key={id} id={id} />
      ))}
    </div>
  );
}

type MenuEntry = { id: PanelId | 'emotes'; icon: string; label: string; key?: string; online?: boolean };

/** Einträge im „Mehr“-Menü (Reihenfolge = Anzeige). */
const MORE: MenuEntry[] = [
  { id: 'profile', icon: 'profile', label: 'Profil', key: 'C' },
  { id: 'stats', icon: 'stats', label: 'Statistiken', key: 'T' },
  { id: 'skills', icon: 'skills', label: 'Fähigkeiten', key: 'K' },
  { id: 'collection', icon: 'medal', label: 'Sammelbuch', key: 'B' },
  { id: 'worldmap', icon: 'map', label: 'Weltkarte', key: 'M' },
  { id: 'emotes', icon: 'emote', label: 'Emotes', key: 'G' },
  { id: 'leaderboards', icon: 'leaderboard', label: 'Ranglisten', key: 'L', online: true },
  { id: 'season', icon: 'season', label: 'Saison & Challenges', online: true },
  { id: 'events', icon: 'event', label: 'Events', online: true },
  { id: 'clubs', icon: 'club', label: 'Clubs', online: true },
  { id: 'community', icon: 'community', label: 'Community', online: true },
  { id: 'activity', icon: 'friends', label: 'Gemeinsam aktiv', online: true },
  { id: 'notifications', icon: 'bell', label: 'Benachrichtigungen', key: 'N', online: true },
];

function openEntry(id: MenuEntry['id']) {
  const ui = useUiStore.getState();
  if (id === 'emotes') {
    ui.setEmoteWheel(!ui.emoteWheel);
    return;
  }
  ui.togglePanel(id);
}

function MoreMenu({ anchor, onClose }: { anchor: HTMLElement; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: -9999, right: 0 });
  const onlineOn = useOnlineStore((s) => s.status !== 'disabled');
  const unread = useOnlineStore((s) => s.unread);
  const activity = useOnlineStore((s) => Boolean(s.activity));
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.getBoundingClientRect();
      setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor]);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [anchor, onClose]);
  const host = document.querySelector('.game-screen .ui-layer') ?? document.body;
  return createPortal(
    <div ref={ref} className="hud-more window" role="menu" aria-label="Weitere Menüs" style={{ top: pos.top, right: pos.right }}>
      <div className="hud-more-title">Mehr</div>
      {MORE.filter((m) => !m.online || onlineOn).map((m) => (
        <button
          key={m.id}
          type="button"
          role="menuitem"
          className="hud-more-item"
          onClick={() => {
            audio.play('open');
            onClose();
            openEntry(m.id);
          }}
        >
          <Icon id={m.icon} size={22} />
          <span>{m.label}</span>
          {m.key && <kbd>{m.key}</kbd>}
          {m.id === 'notifications' && unread > 0 && <span className="tab-badge">{unread}</span>}
          {m.id === 'activity' && activity && <span className="tab-badge">!</span>}
        </button>
      ))}
    </div>,
    host,
  );
}

function MenuButtons() {
  const claimable = useGameStore((s) => (s.game ? questCounts(s.game).claimable : 0));
  const milestones = useGameStore((s) => (s.game ? claimableMilestones(s.game).length : 0));
  const open = useUiStore((s) => s.panel?.id);
  const onlineOn = useOnlineStore((s) => s.status !== 'disabled');
  const socialBadge = useOnlineStore((s) => Math.max(s.unread, s.social?.incoming.length ?? 0));
  const [moreBtn, setMoreBtn] = useState<HTMLButtonElement | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const toggle = (id: PanelId) => useUiStore.getState().togglePanel(id);
  const cls = (id: PanelId) => (open === id ? 'icon-btn-active' : '');
  return (
    <nav className="hud-menu" aria-label="Spielmenü">
      <IconButton icon="bag" label="Inventar" hotkey="I" className={cls('inventory')} onClick={() => toggle('inventory')} />
      <IconButton icon="quest" label="Quests" hotkey="Q" badge={claimable} className={cls('quests')} onClick={() => toggle('quests')} />
      {onlineOn ? (
        <IconButton icon="friends" label="Social" hotkey="O" badge={socialBadge} className={cls('social')} onClick={() => toggle('social')} />
      ) : (
        <IconButton icon="profile" label="Profil" hotkey="C" className={cls('profile')} onClick={() => toggle('profile')} />
      )}
      <IconButton icon="career" label="Road to Legend" hotkey="R" badge={milestones} className={cls('career')} onClick={() => toggle('career')} />
      <button
        ref={setMoreBtn}
        type="button"
        className={`icon-btn hud-more-btn ${moreOpen ? 'icon-btn-active' : ''}`}
        aria-label="Mehr"
        aria-haspopup="menu"
        aria-expanded={moreOpen}
        title="Mehr: Sammelbuch, Ranglisten, Saison, Events, Clubs …"
        onClick={() => {
          audio.play('click');
          setMoreOpen((o) => !o);
        }}
      >
        <span className="more-dots">•••</span>
      </button>
      <IconButton icon="pause" label="Pause & Einstellungen" hotkey="Esc" className={cls('pause')} onClick={() => toggle('pause')} />
      {moreOpen && moreBtn && <MoreMenu anchor={moreBtn} onClose={() => setMoreOpen(false)} />}
    </nav>
  );
}

function JogHud() {
  const jog = useUiStore((s) => s.jog);
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!jog) return;
    const id = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(id);
  }, [jog]);
  if (!jog) return null;
  // lapStartedAt kann performance.now()- oder Date.now()-basiert sein
  const base = jog.lapStartedAt > 1e11 ? Date.now() : now;
  const running = jog.lapStartedAt > 0 ? Math.max(0, (base - jog.lapStartedAt) / 1000) : 0;
  const cps = ['Start', 'Ost', 'Nord', 'West'];
  return (
    <div className="jog-hud window">
      <div className="jog-title">
        <Icon id="shoe" size={18} /> Joggen
      </div>
      <div className="jog-grid">
        <span>Runden</span>
        <strong>{jog.laps}</strong>
        <span>Zeit</span>
        <strong>{formatSeconds(running)}.{Math.floor((running % 1) * 10)}</strong>
        <span>Letzte</span>
        <strong>{jog.lastLap != null ? `${jog.lastLap.toFixed(1)} s` : '–'}</strong>
        <span>Beste</span>
        <strong>{jog.bestLap != null ? `${jog.bestLap.toFixed(1)} s` : '–'}</strong>
      </div>
      <div className="jog-next">Nächster Checkpoint: {cps[jog.nextCheckpoint] ?? '–'}</div>
      <div className="jog-hint">Startschild erneut benutzen zum Beenden</div>
    </div>
  );
}

export function InteractionPrompt({ touch }: { touch: boolean }) {
  const prompt = useUiStore((s) => s.prompt);
  if (!prompt || touch) return null;
  return (
    <div className="interaction-prompt">
      <kbd>E</kbd>
      <span>
        {prompt.verb} <strong>{prompt.label}</strong>
      </span>
    </div>
  );
}

/** Permanentes HUD: Zeit, Coins, Level/XP, Bedürfnisse, Menü. */
export function Hud() {
  return (
    <div className="hud">
      <div className="hud-left">
        <ClockPill />
        <div className="hud-card">
          <LevelBlock />
          <NeedBars />
        </div>
        <OnlineBadge />
      </div>
      <div className="hud-right">
        <CoinPill />
        <MenuButtons />
        <JogHud />
      </div>
    </div>
  );
}
