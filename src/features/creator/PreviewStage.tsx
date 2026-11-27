import { useState } from 'react';
import { CharacterPreview } from '../../components/CharacterPreview';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { audio } from '../../services/audioService';
import type { Appearance, Facing } from '../../types/game';

const DIRS: Facing[] = ['down', 'left', 'up', 'right'];
const DIR_LABEL: Record<Facing, string> = { down: 'vorne', left: 'links', up: 'hinten', right: 'rechts' };

/** Drehbare, animierte Charaktervorschau auf einem kleinen Rasen-Podest. */
export function PreviewStage({ appearance, scale = 5 }: { appearance: Appearance; scale?: number }) {
  const [dirIdx, setDirIdx] = useState(0);
  const [walking, setWalking] = useState(true);
  const reduce = useReducedMotion();
  const rotate = (d: number) => {
    audio.play('click');
    setDirIdx((i) => (i + d + DIRS.length) % DIRS.length);
  };
  const dir = DIRS[dirIdx];
  return (
    <div className="preview-stage">
      <div className="preview-pedestal">
        <CharacterPreview appearance={appearance} scale={scale} dir={dir} anim={walking ? 'walk' : 'idle'} animate={!reduce} />
      </div>
      <div className="preview-controls">
        <button type="button" className="round-btn" onClick={() => rotate(1)} aria-label="Nach links drehen">
          ◀
        </button>
        <button
          type="button"
          className="chip"
          onClick={() => {
            audio.play('click');
            setWalking((w) => !w);
          }}
        >
          {walking ? 'Gehen' : 'Stehen'} · {DIR_LABEL[dir]}
        </button>
        <button type="button" className="round-btn" onClick={() => rotate(-1)} aria-label="Nach rechts drehen">
          ▶
        </button>
      </div>
    </div>
  );
}
