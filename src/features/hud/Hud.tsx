import { memo, useEffect, useState } from 'react';
import { Bar } from '../../components/Bar';
import { IconButton } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useGameValue } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore, type PanelId } from '../../stores/uiStore';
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

const MENU: { id: PanelId; icon: string; label: string; key: string }[] = [
  { id: 'inventory', icon: 'bag', label: 'Inventar', key: 'I' },
  { id: 'quests', icon: 'quest', label: 'Quests', key: 'Q' },
  { id: 'profile', icon: 'profile', label: 'Profil', key: 'C' },
  { id: 'stats', icon: 'stats', label: 'Statistiken', key: 'T' },
  { id: 'skills', icon: 'skills', label: 'Fähigkeiten', key: 'K' },
  { id: 'pause', icon: 'pause', label: 'Pause & Einstellungen', key: 'Esc' },
];

function MenuButtons() {
  const claimable = useGameStore((s) => (s.game ? questCounts(s.game).claimable : 0));
  const open = useUiStore((s) => s.panel?.id);
  return (
    <nav className="hud-menu" aria-label="Spielmenü">
      {MENU.map((m) => (
        <IconButton
          key={m.id}
          icon={m.icon}
          label={m.label}
          hotkey={m.key}
          badge={m.id === 'quests' ? claimable : undefined}
          className={open === m.id ? 'icon-btn-active' : ''}
          onClick={() => useUiStore.getState().togglePanel(m.id)}
        />
      ))}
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
      </div>
      <div className="hud-right">
        <CoinPill />
        <MenuButtons />
        <JogHud />
      </div>
    </div>
  );
}
