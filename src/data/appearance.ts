/**
 * Optionen für den Charaktereditor. IDs werden im Spielstand gespeichert, Farben nur hier definiert.
 */
import type { Appearance, BodyTypeId, ClothingSlot } from '../types/game';

export interface ColorOption {
  id: string;
  name: string;
  /** Grundfarbe; Schatten/Lichter berechnet der Pixel-Art-Generator. */
  hex: string;
}

export interface StyleOption {
  id: string;
  name: string;
  /** Muss erst freigeschaltet werden (Unlock-Key `style:<id>`), sonst Startauswahl. */
  locked?: boolean;
}

export const BODY_TYPES: { id: BodyTypeId; name: string }[] = [
  { id: 'slim', name: 'Schlank' },
  { id: 'regular', name: 'Normal' },
  { id: 'strong', name: 'Kräftig' },
];

export const SKIN_TONES: ColorOption[] = [
  { id: 'skin1', name: 'Porzellan', hex: '#f6d7c3' },
  { id: 'skin2', name: 'Hell', hex: '#eec09a' },
  { id: 'skin3', name: 'Warm', hex: '#d9a07a' },
  { id: 'skin4', name: 'Oliv', hex: '#b9805a' },
  { id: 'skin5', name: 'Braun', hex: '#8f5a3c' },
  { id: 'skin6', name: 'Dunkel', hex: '#5e3a28' },
];

export const HAIR_STYLES: StyleOption[] = [
  { id: 'short', name: 'Kurz' },
  { id: 'messy', name: 'Strubbelig' },
  { id: 'long', name: 'Lang' },
  { id: 'ponytail', name: 'Zopf' },
  { id: 'bun', name: 'Dutt' },
  { id: 'curly', name: 'Locken' },
  { id: 'buzz', name: 'Raspelkurz' },
  { id: 'bald', name: 'Glatze' },
];

export const HAIR_COLORS: ColorOption[] = [
  { id: 'black', name: 'Schwarz', hex: '#2c2226' },
  { id: 'darkbrown', name: 'Dunkelbraun', hex: '#4e3326' },
  { id: 'brown', name: 'Braun', hex: '#7a4b2f' },
  { id: 'auburn', name: 'Kastanie', hex: '#8f3f26' },
  { id: 'blonde', name: 'Blond', hex: '#e0b960' },
  { id: 'platinum', name: 'Platin', hex: '#ece3c8' },
  { id: 'ginger', name: 'Rotblond', hex: '#c8692e' },
  { id: 'grey', name: 'Grau', hex: '#9a9aa3' },
  { id: 'teal', name: 'Petrol', hex: '#3f8d8a' },
  { id: 'rose', name: 'Rosé', hex: '#d98aa3' },
];

export const CLOTHING_COLORS: ColorOption[] = [
  { id: 'white', name: 'Weiss', hex: '#f1ece1' },
  { id: 'charcoal', name: 'Anthrazit', hex: '#45434e' },
  { id: 'red', name: 'Tomate', hex: '#d0573f' },
  { id: 'coral', name: 'Koralle', hex: '#ec8a6c' },
  { id: 'mustard', name: 'Senf', hex: '#e2b14a' },
  { id: 'mint', name: 'Minze', hex: '#7cc4a0' },
  { id: 'forest', name: 'Tanne', hex: '#3f7a52' },
  { id: 'sky', name: 'Himmel', hex: '#6fa8d6' },
  { id: 'navy', name: 'Marine', hex: '#34497a' },
  { id: 'lilac', name: 'Flieder', hex: '#a08ac8' },
  { id: 'pink', name: 'Pink', hex: '#e07aa3' },
  { id: 'sand', name: 'Sand', hex: '#cdb38a' },
];

export const CLOTHING_STYLES: Record<ClothingSlot, StyleOption[]> = {
  top: [
    { id: 'tshirt', name: 'T-Shirt' },
    { id: 'tank', name: 'Tanktop' },
    { id: 'longsleeve', name: 'Langarm' },
    { id: 'hoodie', name: 'FitTown-Hoodie', locked: true },
    { id: 'jersey', name: 'Sporttrikot', locked: true },
    { id: 'tracksuit', name: 'Trainingsjacke', locked: true },
    { id: 'singlet', name: 'Lauf-Singlet', locked: true },
    { id: 'chef_jacket', name: 'Kochjacke', locked: true },
    { id: 'legend_hoodie', name: 'Legenden-Hoodie', locked: true },
  ],
  bottom: [
    { id: 'shorts', name: 'Shorts' },
    { id: 'joggers', name: 'Jogginghose' },
    { id: 'leggings', name: 'Leggings' },
    { id: 'track_pants', name: 'Trainingshose', locked: true },
  ],
  shoes: [
    { id: 'sneakers', name: 'Sneaker' },
    { id: 'runners', name: 'Laufschuhe', locked: true },
    { id: 'slides', name: 'Sandalen' },
    { id: 'gold_sneakers', name: 'Goldene Sneaker', locked: true },
  ],
  accessory: [
    { id: 'none', name: 'Keins' },
    { id: 'cap', name: 'Cap' },
    { id: 'headband', name: 'Stirnband' },
    { id: 'glasses', name: 'Brille' },
    { id: 'wristband', name: 'Schweissband', locked: true },
    { id: 'sunglasses', name: 'Sonnenbrille', locked: true },
    { id: 'headphones', name: 'Kopfhörer', locked: true },
    { id: 'bandana', name: 'Bandana', locked: true },
    { id: 'chef_hat', name: 'Kochmütze', locked: true },
    { id: 'medal', name: 'Medaille', locked: true },
    { id: 'laurel', name: 'Lorbeerkranz', locked: true },
  ],
};

export const DEFAULT_APPEARANCE: Appearance = {
  bodyType: 'regular',
  skinTone: 'skin2',
  hairStyle: 'short',
  hairColor: 'darkbrown',
  top: 'tshirt',
  topColor: 'white',
  bottom: 'joggers',
  bottomColor: 'navy',
  shoes: 'sneakers',
  shoesColor: 'charcoal',
  accessory: 'none',
  accessoryColor: 'red',
};

const byId = <T extends { id: string }>(list: T[], id: string, fallback: T): T => list.find((o) => o.id === id) ?? fallback;

export const skinHex = (id: string) => byId(SKIN_TONES, id, SKIN_TONES[1]).hex;
export const hairHex = (id: string) => byId(HAIR_COLORS, id, HAIR_COLORS[1]).hex;
export const clothHex = (id: string) => byId(CLOTHING_COLORS, id, CLOTHING_COLORS[0]).hex;

export const isStyleLocked = (slot: ClothingSlot, styleId: string) =>
  CLOTHING_STYLES[slot].find((s) => s.id === styleId)?.locked === true;

/** Prüft und repariert ein Aussehen (z. B. aus einem alten Spielstand). */
export function sanitizeAppearance(input: Partial<Appearance> | undefined): Appearance {
  const a = { ...DEFAULT_APPEARANCE, ...(input ?? {}) };
  const ok = <T extends { id: string }>(list: T[], id: string) => list.some((o) => o.id === id);
  return {
    bodyType: ok(BODY_TYPES, a.bodyType) ? a.bodyType : DEFAULT_APPEARANCE.bodyType,
    skinTone: ok(SKIN_TONES, a.skinTone) ? a.skinTone : DEFAULT_APPEARANCE.skinTone,
    hairStyle: ok(HAIR_STYLES, a.hairStyle) ? a.hairStyle : DEFAULT_APPEARANCE.hairStyle,
    hairColor: ok(HAIR_COLORS, a.hairColor) ? a.hairColor : DEFAULT_APPEARANCE.hairColor,
    top: ok(CLOTHING_STYLES.top, a.top) ? a.top : DEFAULT_APPEARANCE.top,
    topColor: ok(CLOTHING_COLORS, a.topColor) ? a.topColor : DEFAULT_APPEARANCE.topColor,
    bottom: ok(CLOTHING_STYLES.bottom, a.bottom) ? a.bottom : DEFAULT_APPEARANCE.bottom,
    bottomColor: ok(CLOTHING_COLORS, a.bottomColor) ? a.bottomColor : DEFAULT_APPEARANCE.bottomColor,
    shoes: ok(CLOTHING_STYLES.shoes, a.shoes) ? a.shoes : DEFAULT_APPEARANCE.shoes,
    shoesColor: ok(CLOTHING_COLORS, a.shoesColor) ? a.shoesColor : DEFAULT_APPEARANCE.shoesColor,
    accessory: ok(CLOTHING_STYLES.accessory, a.accessory) ? a.accessory : DEFAULT_APPEARANCE.accessory,
    accessoryColor: ok(CLOTHING_COLORS, a.accessoryColor) ? a.accessoryColor : DEFAULT_APPEARANCE.accessoryColor,
  };
}

/** Stabiler Schlüssel für Textur-Caching. */
export const appearanceKey = (a: Appearance) =>
  [a.bodyType, a.skinTone, a.hairStyle, a.hairColor, a.top, a.topColor, a.bottom, a.bottomColor, a.shoes, a.shoesColor, a.accessory, a.accessoryColor].join('_');
