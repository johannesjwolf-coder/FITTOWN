/**
 * Sammelbuch: Achievements (mit Seltenheit), Titel, Emotes, Trophäen, Kleidung und Profilrahmen.
 * Zeigt auch, was noch fehlt – und wie man es bekommt. Keine Lootboxen, alles erspielbar.
 */
import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { Tabs } from '../../components/Tabs';
import { ACHIEVEMENTS, EMOTES, RARITY_INFO, TITLES, TROPHIES, type Rarity } from '../../data/achievements';
import { CLOTHING_STYLES } from '../../data/appearance';
import { useFullGame } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { isStyleAvailable } from '../../systems/wardrobe';
import type { ClothingSlot } from '../../types/game';
import { PROFILE_FRAMES, unlockSource } from '../online/format';

type Tab = 'achievements' | 'titles' | 'emotes' | 'trophies' | 'styles' | 'frames';
const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const SLOT_LABELS: Record<ClothingSlot, string> = { top: 'Oberteile', bottom: 'Hosen', shoes: 'Schuhe', accessory: 'Accessoires' };

function Counter({ have, total }: { have: number; total: number }) {
  return (
    <span className="collect-count">
      {have}/{total}
    </span>
  );
}

export function CollectionPanel() {
  const g = useFullGame();
  const [tab, setTab] = useState<Tab>('achievements');
  const [rarity, setRarity] = useState<Rarity | 'all'>('all');
  if (!g) return null;
  const has = (key: string) => g.unlocks.includes(key);
  const achHave = Object.keys(g.achievements).length;
  const titleHave = TITLES.filter((t) => has(`title:${t.id}`)).length;
  const emoteHave = EMOTES.filter((e) => e.base || has(`emote:${e.id}`)).length;
  const trophyHave = TROPHIES.filter((t) => has(`trophy:${t.id}`)).length;
  const allStyles = (Object.keys(CLOTHING_STYLES) as ClothingSlot[]).flatMap((slot) => CLOTHING_STYLES[slot].filter((s) => s.id !== 'none').map((s) => ({ slot, ...s })));
  const styleHave = allStyles.filter((s) => isStyleAvailable(g, s.slot, s.id)).length;
  const frameHave = PROFILE_FRAMES.filter((f) => has(`frame:${f.id}`)).length;

  return (
    <Panel title="Sammelbuch" icon="medal" wide subtitle={`${achHave}/${ACHIEVEMENTS.length} Achievements · ${titleHave} Titel · ${styleHave} Kleidungsstile`}>
      <Tabs
        tabs={[
          { id: 'achievements', label: 'Achievements', icon: 'trophy' },
          { id: 'titles', label: 'Titel', icon: 'medal' },
          { id: 'emotes', label: 'Emotes', icon: 'emote' },
          { id: 'trophies', label: 'Trophäen', icon: 'trophy_gold' },
          { id: 'styles', label: 'Kleidung', icon: 'style_tshirt' },
          { id: 'frames', label: 'Rahmen', icon: 'star' },
        ]}
        value={tab}
        onChange={setTab}
        className="tabs-scroll"
      />
      {tab === 'achievements' && (
        <>
          <div className="collect-bar">
            <Counter have={achHave} total={ACHIEVEMENTS.length} />
            <div className="chips-row">
              <button type="button" className={`chip ${rarity === 'all' ? 'chip-active' : ''}`} onClick={() => setRarity('all')}>
                Alle
              </button>
              {RARITY_ORDER.map((r) => (
                <button key={r} type="button" className={`chip ${rarity === r ? 'chip-active' : ''}`} onClick={() => setRarity(r)} style={{ ['--rc' as string]: RARITY_INFO[r].color }}>
                  <Icon id={RARITY_INFO[r].icon} size={14} /> {RARITY_INFO[r].name}
                </button>
              ))}
            </div>
          </div>
          <ul className="ach-grid">
            {ACHIEVEMENTS.filter((a) => rarity === 'all' || a.rarity === rarity).map((a) => {
              const day = g.achievements[a.id];
              const unlocked = day !== undefined;
              const secret = a.hidden && !unlocked;
              return (
                <li key={a.id} className={`ach-card ${unlocked ? 'ach-on' : 'ach-off'}`} style={{ ['--rc' as string]: RARITY_INFO[a.rarity].color }}>
                  <div className="ach-icon">
                    <Icon id={secret ? 'lock' : a.icon} size={32} />
                    <Icon id={RARITY_INFO[a.rarity].icon} size={14} className="ach-gem" />
                  </div>
                  <div className="ach-text">
                    <strong>{secret ? '???' : a.name}</strong>
                    <span className="small">{secret ? 'Ein geheimes Achievement. Halte die Augen offen!' : a.description}</span>
                    <span className="muted small">
                      {RARITY_INFO[a.rarity].name}
                      {a.online ? ' · Online' : ''}
                      {unlocked ? ` · Tag ${day}` : ''}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === 'titles' && (
        <>
          <Counter have={titleHave} total={TITLES.length} />
          <ul className="collect-list">
            {TITLES.map((t) => {
              const on = has(`title:${t.id}`);
              return (
                <li key={t.id} className={`collect-row ${on ? '' : 'collect-off'}`}>
                  <span className="title-preview" style={{ color: on ? t.color : undefined }}>
                    {on ? t.name : '???'}
                  </span>
                  <span className="muted small">{t.source}</span>
                  {on && (
                    <button
                      type="button"
                      className={`chip ${g.selectedTitle === t.id ? 'chip-active' : ''}`}
                      onClick={() => useGameStore.getState().selectTitle(g.selectedTitle === t.id ? null : t.id)}
                    >
                      {g.selectedTitle === t.id ? 'Ausgewählt' : 'Wählen'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === 'emotes' && (
        <>
          <Counter have={emoteHave} total={EMOTES.length} />
          <ul className="collect-grid">
            {EMOTES.map((e) => {
              const on = e.base || has(`emote:${e.id}`);
              return (
                <li key={e.id} className={`collect-tile ${on ? '' : 'collect-off'}`}>
                  <Icon id={e.icon} size={40} />
                  <strong>{e.name}</strong>
                  <span className="muted small">{on ? (e.base ? 'Standard' : 'Freigeschaltet') : (unlockSource(`emote:${e.id}`) ?? 'Gesperrt')}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === 'trophies' && (
        <>
          <Counter have={trophyHave} total={TROPHIES.length} />
          <ul className="collect-grid">
            {TROPHIES.map((t) => {
              const on = has(`trophy:${t.id}`);
              return (
                <li key={t.id} className={`collect-tile ${on ? 'trophy-on' : 'collect-off'}`}>
                  <Icon id={t.icon} size={48} />
                  <strong>{t.name}</strong>
                  <span className="muted small">{on ? 'In deiner Sammlung' : (unlockSource(`trophy:${t.id}`) ?? 'Gesperrt')}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === 'styles' && (
        <>
          <Counter have={styleHave} total={allStyles.length} />
          {(Object.keys(CLOTHING_STYLES) as ClothingSlot[]).map((slot) => (
            <div key={slot}>
              <h3 className="section-title">{SLOT_LABELS[slot]}</h3>
              <ul className="collect-grid">
                {CLOTHING_STYLES[slot]
                  .filter((s) => s.id !== 'none')
                  .map((s) => {
                    const on = isStyleAvailable(g, slot, s.id);
                    return (
                      <li key={s.id} className={`collect-tile ${on ? '' : 'collect-off'}`}>
                        <Icon id={`style_${s.id}`} size={40} />
                        <strong>{s.name}</strong>
                        <span className="muted small">{on ? (s.locked ? 'Freigeschaltet' : 'Startausstattung') : (unlockSource(`style:${s.id}`) ?? 'Gesperrt')}</span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
          <p className="muted small">Freigeschaltete Kleidung findest du im Kleiderschrank oder in der Umkleide.</p>
        </>
      )}
      {tab === 'frames' && (
        <>
          <Counter have={frameHave} total={PROFILE_FRAMES.length} />
          <ul className="collect-grid">
            {PROFILE_FRAMES.map((f) => {
              const on = has(`frame:${f.id}`);
              return (
                <li key={f.id} className={`collect-tile ${on ? '' : 'collect-off'}`}>
                  <span className="frame-sample" style={{ borderColor: on ? f.color : undefined }} />
                  <strong>{f.name}</strong>
                  <span className="muted small">{on ? 'Freigeschaltet' : (unlockSource(`frame:${f.id}`) ?? 'Gesperrt')}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}
