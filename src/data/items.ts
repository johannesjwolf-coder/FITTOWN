/**
 * Alle Items des Spiels. Preise und Effekte sind datengetrieben und können hier ausbalanciert werden.
 */
import type { ItemDef } from '../types/game';

const food = (
  id: string,
  name: string,
  description: string,
  price: number,
  shopCategory: ItemDef['shopCategory'],
  props: NonNullable<ItemDef['food']>,
): ItemDef => ({ id, name, description, category: 'food', icon: id, price, stackSize: 99, shopCategory, food: props });

const meal = (id: string, name: string, description: string, props: Omit<NonNullable<ItemDef['food']>, 'edible'>): ItemDef => ({
  id,
  name,
  description,
  category: 'meal',
  icon: id,
  price: 0,
  stackSize: 20,
  food: { ...props, edible: true },
});

export const ITEMS: ItemDef[] = [
  // ── Lebensmittel (Supermarkt) ──
  food('rice', 'Reis', 'Langkornreis. Die Basis für viele Gerichte – muss gekocht werden.', 12, 'dry', { satiety: 0, edible: false, eatMinutes: 0 }),
  food('oats', 'Haferflocken', 'Kernige Flocken für ein sättigendes Frühstück.', 10, 'dry', { satiety: 0, edible: false, eatMinutes: 0 }),
  food('potatoes', 'Kartoffeln', 'Festkochende Kartoffeln aus der Region.', 8, 'produce', { satiety: 0, edible: false, eatMinutes: 0 }),
  food('eggs', 'Eier', 'Frische Eier vom Hof nebenan.', 7, 'cool', { satiety: 0, edible: false, eatMinutes: 0 }),
  food('chicken', 'Poulet', 'Zartes Pouletbrustfilet – zum Kochen.', 26, 'cool', { satiety: 0, edible: false, eatMinutes: 0 }),
  food('tofu', 'Tofu', 'Fester Tofu, nimmt jede Würze an.', 18, 'cool', { satiety: 0, edible: false, eatMinutes: 0 }),
  food('vegetables', 'Gemüse', 'Ein bunter Mix aus Paprika, Brokkoli und Karotten.', 10, 'produce', { satiety: 6, edible: true, eatMinutes: 10, wellbeing: 1 }),
  food('fruit', 'Obst', 'Äpfel, Bananen und Beeren der Saison.', 8, 'produce', { satiety: 12, energy: 4, edible: true, eatMinutes: 5, wellbeing: 2 }),
  food('bread', 'Brot', 'Knuspriges Vollkornbrot vom Bäcker.', 9, 'dry', { satiety: 18, energy: 3, edible: true, eatMinutes: 10 }),
  food('yogurt', 'Joghurt', 'Cremiger Naturjoghurt.', 11, 'cool', { satiety: 14, regeneration: 3, edible: true, eatMinutes: 5 }),
  food('milk', 'Milch', 'Frische Vollmilch.', 9, 'cool', { satiety: 10, regeneration: 2, edible: true, eatMinutes: 5 }),

  // ── Verbrauchsgegenstände ──
  {
    id: 'energy_bar',
    name: 'Müsliriegel',
    description: 'Ein kleiner Snack für zwischendurch. Gibt etwas Energie.',
    category: 'consumable',
    icon: 'energy_bar',
    price: 14,
    stackSize: 99,
    shopCategory: 'snacks',
    consumable: { effects: { energy: 12, satiety: 8 }, minutes: 5 },
  },
  {
    id: 'sports_drink',
    name: 'Iso-Drink',
    description: 'Erfrischt nach dem Training und hilft bei der Erholung.',
    category: 'consumable',
    icon: 'sports_drink',
    price: 12,
    stackSize: 99,
    shopCategory: 'snacks',
    consumable: { effects: { regeneration: 10, energy: 4 }, minutes: 5 },
  },
  {
    id: 'fruit_ice',
    name: 'Fruchteis',
    description: 'Erfrischendes Fruchteis vom Eiswagen im Park. Macht gute Laune.',
    category: 'consumable',
    icon: 'fruit_ice',
    price: 6,
    stackSize: 20,
    shopCategory: 'icecream',
    consumable: { effects: { wellbeing: 12, satiety: 6, energy: 2 }, minutes: 5 },
  },
  {
    id: 'herbal_tea',
    name: 'Kräutertee',
    description: 'Beruhigender Tee. Gut für das Wohlbefinden.',
    category: 'consumable',
    icon: 'herbal_tea',
    price: 8,
    stackSize: 99,
    shopCategory: 'snacks',
    consumable: { effects: { wellbeing: 10, regeneration: 3 }, minutes: 10 },
  },

  // ── Mahlzeiten (durch Kochen) ──
  meal('porridge', 'Haferbrei', 'Einfacher, warmer Haferbrei aus dem Vorrat. Gratis und sättigend.', { satiety: 25, energy: 5, eatMinutes: 15 }),
  meal('oatmeal_fruit', 'Haferflocken mit Früchten', 'Cremige Haferflocken mit frischem Obst. Perfekter Start in den Tag.', {
    satiety: 45,
    energy: 12,
    wellbeing: 4,
    eatMinutes: 15,
  }),
  meal('rice_bowl', 'Reis-Bowl', 'Reis mit Poulet oder Tofu und Gemüse. Ideal nach dem Training.', {
    satiety: 60,
    energy: 15,
    regeneration: 12,
    eatMinutes: 20,
  }),
  meal('omelette', 'Omelett', 'Fluffiges Omelett mit Gemüse. Viel Protein für die Muskeln.', {
    satiety: 40,
    energy: 6,
    regeneration: 10,
    eatMinutes: 15,
  }),
  meal('veggie_pan', 'Gemüsepfanne', 'Bunte Pfanne mit Kartoffeln und Gemüse. Macht glücklich.', {
    satiety: 48,
    energy: 10,
    wellbeing: 8,
    eatMinutes: 20,
  }),
  meal('yogurt_fruit', 'Joghurt mit Früchten', 'Joghurt mit Beeren – leicht und erfrischend.', {
    satiety: 30,
    energy: 6,
    wellbeing: 6,
    regeneration: 4,
    eatMinutes: 10,
  }),

  // ── Kleidung ──
  { id: 'cloth_hoodie', name: 'FitTown-Hoodie', description: 'Kuscheliger Hoodie mit FitTown-Logo. Belohnung für Level 5.', category: 'clothing', icon: 'cloth_hoodie', price: 0, stackSize: 1, clothing: { slot: 'top', style: 'hoodie' } },
  { id: 'cloth_runners', name: 'Laufschuhe', description: 'Leichte Laufschuhe. Beim Ausrüsten joggst du 10 % schneller.', category: 'clothing', icon: 'cloth_runners', price: 0, stackSize: 1, clothing: { slot: 'shoes', style: 'runners' } },
  { id: 'cloth_wristband', name: 'Schweissband', description: 'Ein Klassiker für jedes Training.', category: 'clothing', icon: 'cloth_wristband', price: 0, stackSize: 1, clothing: { slot: 'accessory', style: 'wristband' } },

  // ── Ausrüstung ──
  {
    id: 'gym_gloves',
    name: 'Trainingshandschuhe',
    description: 'Besserer Griff an der Hantel: +10 % Kraft-XP.',
    category: 'equipment',
    icon: 'gym_gloves',
    price: 0,
    stackSize: 1,
    equipment: { slot: 'hands', bonus: { skillXp: { strength: 0.1 } } },
  },
  {
    id: 'fitness_tracker',
    name: 'Fitness-Tracker',
    description: 'Behält deinen Puls im Blick: −10 % Energiekosten beim Training.',
    category: 'equipment',
    icon: 'fitness_tracker',
    price: 0,
    stackSize: 1,
    equipment: { slot: 'wrist', bonus: { energyCost: 0.1, skillXp: { endurance: 0.05 } } },
  },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const getItem = (id: string): ItemDef | undefined => ITEM_MAP[id];

export const SHOP_CATEGORY_LABELS: Record<NonNullable<ItemDef['shopCategory']>, string> = {
  dry: 'Trockenwaren',
  cool: 'Kühlregal',
  produce: 'Obst & Gemüse',
  snacks: 'Snacks & Getränke',
  icecream: 'Eiswagen',
};

export const ITEM_CATEGORY_LABELS: Record<ItemDef['category'], string> = {
  food: 'Lebensmittel',
  meal: 'Mahlzeiten',
  clothing: 'Kleidung',
  equipment: 'Ausrüstung',
  consumable: 'Verbrauch',
  furniture: 'Möbel',
};

/** Kleidung, die bei Spielstart im Inventar liegt, gibt es keine – Basisstile sind immer verfügbar. */
export const START_INVENTORY: { itemId: string; qty: number }[] = [
  { itemId: 'oats', qty: 2 },
  { itemId: 'fruit', qty: 3 },
  { itemId: 'milk', qty: 1 },
  { itemId: 'bread', qty: 1 },
  { itemId: 'energy_bar', qty: 1 },
];
