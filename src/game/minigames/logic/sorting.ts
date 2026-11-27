/**
 * Sortier-Minigame (Supermarkt-Schicht): Waren dem richtigen Regal zuordnen, bevor die Zeit abläuft.
 */
import { ITEMS } from '../../../data/items';
import type { ShopCategory } from '../../../types/game';

export type Bin = 'cool' | 'produce' | 'dry';
export const BINS: Bin[] = ['cool', 'produce', 'dry'];
export const BIN_LABELS: Record<Bin, string> = { cool: 'Kühlregal', produce: 'Obst & Gemüse', dry: 'Trocken & Snacks' };

export const binFor = (c: ShopCategory | undefined): Bin => (c === 'cool' ? 'cool' : c === 'produce' ? 'produce' : 'dry');

export interface SortItem {
  itemId: string;
  bin: Bin;
}

export class SortingLogic {
  readonly items: SortItem[];
  index = 0;
  correct = 0;
  timeLeft: number;
  readonly timePerItem: number;

  constructor(total: number, intensity: number, seed = 3) {
    const pool = ITEMS.filter((i) => i.price > 0 && i.shopCategory && i.shopCategory !== 'icecream').map((i) => ({ itemId: i.id, bin: binFor(i.shopCategory) }));
    let s = seed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    this.items = Array.from({ length: total }, () => pool[Math.floor(rand() * pool.length)]);
    this.timePerItem = Math.max(1.3, 3.2 - Math.max(0, Math.min(1, intensity)) * 1.6);
    this.timeLeft = this.timePerItem;
  }

  get current(): SortItem | null {
    return this.items[this.index] ?? null;
  }

  get finished() {
    return this.index >= this.items.length;
  }

  /** Zeit fortschreiben. Gibt 'timeout' zurück, wenn ein Artikel verpasst wurde. */
  update(dt: number): 'timeout' | null {
    if (this.finished) return null;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.advance();
      return 'timeout';
    }
    return null;
  }

  choose(bin: Bin): boolean | null {
    const cur = this.current;
    if (!cur) return null;
    const ok = cur.bin === bin;
    if (ok) this.correct++;
    this.advance();
    return ok;
  }

  private advance() {
    this.index++;
    // Mit der Zeit wird es etwas schneller.
    this.timeLeft = Math.max(1.1, this.timePerItem - this.index * 0.04);
  }
}
