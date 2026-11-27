import { memo } from 'react';
import { getIconUrl } from '../game/art/iconCache';

interface IconProps {
  id: string;
  /** Darstellungsgrösse in CSS-Pixeln (Icon ist 16×16). */
  size?: number;
  className?: string;
  title?: string;
}

/** Pixel-Icon aus dem prozeduralen Icon-Generator. */
export const Icon = memo(function Icon({ id, size = 24, className, title }: IconProps) {
  return (
    <img
      className={`pixel-icon ${className ?? ''}`}
      src={getIconUrl(id)}
      width={size}
      height={size}
      alt={title ?? ''}
      title={title}
      draggable={false}
    />
  );
});
