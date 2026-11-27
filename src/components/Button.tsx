import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { audio } from '../services/audioService';
import { Icon } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: Variant;
  icon?: string;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  silent?: boolean;
  children?: ReactNode;
}

/** Spielbutton im Pixel-Look mit Klick-Sound. */
export function Button({ variant = 'secondary', icon, size = 'md', block, silent, className, onClick, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} btn-${size} ${block ? 'btn-block' : ''} ${className ?? ''}`}
      onClick={(e) => {
        if (!silent) audio.play('click');
        onClick?.(e);
      }}
      {...rest}
    >
      {icon && <Icon id={icon} size={size === 'lg' ? 24 : size === 'sm' ? 16 : 20} />}
      {children !== undefined && <span className="btn-label">{children}</span>}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: string;
  label: string;
  badge?: number | string;
  hotkey?: string;
}

/** Quadratischer Icon-Button (HUD-Menü). */
export function IconButton({ icon, label, badge, hotkey, className, onClick, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      className={`icon-btn ${className ?? ''}`}
      aria-label={label}
      title={hotkey ? `${label} [${hotkey}]` : label}
      onClick={(e) => {
        audio.play('click');
        onClick?.(e);
      }}
      {...rest}
    >
      <Icon id={icon} size={24} />
      {badge !== undefined && badge !== 0 && <span className="icon-btn-badge">{badge}</span>}
      {hotkey && <span className="icon-btn-key">{hotkey}</span>}
    </button>
  );
}
