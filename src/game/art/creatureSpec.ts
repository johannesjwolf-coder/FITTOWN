/**
 * 2.0: Sprites für Tiere, Fahrzeuge, Radfahrer und Umgebungseffekte.
 * Jeder Eintrag ist ein Spritesheet: Frames liegen horizontal nebeneinander, Framenamen = Index.
 * `anims` beschreibt, welche Frame-Indizes zu welcher Animation gehören.
 */
export interface CreatureSheetSpec {
  id: string;
  w: number;
  h: number;
  /** Fusspunkt (Pixel von oben) für die Tiefensortierung. */
  footY: number;
  /** Animation → Frame-Indizes. Richtungen: _down/_left/_right/_up. */
  anims: Record<string, number[]>;
  frameRate: number;
  description: string;
}

const dirAnims = (names: { name: string; frames: number }[]) => {
  const anims: Record<string, number[]> = {};
  let i = 0;
  for (const n of names)
    for (const d of ['down', 'left', 'right', 'up']) {
      anims[`${n.name}_${d}`] = Array.from({ length: n.frames }, () => i++);
    }
  return { anims, count: i };
};

const quad = dirAnims([
  { name: 'idle', frames: 2 },
  { name: 'walk', frames: 4 },
]);

/** Hund/Katze: 4 Richtungen, idle (2) + walk (4), danach sit (2) und Spezialframes. */
const petAnims = (extra: string) => ({
  ...quad.anims,
  sit: [quad.count, quad.count + 1],
  [extra]: [quad.count + 2, quad.count + 3],
});

export const CREATURE_SHEETS: CreatureSheetSpec[] = [
  { id: 'dog_brown', w: 24, h: 24, footY: 22, anims: petAnims('wag'), frameRate: 8, description: 'Brauner Hund (Mischling), Schwanzwedeln als "wag"' },
  { id: 'dog_white', w: 24, h: 24, footY: 22, anims: petAnims('wag'), frameRate: 8, description: 'Weiss-schwarzer Hund (Border Collie)' },
  { id: 'dog_golden', w: 24, h: 24, footY: 22, anims: petAnims('wag'), frameRate: 8, description: 'Golden Retriever' },
  { id: 'cat_orange', w: 20, h: 20, footY: 18, anims: petAnims('groom'), frameRate: 6, description: 'Orange getigerte Katze, "groom" = putzt sich' },
  { id: 'cat_black', w: 20, h: 20, footY: 18, anims: petAnims('groom'), frameRate: 6, description: 'Schwarze Katze mit weissen Pfoten' },
  { id: 'bird', w: 12, h: 12, footY: 11, anims: { perch: [0, 1], peck: [2, 3], fly_left: [4, 5], fly_right: [6, 7] }, frameRate: 6, description: 'Spatz: sitzen, picken, fliegen' },
  { id: 'pigeon', w: 14, h: 12, footY: 11, anims: { perch: [0, 1], peck: [2, 3], fly_left: [4, 5], fly_right: [6, 7] }, frameRate: 6, description: 'Taube (grau, schillernder Hals)' },
  { id: 'duck_swim', w: 20, h: 16, footY: 14, anims: { swim_left: [0, 1], swim_right: [2, 3], dive: [4, 5] }, frameRate: 3, description: 'Ente auf dem Wasser (Wasserlinie sichtbar), dive = taucht ab' },
  { id: 'squirrel', w: 14, h: 14, footY: 13, anims: { idle_left: [0, 1], idle_right: [2, 3], run_left: [4, 5], run_right: [6, 7] }, frameRate: 8, description: 'Eichhörnchen mit buschigem Schwanz' },
  { id: 'rabbit', w: 14, h: 14, footY: 13, anims: { idle_left: [0, 1], idle_right: [2, 3], hop_left: [4, 5], hop_right: [6, 7] }, frameRate: 6, description: 'Wildkaninchen (graubraun)' },
  { id: 'butterfly', w: 8, h: 8, footY: 8, anims: { yellow: [0, 1], white: [2, 3], blue: [4, 5], orange: [6, 7] }, frameRate: 10, description: 'Schmetterling in 4 Farben, 2 Flügelframes' },
  { id: 'car_red', w: 64, h: 36, footY: 34, anims: { drive_left: [0, 1], drive_right: [2, 3] }, frameRate: 8, description: 'Kleines rotes Auto, Seitenansicht (3/4 von oben), Räder drehen sich' },
  { id: 'car_blue', w: 64, h: 36, footY: 34, anims: { drive_left: [0, 1], drive_right: [2, 3] }, frameRate: 8, description: 'Blaues Auto' },
  { id: 'van_delivery', w: 80, h: 44, footY: 42, anims: { drive_left: [0, 1], drive_right: [2, 3] }, frameRate: 8, description: 'Weisser Lieferwagen "FRISCH" mit grünem Streifen' },
  ...['a', 'b', 'c'].map((v) => ({
    id: `cyclist_${v}`,
    w: 32,
    h: 40,
    footY: 38,
    anims: { ride_left: [0, 1], ride_right: [2, 3], ride_down: [4, 5], ride_up: [6, 7] },
    frameRate: 8,
    description: `Radfahrer Variante ${v} (Person + Fahrrad, unterschiedliche Kleidung/Helm)`,
  })),
  { id: 'fx_leaf', w: 5, h: 5, footY: 5, anims: { green: [0], yellow: [1], orange: [2] }, frameRate: 1, description: 'Fallendes Blatt (3 Farben)' },
  { id: 'fx_sparkle', w: 7, h: 7, footY: 7, anims: { twinkle: [0, 1, 2] }, frameRate: 6, description: 'Glitzern auf dem Wasser' },
  { id: 'fx_smoke', w: 8, h: 8, footY: 8, anims: { puff: [0, 1, 2] }, frameRate: 4, description: 'Schornsteinrauch-Wölkchen' },
  { id: 'fx_firefly', w: 5, h: 5, footY: 5, anims: { glow: [0, 1] }, frameRate: 4, description: 'Glühwürmchen (nachts)' },
  { id: 'fx_note', w: 8, h: 8, footY: 8, anims: { note: [0, 1] }, frameRate: 2, description: 'Musiknote (Vogelgesang / Radio)' },
  { id: 'fx_heart', w: 8, h: 8, footY: 8, anims: { heart: [0, 1] }, frameRate: 3, description: 'Kleines Herz beim Streicheln' },
  { id: 'balloon', w: 32, h: 48, footY: 48, anims: { float: [0, 1] }, frameRate: 1, description: 'Heissluftballon (FitTown-Farben), schwebt über die Stadt' },
  { id: 'ball', w: 8, h: 8, footY: 8, anims: { roll: [0, 1, 2, 3] }, frameRate: 10, description: 'Bunter Ball, rollt' },
  { id: 'emote_bubble', w: 22, h: 22, footY: 22, anims: { pop: [0] }, frameRate: 1, description: 'Sprechblase für Emotes (Icon wird mittig darübergelegt)' },
];

export const CREATURE_MAP: Record<string, CreatureSheetSpec> = Object.fromEntries(CREATURE_SHEETS.map((c) => [c.id, c]));

export const creatureFrameCount = (spec: CreatureSheetSpec) => Math.max(...Object.values(spec.anims).flat()) + 1;
