import { useEffect, useRef, useState } from 'react';
import { useUiStore } from '../stores/uiStore';
import { useGameStore } from '../stores/gameStore';
import { NPC_MAP } from '../data/npcs';
import { audio } from '../services/audioService';
import { CharacterPreview } from './CharacterPreview';

const CHARS_PER_SECOND = 45;

/** Dialogfenster für NPCs und Schilder mit Schreibmaschinen-Effekt. */
export function DialogBox() {
  const dialog = useUiStore((s) => s.dialog);
  const reduceMotion = useGameStore((s) => s.settings.reduceMotion);
  const [shown, setShown] = useState(0);
  const timer = useRef<number | null>(null);
  const text = dialog?.text ?? '';
  const done = shown >= text.length;

  useEffect(() => {
    if (!dialog) return;
    audio.play('talk');
    if (reduceMotion) {
      setShown(dialog.text.length);
      return;
    }
    setShown(0);
    const start = performance.now();
    timer.current = window.setInterval(() => {
      const n = Math.floor(((performance.now() - start) / 1000) * CHARS_PER_SECOND);
      setShown(Math.min(dialog.text.length, n));
      if (n >= dialog.text.length && timer.current) window.clearInterval(timer.current);
    }, 30);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [dialog, reduceMotion]);

  const advance = () => {
    if (!dialog) return;
    if (!done) {
      if (timer.current) window.clearInterval(timer.current);
      setShown(text.length);
      return;
    }
    if (!dialog.options?.length) {
      useUiStore.getState().closeDialog();
      audio.play('close');
    }
  };

  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  const hasOptionsReady = done && Boolean(dialog?.options?.length);
  const optionsReadyRef = useRef(hasOptionsReady);
  optionsReadyRef.current = hasOptionsReady;

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      const t = e.target as HTMLElement | null;
      // Bei sichtbaren Antwortoptionen übernimmt der fokussierte Button.
      if (optionsReadyRef.current && t?.tagName === 'BUTTON') return;
      e.preventDefault();
      advanceRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]);

  if (!dialog) return null;
  const npc = dialog.npcId ? NPC_MAP[dialog.npcId] : undefined;
  const speaker = dialog.speaker ?? npc?.name ?? dialog.title;

  return (
    <div className="dialog-layer">
      <div className="dialog window" role="dialog" aria-label={speaker ?? 'Dialog'} onClick={advance}>
        {npc && (
          <div className="dialog-portrait">
            <CharacterPreview appearance={npc.appearance} scale={2} anim="idle" shadow={false} animate={!reduceMotion} />
          </div>
        )}
        <div className="dialog-content">
          {speaker && (
            <div className="dialog-speaker">
              {speaker}
              {npc && <span className="dialog-role"> · {npc.role}</span>}
            </div>
          )}
          <p className="dialog-text">
            {text.slice(0, shown)}
            <span className="dialog-ghost">{text.slice(shown)}</span>
          </p>
          <div className="dialog-actions" onClick={(e) => e.stopPropagation()}>
            {done && dialog.options?.length
              ? dialog.options.map((o, i) => (
                  <button
                    key={o.label}
                    type="button"
                    autoFocus={i === 0}
                    className={`btn btn-sm ${o.primary ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      audio.play('click');
                      o.onSelect();
                    }}
                  >
                    <span className="btn-label">{o.label}</span>
                  </button>
                ))
              : done && (
                  <button type="button" className="btn btn-sm btn-primary" onClick={advance}>
                    <span className="btn-label">Weiter ▸</span>
                  </button>
                )}
          </div>
        </div>
      </div>
    </div>
  );
}
