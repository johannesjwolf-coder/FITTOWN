/**
 * Icon-IDs (16×16 px). Item-Icons heissen wie das Feld `icon` in src/data/items.ts.
 */
export const ICON_SIZE = 16;

export const UI_ICON_IDS = [
  'coin',
  'energy',
  'satiety',
  'regeneration',
  'wellbeing',
  'xp',
  'clock',
  'calendar',
  'bag',
  'quest',
  'stats',
  'skills',
  'profile',
  'settings',
  'pause',
  'strength',
  'endurance',
  'mobility',
  'cooking',
  'check',
  'lock',
  'star',
  'heart',
  'music',
  'sound',
  'save',
  'home',
  'sun',
  'moon',
  'trophy',
  'dumbbell',
  'shoe',
  'pan',
  'cart',
] as const;

export type UiIconId = (typeof UI_ICON_IDS)[number];
