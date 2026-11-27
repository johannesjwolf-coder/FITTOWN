import { memo } from 'react';

interface BarProps {
  value: number;
  max?: number;
  color?: string;
  height?: number;
  label?: string;
  showValue?: boolean;
  className?: string;
  low?: boolean;
}

/** Fortschrittsbalken im Pixel-Look. */
export const Bar = memo(function Bar({ value, max = 100, color = 'var(--mint)', height = 10, label, showValue, className, low }: BarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={`bar ${low ? 'bar-low' : ''} ${className ?? ''}`} style={{ height }} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
      <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
      {showValue && (
        <span className="bar-text">
          {Math.floor(value)} / {max}
        </span>
      )}
    </div>
  );
});
