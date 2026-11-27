import type { ReactNode } from 'react';
import { Choices, Swatches } from '../../components/Swatches';
import {
  BODY_TYPES,
  CLOTHING_COLORS,
  CLOTHING_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
} from '../../data/appearance';
import type { Appearance, ClothingSlot } from '../../types/game';

interface AppearanceEditorProps {
  value: Appearance;
  onChange: (a: Appearance) => void;
  /** full = Charaktereditor (inkl. Körper/Haut), outfit = Kleiderschrank. */
  mode: 'full' | 'outfit';
  /** Verfügbarkeit von Kleidungsstilen (Standard: nicht gesperrte). */
  isAvailable?: (slot: ClothingSlot, styleId: string) => boolean;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      {children}
    </div>
  );
}

const SLOT_LABELS: Record<ClothingSlot, string> = {
  top: 'Oberteil',
  bottom: 'Hose',
  shoes: 'Schuhe',
  accessory: 'Accessoire',
};

/** Gemeinsamer Editor für Charaktererstellung und Kleiderschrank. */
export function AppearanceEditor({ value, onChange, mode, isAvailable }: AppearanceEditorProps) {
  const set = <K extends keyof Appearance>(k: K, v: Appearance[K]) => onChange({ ...value, [k]: v });
  const avail = (slot: ClothingSlot, id: string) => (isAvailable ? isAvailable(slot, id) : !CLOTHING_STYLES[slot].find((s) => s.id === id)?.locked);
  const styleOptions = (slot: ClothingSlot) =>
    CLOTHING_STYLES[slot]
      .filter((s) => mode === 'outfit' || !s.locked || avail(slot, s.id))
      .map((s) => ({ id: s.id, name: s.name, locked: !avail(slot, s.id) }));

  return (
    <div className="appearance-editor">
      {mode === 'full' && (
        <section className="editor-group">
          <h3>Körper</h3>
          <Field label="Grundform">
            <Choices label="Grundform" options={BODY_TYPES} value={value.bodyType} onChange={(v) => set('bodyType', v as Appearance['bodyType'])} />
          </Field>
          <Field label="Hautfarbe">
            <Swatches label="Hautfarbe" options={SKIN_TONES} value={value.skinTone} onChange={(v) => set('skinTone', v)} />
          </Field>
        </section>
      )}
      <section className="editor-group">
        <h3>Haare</h3>
        <Field label="Frisur">
          <Choices label="Frisur" options={HAIR_STYLES} value={value.hairStyle} onChange={(v) => set('hairStyle', v)} />
        </Field>
        <Field label="Haarfarbe">
          <Swatches label="Haarfarbe" options={HAIR_COLORS} value={value.hairColor} onChange={(v) => set('hairColor', v)} />
        </Field>
      </section>
      {(['top', 'bottom', 'shoes', 'accessory'] as ClothingSlot[]).map((slot) => {
        const colorKey = `${slot}Color` as 'topColor' | 'bottomColor' | 'shoesColor' | 'accessoryColor';
        return (
          <section className="editor-group" key={slot}>
            <h3>{SLOT_LABELS[slot]}</h3>
            <Field label="Stil">
              <Choices label={SLOT_LABELS[slot]} options={styleOptions(slot)} value={value[slot]} onChange={(v) => set(slot, v)} />
            </Field>
            {!(slot === 'accessory' && value.accessory === 'none') && (
              <Field label="Farbe">
                <Swatches label={`${SLOT_LABELS[slot]} Farbe`} options={CLOTHING_COLORS} value={value[colorKey]} onChange={(v) => set(colorKey, v)} />
              </Field>
            )}
          </section>
        );
      })}
    </div>
  );
}
