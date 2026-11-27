import type { ColorOption } from '../data/appearance';
import { audio } from '../services/audioService';
import { Icon } from './Icon';

interface SwatchesProps {
  options: ColorOption[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}

export function Swatches({ options, value, onChange, label }: SwatchesProps) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          title={o.name}
          aria-label={o.name}
          className={`swatch ${o.id === value ? 'swatch-active' : ''}`}
          style={{ background: o.hex }}
          onClick={() => {
            audio.play('click');
            onChange(o.id);
          }}
        />
      ))}
    </div>
  );
}

interface ChoiceOption {
  id: string;
  name: string;
  locked?: boolean;
}

interface ChoicesProps {
  options: ChoiceOption[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}

/** Auswahl-Chips (Frisur, Oberteil …). Gesperrte Optionen sind sichtbar, aber nicht wählbar. */
export function Choices({ options, value, onChange, label }: ChoicesProps) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          disabled={o.locked}
          title={o.locked ? `${o.name} (noch gesperrt)` : o.name}
          className={`chip ${o.id === value ? 'chip-active' : ''}`}
          onClick={() => {
            audio.play('click');
            onChange(o.id);
          }}
        >
          {o.locked && <Icon id="lock" size={14} />}
          {o.name}
        </button>
      ))}
    </div>
  );
}
