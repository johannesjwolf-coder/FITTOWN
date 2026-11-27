import { audio } from '../services/audioService';

interface StepperProps {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label?: string;
}

/** Mengenwähler mit grossen Touch-Flächen. */
export function Stepper({ value, min, max, onChange, label }: StepperProps) {
  const set = (v: number) => {
    const n = Math.max(min, Math.min(max, v));
    if (n !== value) audio.play('click');
    onChange(n);
  };
  return (
    <div className="stepper" aria-label={label}>
      <button type="button" className="stepper-btn" onClick={() => set(value - 1)} disabled={value <= min} aria-label="Weniger">
        −
      </button>
      <span className="stepper-value">{value}</span>
      <button type="button" className="stepper-btn" onClick={() => set(value + 1)} disabled={value >= max} aria-label="Mehr">
        +
      </button>
    </div>
  );
}
