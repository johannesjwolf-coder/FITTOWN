/**
 * Objektkatalog: Gebäude, Möbel, Geräte, Deko.
 * Jedes Objekt hat eine gleichnamige Textur, die der Pixel-Art-Generator (src/game/art) erzeugt.
 * Alle Masse in Pixeln relativ zur linken oberen Ecke des Sprites.
 */
import type { InteractionDef } from '../types/game';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ObjectLayer = 'ysort' | 'floor' | 'wall';

export interface ObjectDef {
  id: string;
  name: string;
  w: number;
  h: number;
  colliders: Rect[];
  /** floor = unter allem (Teppiche), wall = Wanddeko, ysort = nach Fusspunkt sortiert (Standard). */
  layer?: ObjectLayer;
  /** Y-Position (px, relativ) für die Tiefensortierung. Standard: Unterkante der Kollision bzw. Sprite. */
  sortY?: number;
  interaction?: InteractionDef;
  /** Bereich, in dem interagiert werden kann (Standard: Sprite-Bounds). */
  interactRect?: Rect;
  /** Türbereich (Portal). Ziel wird in der Karte festgelegt. */
  door?: Rect;
  /** Nachtlicht (Laternen, Fenster). */
  light?: { x: number; y: number; radius: number; color: number };
  /** Anzahl Animationsframes (Frames heissen "<id>_0" … ). Standard 1. */
  frames?: number;
  frameRate?: number;
}

const r = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

const LAMP_LIGHT = 0xffd58a;
const WINDOW_LIGHT = 0xffc870;

export const OBJECTS: ObjectDef[] = [
  // ─────────────── Gebäude (Stadt) ───────────────
  {
    id: 'house_home',
    name: 'Zuhause',
    w: 224,
    h: 192,
    colliders: [r(6, 64, 212, 96), r(6, 160, 90, 30), r(128, 160, 90, 30)],
    door: r(96, 160, 32, 32),
    light: { x: 160, y: 140, radius: 70, color: WINDOW_LIGHT },
  },
  {
    id: 'house_blue',
    name: 'Nachbarhaus',
    w: 160,
    h: 160,
    colliders: [r(4, 56, 152, 102)],
    interaction: { kind: 'locked', text: 'Hier wohnt Jonas. Die Tür ist verschlossen.' },
    interactRect: r(56, 128, 48, 40),
    light: { x: 40, y: 112, radius: 60, color: WINDOW_LIGHT },
  },
  {
    id: 'house_green',
    name: 'Nachbarhaus',
    w: 160,
    h: 160,
    colliders: [r(4, 56, 152, 102)],
    interaction: { kind: 'locked', text: 'Niemand zu Hause. Vielleicht später?' },
    interactRect: r(56, 128, 48, 40),
    light: { x: 120, y: 112, radius: 60, color: WINDOW_LIGHT },
  },
  {
    id: 'gym_building',
    name: 'Fitnessstudio',
    w: 320,
    h: 224,
    colliders: [r(6, 72, 308, 120), r(6, 192, 122, 30), r(192, 192, 122, 30)],
    door: r(128, 192, 64, 32),
    light: { x: 160, y: 170, radius: 110, color: 0xfff0c0 },
  },
  {
    id: 'market_building',
    name: 'Supermarkt',
    w: 288,
    h: 192,
    colliders: [r(6, 64, 276, 96), r(6, 160, 122, 30), r(160, 160, 122, 30)],
    door: r(128, 160, 32, 32),
    light: { x: 144, y: 140, radius: 100, color: 0xfff0c0 },
  },
  {
    id: 'park_gate',
    name: 'Parktor',
    w: 160,
    h: 128,
    colliders: [r(0, 80, 32, 48), r(128, 80, 32, 48)],
    door: r(36, 72, 88, 56),
    sortY: 128,
  },

  // ─────────────── Natur & Stadtmöbel ───────────────
  { id: 'tree_round', name: 'Baum', w: 64, h: 80, colliders: [r(22, 60, 20, 16)], sortY: 74 },
  { id: 'tree_pine', name: 'Tanne', w: 64, h: 96, colliders: [r(22, 78, 20, 14)], sortY: 90 },
  { id: 'tree_blossom', name: 'Kirschbaum', w: 64, h: 80, colliders: [r(22, 60, 20, 16)], sortY: 74 },
  { id: 'bush', name: 'Busch', w: 32, h: 32, colliders: [r(3, 12, 26, 18)] },
  { id: 'bush_flower', name: 'Blühender Busch', w: 32, h: 32, colliders: [r(3, 12, 26, 18)] },
  { id: 'hedge', name: 'Hecke', w: 32, h: 32, colliders: [r(0, 8, 32, 22)] },
  { id: 'flower_bed', name: 'Blumenbeet', w: 64, h: 32, colliders: [r(2, 8, 60, 22)] },
  { id: 'rock', name: 'Stein', w: 32, h: 32, colliders: [r(4, 14, 24, 14)] },
  { id: 'reeds', name: 'Schilf', w: 32, h: 32, colliders: [] },
  { id: 'fence_h', name: 'Zaun', w: 32, h: 32, colliders: [r(0, 14, 32, 14)] },
  { id: 'fence_v', name: 'Zaun', w: 32, h: 32, colliders: [r(12, 0, 8, 32)] },
  {
    id: 'lamp_post',
    name: 'Laterne',
    w: 32,
    h: 64,
    colliders: [r(11, 52, 10, 10)],
    sortY: 62,
    light: { x: 16, y: 10, radius: 90, color: LAMP_LIGHT },
  },
  {
    id: 'park_bench',
    name: 'Parkbank',
    w: 64,
    h: 32,
    colliders: [r(4, 10, 56, 18)],
    interaction: { kind: 'bench' },
    interactRect: r(0, 0, 64, 44),
  },
  {
    id: 'mailbox',
    name: 'Briefkasten',
    w: 32,
    h: 32,
    colliders: [r(10, 18, 12, 12)],
    interaction: { kind: 'sign', title: 'Briefkasten', text: 'Ein Brief von der Stadt: "Willkommen in FitTown! Das Fitnessstudio liegt gleich gegenüber, der Supermarkt im Süden und der Park am Ende der Hauptstrasse."' },
  },
  { id: 'fountain', name: 'Brunnen', w: 96, h: 96, colliders: [r(6, 30, 84, 58)], frames: 3, frameRate: 5, sortY: 90 },
  {
    id: 'sign_post',
    name: 'Wegweiser',
    w: 32,
    h: 48,
    colliders: [r(12, 36, 8, 10)],
    sortY: 46,
  },
  { id: 'trash_bin', name: 'Abfalleimer', w: 32, h: 32, colliders: [r(8, 12, 16, 18)] },
  { id: 'bike_rack', name: 'Veloständer', w: 64, h: 32, colliders: [r(2, 12, 60, 16)] },
  { id: 'crate_produce', name: 'Obstkiste', w: 32, h: 32, colliders: [r(2, 10, 28, 20)] },
  { id: 'barrier', name: 'Absperrung', w: 64, h: 32, colliders: [r(0, 10, 64, 20)] },
  { id: 'picnic_table', name: 'Picknicktisch', w: 64, h: 48, colliders: [r(2, 10, 60, 34)] },
  {
    id: 'jog_sign',
    name: 'Laufbahn-Start',
    w: 32,
    h: 48,
    colliders: [r(12, 36, 8, 10)],
    sortY: 46,
    interaction: { kind: 'jogStart' },
    interactRect: r(-8, 0, 48, 64),
  },
  {
    id: 'stretch_spot',
    name: 'Dehnwiese',
    w: 64,
    h: 32,
    colliders: [],
    layer: 'floor',
    interaction: { kind: 'stretch' },
  },
  { id: 'duck', name: 'Ente', w: 32, h: 32, colliders: [], frames: 2, frameRate: 2 },
  {
    id: 'ice_cream_cart',
    name: 'Eiswagen',
    w: 64,
    h: 48,
    colliders: [r(4, 22, 56, 22)],
    interaction: { kind: 'shop', category: 'icecream' },
    interactRect: r(-6, 10, 76, 50),
  },
  { id: 'bike_parked', name: 'Fahrrad', w: 32, h: 32, colliders: [r(4, 18, 24, 10)] },
  {
    id: 'bus_stop',
    name: 'Bushaltestelle',
    w: 64,
    h: 64,
    colliders: [r(4, 40, 56, 20)],
    interaction: { kind: 'sign', title: 'Bushaltestelle', text: 'Linie 3 – Innenstadt (in Planung). Hier warten oft Pendler auf den Bus.' },
    interactRect: r(0, 30, 64, 40),
  },

  // ─────────────── Zuhause ───────────────
  {
    id: 'bed',
    name: 'Bett',
    w: 64,
    h: 80,
    colliders: [r(2, 14, 60, 62)],
    interaction: { kind: 'bed' },
    interactRect: r(-8, 0, 80, 92),
  },
  {
    id: 'wardrobe',
    name: 'Kleiderschrank',
    w: 64,
    h: 80,
    colliders: [r(2, 40, 60, 38)],
    interaction: { kind: 'wardrobe' },
    interactRect: r(0, 40, 64, 52),
  },
  {
    id: 'fridge',
    name: 'Kühlschrank',
    w: 32,
    h: 64,
    colliders: [r(1, 34, 30, 28)],
    interaction: { kind: 'fridge' },
    interactRect: r(-4, 30, 40, 46),
  },
  {
    id: 'stove',
    name: 'Herd',
    w: 32,
    h: 48,
    colliders: [r(0, 18, 32, 28)],
    interaction: { kind: 'stove' },
    interactRect: r(-4, 16, 40, 44),
  },
  { id: 'counter', name: 'Arbeitsfläche', w: 32, h: 48, colliders: [r(0, 18, 32, 28)] },
  { id: 'counter_sink', name: 'Spüle', w: 32, h: 48, colliders: [r(0, 18, 32, 28)] },
  {
    id: 'pantry',
    name: 'Vorratsschrank',
    w: 32,
    h: 64,
    colliders: [r(1, 34, 30, 28)],
    interaction: { kind: 'pantry' },
    interactRect: r(-4, 30, 40, 46),
  },
  {
    id: 'table_wood',
    name: 'Esstisch',
    w: 64,
    h: 48,
    colliders: [r(2, 12, 60, 32)],
    interaction: { kind: 'table' },
    interactRect: r(-10, 0, 84, 60),
  },
  { id: 'chair', name: 'Stuhl', w: 32, h: 32, colliders: [r(6, 12, 20, 16)] },
  { id: 'sofa', name: 'Sofa', w: 96, h: 48, colliders: [r(2, 14, 92, 32)] },
  {
    id: 'tv',
    name: 'Fernseher',
    w: 64,
    h: 48,
    colliders: [r(4, 22, 56, 24)],
    interaction: { kind: 'tv' },
    interactRect: r(-4, 16, 72, 48),
  },
  { id: 'rug', name: 'Teppich', w: 96, h: 64, colliders: [], layer: 'floor' },
  { id: 'plant_pot', name: 'Pflanze', w: 32, h: 48, colliders: [r(6, 30, 20, 16)], sortY: 46 },
  { id: 'bookshelf', name: 'Bücherregal', w: 64, h: 64, colliders: [r(2, 34, 60, 28)] },
  { id: 'nightstand', name: 'Nachttisch', w: 32, h: 32, colliders: [r(3, 10, 26, 20)] },
  { id: 'window', name: 'Fenster', w: 64, h: 48, colliders: [], layer: 'wall', light: { x: 32, y: 40, radius: 50, color: 0xbfe3ff } },
  { id: 'picture', name: 'Bild', w: 32, h: 32, colliders: [], layer: 'wall' },
  { id: 'wall_clock', name: 'Uhr', w: 32, h: 32, colliders: [], layer: 'wall' },
  {
    id: 'mirror_home',
    name: 'Spiegel',
    w: 32,
    h: 48,
    colliders: [],
    layer: 'wall',
    interaction: { kind: 'mirror' },
    interactRect: r(0, 30, 32, 40),
  },

  // ─────────────── Fitnessstudio ───────────────
  {
    id: 'bench_press',
    name: 'Bankdrücken',
    w: 64,
    h: 64,
    colliders: [r(4, 16, 56, 40)],
    interaction: { kind: 'exercise', exerciseId: 'bench_press' },
    interactRect: r(-6, 8, 76, 66),
  },
  {
    id: 'dumbbell_rack',
    name: 'Kurzhantelbereich',
    w: 96,
    h: 48,
    colliders: [r(2, 18, 92, 28)],
    interaction: { kind: 'exercise', exerciseId: 'bicep_curls' },
    interactRect: r(-4, 12, 104, 50),
  },
  {
    id: 'lat_machine',
    name: 'Latzug',
    w: 64,
    h: 80,
    colliders: [r(6, 40, 52, 36)],
    interaction: { kind: 'exercise', exerciseId: 'lat_pulldown' },
    interactRect: r(-6, 30, 76, 60),
  },
  {
    id: 'treadmill',
    name: 'Laufband',
    w: 48,
    h: 64,
    colliders: [r(4, 12, 40, 48)],
    interaction: { kind: 'exercise', exerciseId: 'treadmill' },
    interactRect: r(-6, 8, 60, 64),
    frames: 2,
    frameRate: 8,
  },
  { id: 'mirror_wall', name: 'Spiegelwand', w: 96, h: 48, colliders: [], layer: 'wall' },
  { id: 'reception_desk', name: 'Empfang', w: 96, h: 48, colliders: [r(0, 14, 96, 32)] },
  {
    id: 'lockers',
    name: 'Umkleide',
    w: 96,
    h: 64,
    colliders: [r(0, 30, 96, 32)],
    interaction: { kind: 'wardrobe' },
    interactRect: r(0, 30, 96, 44),
  },
  {
    id: 'stretch_mat',
    name: 'Dehnmatte',
    w: 64,
    h: 32,
    colliders: [],
    layer: 'floor',
    interaction: { kind: 'stretch' },
  },
  {
    id: 'water_dispenser',
    name: 'Wasserspender',
    w: 32,
    h: 48,
    colliders: [r(4, 26, 24, 20)],
    interaction: { kind: 'water' },
    interactRect: r(-4, 20, 40, 40),
  },
  {
    id: 'stats_board',
    name: 'Trainingstafel',
    w: 64,
    h: 48,
    colliders: [],
    layer: 'wall',
    interaction: { kind: 'statsBoard' },
    interactRect: r(0, 30, 64, 40),
  },
  { id: 'weight_plates', name: 'Hantelscheiben', w: 32, h: 32, colliders: [r(4, 10, 24, 20)] },
  { id: 'kettlebells', name: 'Kettlebells', w: 32, h: 32, colliders: [r(2, 14, 28, 16)] },
  { id: 'bench_wood', name: 'Sitzbank', w: 64, h: 32, colliders: [r(2, 12, 60, 16)] },
  { id: 'gym_poster', name: 'Poster', w: 32, h: 32, colliders: [], layer: 'wall' },

  // ─────────────── Supermarkt ───────────────
  {
    id: 'shelf_dry',
    name: 'Trockenwaren',
    w: 96,
    h: 64,
    colliders: [r(0, 26, 96, 34)],
    interaction: { kind: 'shop', category: 'dry' },
    interactRect: r(-4, 20, 104, 56),
  },
  {
    id: 'fridge_shelf',
    name: 'Kühlregal',
    w: 96,
    h: 64,
    colliders: [r(0, 30, 96, 32)],
    interaction: { kind: 'shop', category: 'cool' },
    interactRect: r(-4, 26, 104, 50),
  },
  {
    id: 'produce_stand',
    name: 'Obst & Gemüse',
    w: 96,
    h: 48,
    colliders: [r(0, 12, 96, 34)],
    interaction: { kind: 'shop', category: 'produce' },
    interactRect: r(-4, 4, 104, 56),
  },
  {
    id: 'snack_shelf',
    name: 'Snacks & Getränke',
    w: 64,
    h: 64,
    colliders: [r(0, 26, 64, 34)],
    interaction: { kind: 'shop', category: 'snacks' },
    interactRect: r(-4, 20, 72, 56),
  },
  {
    id: 'checkout',
    name: 'Kasse',
    w: 64,
    h: 48,
    colliders: [r(0, 14, 64, 32)],
    interaction: { kind: 'shop' },
    interactRect: r(-8, 4, 80, 56),
  },
  {
    id: 'staff_door',
    name: 'Personalraum',
    w: 32,
    h: 64,
    colliders: [],
    layer: 'wall',
    interaction: { kind: 'job' },
    interactRect: r(-6, 40, 44, 40),
  },
  { id: 'cart', name: 'Einkaufswagen', w: 32, h: 32, colliders: [r(4, 12, 24, 18)] },
  { id: 'basket_stack', name: 'Körbe', w: 32, h: 32, colliders: [r(6, 14, 20, 16)] },
];

export const OBJECT_MAP: Record<string, ObjectDef> = Object.fromEntries(OBJECTS.map((o) => [o.id, o]));
