import { useEffect, useState } from 'react';
import { useGameStore } from '../stores/gameStore';
import { prefersTouch } from '../game/systems/inputState';

/** Ob Touch-Steuerung angezeigt werden soll (Einstellung + Gerät). */
export function useShowTouchControls(): boolean {
  const mode = useGameStore((s) => s.settings.touchControls);
  const [coarse, setCoarse] = useState(() => prefersTouch());
  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    if (!mq) return;
    const onChange = () => setCoarse(prefersTouch());
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return coarse;
}
