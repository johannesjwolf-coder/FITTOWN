import type { ReactNode } from 'react';
import { useUiStore } from '../stores/uiStore';
import { audio } from '../services/audioService';
import { Icon } from './Icon';

interface PanelProps {
  title: string;
  icon?: string;
  subtitle?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  className?: string;
}

/** Gemütliches Spielfenster mit Titelleiste, Schliessen-Button und scrollbarem Inhalt. */
export function Panel({ title, icon, subtitle, onClose, children, footer, wide, className }: PanelProps) {
  const close =
    onClose ??
    (() => {
      useUiStore.getState().closePanel();
      audio.play('close');
    });
  return (
    <div className="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <section className={`panel window ${wide ? 'panel-wide' : ''} ${className ?? ''}`} role="dialog" aria-label={title}>
        <header className="window-header">
          {icon && <Icon id={icon} size={28} className="window-icon" />}
          <div className="window-titles">
            <h2 className="window-title">{title}</h2>
            {subtitle && <div className="window-subtitle">{subtitle}</div>}
          </div>
          <button type="button" className="window-close" aria-label="Schliessen" title="Schliessen [Esc]" onClick={close}>
            ✕
          </button>
        </header>
        <div className="window-body">{children}</div>
        {footer && <footer className="window-footer">{footer}</footer>}
      </section>
    </div>
  );
}
