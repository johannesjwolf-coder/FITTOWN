import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { EffectList } from '../../components/EffectList';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { Stepper } from '../../components/Stepper';
import { Tabs } from '../../components/Tabs';
import { ITEMS, SHOP_CATEGORY_LABELS } from '../../data/items';
import { useGameValue } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { MAX_PURCHASE_QTY } from '../../systems/economy';
import { capacityFor, countItem } from '../../systems/inventory';
import type { ItemDef, NeedsDelta, ShopCategory } from '../../types/game';

type Cat = ShopCategory | 'all';

const CATS: { id: Cat; label: string; icon: string }[] = [
  { id: 'all', label: 'Alles', icon: 'cart' },
  { id: 'produce', label: SHOP_CATEGORY_LABELS.produce, icon: 'satiety' },
  { id: 'cool', label: SHOP_CATEGORY_LABELS.cool, icon: 'regeneration' },
  { id: 'dry', label: SHOP_CATEGORY_LABELS.dry, icon: 'pan' },
  { id: 'snacks', label: SHOP_CATEGORY_LABELS.snacks, icon: 'energy' },
];

function itemFx(def: ItemDef): { effects: NeedsDelta; minutes?: number } | null {
  if (def.food?.edible) return { effects: { satiety: def.food.satiety, energy: def.food.energy, regeneration: def.food.regeneration, wellbeing: def.food.wellbeing } };
  if (def.consumable) return { effects: def.consumable.effects };
  return null;
}

function ShopRow({ def, coins, owned, space }: { def: ItemDef; coins: number; owned: number; space: number }) {
  const [qty, setQty] = useState(1);
  const total = def.price * qty;
  const maxQty = Math.max(1, Math.min(MAX_PURCHASE_QTY, space));
  const affordable = coins >= total;
  const fx = itemFx(def);
  const buy = () =>
    useUiStore.getState().askConfirm({
      title: 'Kaufbestätigung',
      text: `${qty}× ${def.name} für ${total} Coins kaufen?`,
      confirmLabel: `Kaufen (−${total})`,
      onConfirm: () => {
        if (useGameStore.getState().buy(def.id, qty)) setQty(1);
      },
    });
  return (
    <li className="shop-row">
      <Icon id={def.icon} size={40} className="shop-icon" />
      <div className="shop-info">
        <div className="shop-name">
          {def.name}
          <span className="shop-unit">
            <Icon id="coin" size={14} /> {def.price}
          </span>
        </div>
        <div className="shop-desc">{def.description}</div>
        <div className="shop-meta">
          {fx ? <EffectList effects={fx.effects} /> : <span className="tag">Zutat zum Kochen</span>}
          <span className="muted small">Im Inventar: {owned}</span>
        </div>
      </div>
      <div className="shop-buy">
        <Stepper value={Math.min(qty, maxQty)} min={1} max={maxQty} onChange={setQty} label="Menge" />
        <Button
          variant="primary"
          size="sm"
          className="shop-buy-btn"
          disabled={!affordable || space < qty}
          onClick={buy}
          title={!affordable ? 'Nicht genug Coins' : space < qty ? 'Inventar voll' : undefined}
        >
          {space < 1 ? 'Voll' : `Kaufen · ${total}`}
        </Button>
      </div>
    </li>
  );
}

/** Supermarkt: Lebensmittel und Snacks kaufen. */
export function ShopPanel({ category }: { category?: ShopCategory }) {
  const [cat, setCat] = useState<Cat>(category ?? 'all');
  const coins = useGameValue((g) => g.player.coins, 0);
  const inventory = useGameValue((g) => g.inventory, null);
  const items = useMemo(() => ITEMS.filter((i) => i.price > 0 && i.shopCategory && (cat === 'all' || i.shopCategory === cat)), [cat]);
  if (!inventory) return null;
  return (
    <Panel
      title={category ? SHOP_CATEGORY_LABELS[category] : 'Supermarkt'}
      icon="cart"
      wide
      subtitle={
        <span className="coin-inline">
          Dein Guthaben: <Icon id="coin" size={16} /> <strong>{coins}</strong>
        </span>
      }
    >
      <Tabs tabs={CATS} value={cat} onChange={setCat} className="tabs-scroll" />
      <ul className="shop-list">
        {items.map((def) => (
          <ShopRow key={def.id} def={def} coins={coins} owned={countItem(inventory, def.id)} space={capacityFor(inventory, def.id)} />
        ))}
      </ul>
    </Panel>
  );
}
