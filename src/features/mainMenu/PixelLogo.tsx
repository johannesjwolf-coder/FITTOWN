import { memo, useEffect, useRef } from 'react';
import { drawText, FONT_HEIGHT, textWidth } from '../../game/art/font';
import { Px } from '../../game/art/pixel';
import { Icon } from '../../components/Icon';

const TEXT = 'FITTOWN';
const PAD = 3;

/** Pixel-Logo, gezeichnet mit der spieleigenen Pixelschrift. */
export const PixelLogo = memo(function PixelLogo({ scale = 8 }: { scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = textWidth(TEXT) + PAD * 2;
  const h = FONT_HEIGHT + PAD * 2 + 1;
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, w, h);
    const p = new Px(ctx);
    // Schatten + Kontur
    drawText(p, TEXT, PAD + 1, PAD + 2, '#2b2433');
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      drawText(p, TEXT, PAD + dx, PAD + dy, '#2b2433');
    // Zweifarbig: "FIT" Tomate, "TOWN" Minze, oben aufgehellt
    drawText(p, 'FIT', PAD, PAD, '#e8705a');
    drawText(p, 'TOWN', PAD + textWidth('FIT') + 1, PAD, '#7cc4a0');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,248,225,0.45)';
    ctx.fillRect(0, PAD, w, 2);
    ctx.fillStyle = 'rgba(43,36,51,0.18)';
    ctx.fillRect(0, PAD + 5, w, 2);
    ctx.globalCompositeOperation = 'source-over';
  }, [w, h]);
  return (
    <div className="pixel-logo">
      <Icon id="dumbbell" size={scale * 5} className="logo-flourish logo-left" />
      <canvas ref={ref} width={w} height={h} className="pixelated" style={{ width: w * scale, maxWidth: '72vw', height: 'auto' }} aria-label="FitTown" role="img" />
      <Icon id="heart" size={scale * 5} className="logo-flourish logo-right" />
    </div>
  );
});
