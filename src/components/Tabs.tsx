import { audio } from '../services/audioService';
import { Icon } from './Icon';

interface TabsProps<T extends string> {
  tabs: { id: T; label: string; icon?: string; badge?: number }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: TabsProps<T>) {
  return (
    <div className={`tabs ${className ?? ''}`} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          className={`tab ${t.id === value ? 'tab-active' : ''}`}
          onClick={() => {
            if (t.id !== value) audio.play('click');
            onChange(t.id);
          }}
        >
          {t.icon && <Icon id={t.icon} size={18} />}
          <span>{t.label}</span>
          {t.badge ? <span className="tab-badge">{t.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}
