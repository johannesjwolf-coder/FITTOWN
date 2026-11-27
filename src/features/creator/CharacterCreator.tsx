import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import {
  BODY_TYPES,
  CLOTHING_COLORS,
  CLOTHING_STYLES,
  DEFAULT_APPEARANCE,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
} from '../../data/appearance';
import { audio } from '../../services/audioService';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import type { Appearance } from '../../types/game';
import { MenuBackground } from '../mainMenu/MenuBackground';
import { AppearanceEditor } from './AppearanceEditor';
import { PreviewStage } from './PreviewStage';

const NAMES = ['Alex', 'Sam', 'Robin', 'Kim', 'Luca', 'Noa', 'Mika', 'Jo', 'Toni', 'Charlie', 'Elia', 'Pia'];
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const free = (slot: keyof typeof CLOTHING_STYLES) => CLOTHING_STYLES[slot].filter((s) => !s.locked).map((s) => s.id);

function randomAppearance(): Appearance {
  return {
    bodyType: pick(BODY_TYPES).id,
    skinTone: pick(SKIN_TONES).id,
    hairStyle: pick(HAIR_STYLES).id,
    hairColor: pick(HAIR_COLORS).id,
    top: pick(free('top')),
    topColor: pick(CLOTHING_COLORS).id,
    bottom: pick(free('bottom')),
    bottomColor: pick(CLOTHING_COLORS).id,
    shoes: pick(free('shoes')),
    shoesColor: pick(CLOTHING_COLORS).id,
    accessory: pick(free('accessory')),
    accessoryColor: pick(CLOTHING_COLORS).id,
  };
}

/** Charaktererstellung mit Live-Vorschau. */
export function CharacterCreator() {
  const [name, setName] = useState('');
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const isCompact = () => window.innerWidth < 720 || window.innerHeight < 560;
  const [compact, setCompact] = useState(isCompact);

  useEffect(() => {
    audio.setMood('menu');
    const onResize = () => setCompact(isCompact());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const start = () => {
    const finalName = name.trim() || 'Alex';
    useGameStore.getState().startNewGame(finalName, appearance);
    const ui = useUiStore.getState();
    ui.resetForMenu();
    ui.setScreen('game');
    audio.play('levelup');
  };

  return (
    <div className="screen creator">
      <MenuBackground />
      <div className="creator-layout window">
        <header className="creator-header">
          <h1 className="window-title">Wer bist du?</h1>
          <p className="muted">Gestalte deinen Charakter. Kleidung kannst du später im Kleiderschrank wechseln.</p>
        </header>
        <div className="creator-body">
          <aside className="creator-preview">
            <PreviewStage appearance={appearance} scale={compact ? 3 : 5} />
            <label className="name-field">
              <span className="field-label">Name</span>
              <input
                type="text"
                value={name}
                maxLength={16}
                placeholder="Alex"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && start()}
              />
            </label>
            <Button
              icon="star"
              block
              onClick={() => {
                setAppearance(randomAppearance());
                if (!name.trim()) setName(pick(NAMES));
              }}
            >
              Zufällig
            </Button>
          </aside>
          <div className="creator-options">
            <AppearanceEditor value={appearance} onChange={setAppearance} mode="full" />
          </div>
        </div>
        <footer className="creator-footer">
          <Button variant="ghost" onClick={() => useUiStore.getState().setScreen('menu')}>
            ◀ Zurück
          </Button>
          <Button variant="primary" size="lg" icon="heart" onClick={start}>
            Los geht&apos;s!
          </Button>
        </footer>
      </div>
    </div>
  );
}
