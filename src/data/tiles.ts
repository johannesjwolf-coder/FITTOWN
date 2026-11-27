/**
 * Bodenkacheln (32×32 px). Jede Karte beschreibt ihren Boden als Zeichenraster; ein Zeichen = eine Kachel.
 * Der Pixel-Art-Generator erzeugt für jede Kachel `variants` Varianten bzw. 16 Autotile-Masken.
 */

export const TILE_SIZE = 32;

export interface TileDef {
  char: string;
  /** Textur-Basisname, z. B. "grass" → Frames "grass_0", "grass_1" … */
  id: string;
  name: string;
  collides: boolean;
  /** Anzahl zufälliger Varianten (nicht bei Autotiles). */
  variants: number;
  /**
   * Autotile: 16 Varianten anhand der 4 Nachbarn (Bitmaske N=1, E=2, S=4, W=8; gesetzt = Nachbar ist gleicher Typ).
   * Frames heissen dann "<id>_m<mask>".
   */
  autotile?: boolean;
  /** Kachel gilt als "draussen" (für Schrittgeräusche, Park-Bonus usw.). */
  surface: 'grass' | 'stone' | 'wood' | 'tile' | 'water' | 'dirt' | 'rubber' | 'void';
}

export const TILES: TileDef[] = [
  { char: '.', id: 'grass', name: 'Gras', collides: false, variants: 4, surface: 'grass' },
  { char: ',', id: 'grass_flowers', name: 'Blumenwiese', collides: false, variants: 3, surface: 'grass' },
  { char: '#', id: 'road', name: 'Kopfsteinpflaster', collides: false, variants: 3, surface: 'stone' },
  { char: '=', id: 'sidewalk', name: 'Gehweg', collides: false, variants: 2, surface: 'stone' },
  { char: '+', id: 'plaza', name: 'Platz', collides: false, variants: 2, surface: 'stone' },
  { char: 'd', id: 'dirt', name: 'Erdweg', collides: false, variants: 3, surface: 'dirt', autotile: false },
  { char: 't', id: 'track', name: 'Laufbahn', collides: false, variants: 1, surface: 'rubber', autotile: true },
  { char: '~', id: 'water', name: 'Wasser', collides: true, variants: 1, surface: 'water', autotile: true },
  { char: 's', id: 'sand', name: 'Sand', collides: false, variants: 2, surface: 'dirt' },
  // Innenräume
  { char: 'f', id: 'floor_wood', name: 'Holzboden', collides: false, variants: 3, surface: 'wood' },
  { char: 'k', id: 'floor_kitchen', name: 'Küchenfliesen', collides: false, variants: 1, surface: 'tile' },
  { char: 'g', id: 'floor_gym', name: 'Gummiboden', collides: false, variants: 2, surface: 'rubber' },
  { char: 'm', id: 'floor_market', name: 'Ladenfliesen', collides: false, variants: 2, surface: 'tile' },
  { char: 'W', id: 'wall_top', name: 'Wandkrone', collides: true, variants: 1, surface: 'void' },
  { char: 'h', id: 'wall_home', name: 'Tapete', collides: true, variants: 2, surface: 'void' },
  { char: 'y', id: 'wall_gym', name: 'Studiowand', collides: true, variants: 2, surface: 'void' },
  { char: 'n', id: 'wall_market', name: 'Ladenwand', collides: true, variants: 2, surface: 'void' },
  { char: 'D', id: 'doormat', name: 'Fussmatte', collides: false, variants: 1, surface: 'tile' },
  { char: ' ', id: 'void', name: 'Leere', collides: true, variants: 1, surface: 'void' },
];

export const TILE_BY_CHAR: Record<string, TileDef> = Object.fromEntries(TILES.map((t) => [t.char, t]));
