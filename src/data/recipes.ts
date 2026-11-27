/**
 * Rezepte für die Küche. Zutaten mit mehreren Alternativen (`oneOf`) erlauben Varianten wie Poulet ODER Tofu.
 */
import type { RecipeDef } from '../types/game';

export const RECIPES: RecipeDef[] = [
  {
    id: 'yogurt_fruit',
    name: 'Joghurt mit Früchten',
    description: 'Schnell gemacht: Joghurt mit frischem Obst.',
    ingredients: [
      { oneOf: ['yogurt'], qty: 1 },
      { oneOf: ['fruit'], qty: 1 },
    ],
    resultItemId: 'yogurt_fruit',
    minutes: 10,
    cookingXp: 12,
    xp: 8,
    requiredCookingLevel: 1,
  },
  {
    id: 'oatmeal_fruit',
    name: 'Haferflocken mit Früchten',
    description: 'Haferflocken in Milch gekocht, mit Obst getoppt.',
    ingredients: [
      { oneOf: ['oats'], qty: 1 },
      { oneOf: ['fruit'], qty: 1 },
      { oneOf: ['milk'], qty: 1 },
    ],
    resultItemId: 'oatmeal_fruit',
    minutes: 15,
    cookingXp: 18,
    xp: 12,
    requiredCookingLevel: 1,
  },
  {
    id: 'omelette',
    name: 'Omelett',
    description: 'Zwei Eier, etwas Gemüse – fertig ist das Protein-Frühstück.',
    ingredients: [
      { oneOf: ['eggs'], qty: 2 },
      { oneOf: ['vegetables'], qty: 1 },
    ],
    resultItemId: 'omelette',
    minutes: 15,
    cookingXp: 20,
    xp: 12,
    requiredCookingLevel: 1,
  },
  {
    id: 'rice_bowl',
    name: 'Reis mit Poulet oder Tofu',
    description: 'Eine ausgewogene Bowl. Wähle Poulet oder Tofu als Proteinquelle.',
    ingredients: [
      { oneOf: ['rice'], qty: 1 },
      { oneOf: ['chicken', 'tofu'], qty: 1 },
      { oneOf: ['vegetables'], qty: 1 },
    ],
    resultItemId: 'rice_bowl',
    minutes: 30,
    cookingXp: 30,
    xp: 18,
    requiredCookingLevel: 2,
  },
  {
    id: 'veggie_pan',
    name: 'Gemüsepfanne',
    description: 'Kartoffeln und viel Gemüse aus der Pfanne.',
    ingredients: [
      { oneOf: ['vegetables'], qty: 2 },
      { oneOf: ['potatoes'], qty: 1 },
    ],
    resultItemId: 'veggie_pan',
    minutes: 25,
    cookingXp: 28,
    xp: 16,
    requiredCookingLevel: 3,
  },
];

export const RECIPE_MAP: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
