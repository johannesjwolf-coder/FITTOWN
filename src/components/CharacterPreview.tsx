import { memo, useEffect, useRef } from 'react';
import { drawCharacterFrame } from '../game/art';
import { CHAR_ANIMS, CHAR_FRAME_H, CHAR_FRAME_W, type CharAnim } from '../game/art/characterSpec';
import { Px } from '../game/art/pixel';
import type { Appearance, Facing } from '../types/game';

interface CharacterPreviewProps {
  appearance: Appearance;
  scale?: number;
  dir?: Facing;
  anim?: CharAnim;
  animate?: boolean;
  shadow?: boolean;
  className?: string;
}

/**
 * Zeichnet den Charakter direkt mit dem Layer-Generator in ein kleines Canvas
 * (keine React-Renders pro Animationsframe).
 */
export const CharacterPreview = memo(function CharacterPreview({
  appearance,
  scale = 4,
  dir = 'down',
  anim = 'walk',
  animate = true,
  shadow = true,
  className,
}: CharacterPreviewProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const spec = CHAR_ANIMS.find((a) => a.key === anim) ?? CHAR_ANIMS[0];
    let i = 0;
    const draw = () => {
      ctx.clearRect(0, 0, CHAR_FRAME_W, CHAR_FRAME_H);
      try {
        drawCharacterFrame(new Px(ctx), appearance, spec.key, spec.directional ? dir : null, i % spec.frames);
      } catch {
        /* Grafikfehler dürfen die UI nicht blockieren */
      }
    };
    draw();
    if (!animate) return;
    const id = window.setInterval(() => {
      i++;
      draw();
    }, 1000 / spec.frameRate);
    return () => window.clearInterval(id);
  }, [appearance, anim, dir, animate]);

  return (
    <div className={`char-preview ${className ?? ''}`} style={{ width: CHAR_FRAME_W * scale, height: CHAR_FRAME_H * scale }}>
      {shadow && <div className="char-shadow" style={{ width: 18 * scale, height: 5 * scale, bottom: 1 * scale }} />}
      <canvas ref={ref} width={CHAR_FRAME_W} height={CHAR_FRAME_H} className="pixelated" style={{ width: CHAR_FRAME_W * scale, height: CHAR_FRAME_H * scale }} />
    </div>
  );
});
