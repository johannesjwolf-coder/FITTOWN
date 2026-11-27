/**
 * Road to Legend: Karrierestufen, fünf Karrierepfade mit Meilensteinen, Prestige und Titelauswahl.
 * Funktioniert vollständig offline (lokaler Fortschritt).
 */
import { useMemo, useState } from 'react';
import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { RankBadge } from '../../components/RankBadge';
import { TITLE_MAP } from '../../data/achievements';
import { CAREER_PATHS, CAREER_TIERS, MILESTONES, PRESTIGE_CONFIG, type CareerPathId, type CareerTier, type Milestone } from '../../data/career';
import { useFullGame } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { canPrestige, careerMetric, careerTier, claimableMilestones, nextTierInfo, pathProgress, requirementMet, requirementProgress, unlockedTitles } from '../../systems/career';
import type { GameState } from '../../types/game';
import { requirementText } from '../online/format';

function rewardText(m: Milestone | CareerTier): string[] {
  const r = m.reward;
  const out: string[] = [];
  if (r.coins) out.push(`${r.coins} Coins`);
  if ('xp' in r && r.xp) out.push(`${r.xp} XP`);
  for (const u of r.unlocks ?? []) {
    const [kind, id] = u.split(':');
    if (kind === 'title') out.push(`Titel „${TITLE_MAP[id]?.name ?? id}“`);
    else if (kind === 'style') out.push('Neuer Kleidungsstil');
    else if (kind === 'emote') out.push('Neues Emote');
    else if (kind === 'trophy') out.push('Trophäe');
    else if (kind === 'frame') out.push('Profilrahmen');
  }
  return out;
}

function TierLadder({ g, current }: { g: GameState; current: CareerTier }) {
  const [sel, setSel] = useState<string>(current.id);
  const curIdx = CAREER_TIERS.findIndex((t) => t.id === current.id);
  const selected = CAREER_TIERS.find((t) => t.id === sel) ?? current;
  const selIdx = CAREER_TIERS.findIndex((t) => t.id === selected.id);
  return (
    <>
      <div className="tier-ladder" role="list">
        {CAREER_TIERS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="listitem"
            className={`tier-step ${i <= curIdx ? 'tier-reached' : ''} ${t.id === current.id ? 'tier-current' : ''} ${t.id === sel ? 'tier-sel' : ''}`}
            style={{ ['--tier' as string]: t.color }}
            onClick={() => setSel(t.id)}
          >
            <RankBadge tier={t.id} size={36} shine={t.id === current.id} />
            <strong>{t.name}</strong>
            <small>Lv {t.minLevel}+</small>
          </button>
        ))}
      </div>
      <div className="tier-detail" style={{ ['--tier' as string]: selected.color }}>
        <div className="tier-detail-head">
          <RankBadge tier={selected.id} size={28} />
          <strong>{selected.name}</strong>
          <span className="muted small">{selIdx <= curIdx ? 'erreicht' : 'noch gesperrt'}</span>
        </div>
        <p className="small">
          Voraussetzung: Level {selected.minLevel}
          {selected.milestones > 0 ? ` · ${selected.milestones} Meilensteine aus mindestens ${selected.distinctPaths} Pfaden` : ''}
        </p>
        <ul className="perk-list">
          {selected.perks.map((p) => (
            <li key={p}>
              <Icon id="star" size={14} /> {p}
            </li>
          ))}
        </ul>
        {selIdx > curIdx && <p className="muted small">Aktueller Stand: Level {g.player.level} · {g.career.claimedMilestones.length} Meilensteine</p>}
      </div>
    </>
  );
}

function MilestoneRow({ g, m, claimable, locked }: { g: GameState; m: Milestone; claimable: boolean; locked: boolean }) {
  const done = g.career.claimedMilestones.includes(m.id);
  return (
    <li className={`milestone ${done ? 'ms-done' : claimable ? 'ms-ready' : locked ? 'ms-locked' : ''}`}>
      <div className="ms-head">
        <span className="ms-step">{done ? <Icon id="check" size={16} /> : m.step}</span>
        <strong>{m.title}</strong>
        {claimable && (
          <Button size="sm" variant="primary" icon="star" onClick={() => useGameStore.getState().claimMilestone(m.id)}>
            Abholen
          </Button>
        )}
      </div>
      <p className="small">{m.description}</p>
      {!done &&
        m.requirements.map((r, i) => (
          <div key={i} className="objective">
            <span className="small">{requirementText(r, careerMetric(g, r.metric))}</span>
            <Bar value={requirementProgress(g, r) * 100} color={requirementMet(g, r) ? 'var(--mint)' : 'var(--sky)'} height={8} />
          </div>
        ))}
      <div className="muted small">Belohnung: {rewardText(m).join(' · ')}</div>
    </li>
  );
}

function PathCard({ g, path, open, onToggle, claimableIds }: { g: GameState; path: (typeof CAREER_PATHS)[number]; open: boolean; onToggle: () => void; claimableIds: Set<string> }) {
  const prog = pathProgress(g, path.id);
  const list = MILESTONES.filter((m) => m.path === path.id).sort((a, b) => a.step - b.step);
  const ready = list.filter((m) => claimableIds.has(m.id)).length;
  return (
    <div className={`path-card ${open ? 'path-open' : ''}`} style={{ ['--path' as string]: path.color }}>
      <button type="button" className="path-head" onClick={onToggle} aria-expanded={open}>
        <Icon id={path.icon} size={30} />
        <span className="path-titles">
          <strong>{path.name}</strong>
          <small className="muted">{path.description}</small>
        </span>
        {ready > 0 && <span className="tab-badge">{ready}</span>}
        <span className="path-count">
          {prog.claimed}/{prog.total}
        </span>
      </button>
      <Bar value={prog.claimed} max={prog.total} color={path.color} height={8} />
      {!open && prog.next && <p className="small path-next">Als Nächstes: {prog.next.title}</p>}
      {open && (
        <ul className="ms-list">
          {list.map((m) => {
            const prevDone = m.step === 1 || g.career.claimedMilestones.includes(list[m.step - 2]?.id);
            return <MilestoneRow key={m.id} g={g} m={m} claimable={claimableIds.has(m.id)} locked={!prevDone} />;
          })}
        </ul>
      )}
    </div>
  );
}

export function CareerPanel() {
  const g = useFullGame();
  const [openPath, setOpenPath] = useState<CareerPathId | null>(null);
  const claimableIds = useMemo(() => new Set(g ? claimableMilestones(g).map((m) => m.id) : []), [g]);
  if (!g) return null;
  const tier = careerTier(g);
  const next = nextTierInfo(g);
  const titles = unlockedTitles(g);
  const prest = canPrestige(g);
  const prestNeed = PRESTIGE_CONFIG.minLevel + g.career.prestige * PRESTIGE_CONFIG.levelsPerPrestige;
  return (
    <Panel title="Road to Legend" icon="career" wide subtitle={`Karrierestufe ${tier.name} · Level ${g.player.level}${g.career.prestige ? ` · Prestige ${g.career.prestige}` : ''}`}>
      <div className="career-hero" style={{ ['--tier' as string]: tier.color }}>
        <RankBadge tier={tier.id} size={72} shine />
        <div>
          <div className="career-tier-name">{tier.name}</div>
          {next ? (
            <>
              <div className="small">
                Nächste Stufe: <strong>{next.tier.name}</strong>
              </div>
              {next.missing.length ? (
                <ul className="prose-list small">
                  {next.missing.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              ) : (
                <div className="small">Alle Voraussetzungen erfüllt!</div>
              )}
            </>
          ) : (
            <div className="small">Du bist eine FitTown-Legende! Prestige-Stufen warten auf dich.</div>
          )}
          {claimableIds.size > 0 && (
            <div className="career-ready">
              <Icon id="star" size={16} /> {claimableIds.size} Meilenstein{claimableIds.size === 1 ? '' : 'e'} bereit zum Abholen
            </div>
          )}
        </div>
      </div>

      <h3 className="section-title">Karrierestufen</h3>
      <TierLadder g={g} current={tier} />

      <h3 className="section-title">Karrierepfade</h3>
      <p className="muted small">Verfolge mehrere Pfade parallel – jede Stufe verlangt Erfolge aus verschiedenen Bereichen. Alles ist auch allein erreichbar.</p>
      <div className="path-list">
        {CAREER_PATHS.map((p) => (
          <PathCard key={p.id} g={g} path={p} open={openPath === p.id} onToggle={() => setOpenPath(openPath === p.id ? null : p.id)} claimableIds={claimableIds} />
        ))}
      </div>

      <h3 className="section-title">
        <Icon id="medal" size={20} /> Titel
      </h3>
      <div className="title-picker">
        <button type="button" className={`chip ${!g.selectedTitle ? 'chip-active' : ''}`} onClick={() => useGameStore.getState().selectTitle(null)}>
          Kein Titel
        </button>
        {titles.map((id) => (
          <button
            key={id}
            type="button"
            className={`chip title-option ${g.selectedTitle === id ? 'chip-active' : ''}`}
            style={{ ['--tc' as string]: TITLE_MAP[id]?.color }}
            title={TITLE_MAP[id]?.source}
            onClick={() => useGameStore.getState().selectTitle(id)}
          >
            {TITLE_MAP[id]?.name ?? id}
          </button>
        ))}
      </div>
      <p className="muted small">Dein Titel erscheint über deinem Charakter, im Profil und in Ranglisten. Weitere Titel findest du im Sammelbuch.</p>

      <h3 className="section-title">
        <Icon id="badge_prestige" size={20} /> Prestige
      </h3>
      <div className="prestige-box">
        <p className="small">
          Ab Level {PRESTIGE_CONFIG.minLevel} und Karrierestufe Legend kannst du freiwillig Prestige-Stufen freischalten (bis {PRESTIGE_CONFIG.maxPrestige}). Rein
          kosmetisch: Abzeichen, Titel, Rahmen, Trophäen – <strong>dein Fortschritt bleibt vollständig erhalten.</strong>
        </p>
        <div className="prestige-row">
          <span>
            Aktuell: <strong>Prestige {g.career.prestige}</strong>
            {!prest.ok && <span className="muted small"> · {prest.reason ?? `benötigt Level ${prestNeed}`}</span>}
          </span>
          <Button
            variant="primary"
            disabled={!prest.ok}
            onClick={() =>
              useUiStore.getState().askConfirm({
                title: `Prestige ${g.career.prestige + 1} freischalten?`,
                text: 'Du behältst Level, Fähigkeiten, Coins und Inventar. Du erhältst kosmetische Belohnungen und ein neues Prestige-Abzeichen.',
                confirmLabel: 'Prestige!',
                onConfirm: () => useGameStore.getState().prestige(),
              })
            }
          >
            Prestige
          </Button>
        </div>
      </div>
      <p className="muted small career-foot">
        Endziel (bald): dein eigenes Fitnessstudio – grössere Wohnung, Home-Gym, Grundstück und Studio-Management. Der Entrepreneur-Pfad bereitet dich darauf
        vor.
      </p>
    </Panel>
  );
}
