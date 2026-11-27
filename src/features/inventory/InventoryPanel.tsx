import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { EffectList } from '../../components/EffectList';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { Tabs } from '../../components/Tabs';
import { getItem, ITEM_CATEGORY_LABELS } from '../../data/items';
import { useFullGame } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { itemEffects } from '../../systems/food';
import { usedSlots } from '../../systems/inventory';
import { isEquipped } from '../../systems/wardrobe';
import type { GameState, ItemCategory, ItemDef } from '../../types/game';

type Filter = 'all' | 'food' | 'meal' | 'gear' | 'consumable';

const FILTERS: { id: Filter; label: string; icon: string }[] = [
  { id: 'all', label: 'Alles', icon: 'bag' },
  { id: 'meal', label: 'Mahlzeiten', icon: 'pan' },
  { id: 'food', label: 'Zutaten', icon: 'satiety' },
  { id: 'consumable', label: 'Verbrauch', icon: 'energy' },
  { id: 'gear', label: 'Kleidung & Ausrüstung', icon: 'shoe' },
];

const matches = (f: Filter, c: ItemCategory) =>
  f === 'all' || (f === 'gear' ? c === 'clothing' || c === 'equipment' || c === 'furniture' : c === f);

function actionLabel(g: GameState, def: ItemDef): string | null {
  switch (def.category) {
    case 'meal':
      return 'Essen';
    case 'food':
      return def.food?.edible ? 'Essen' : null;
    case 'consumable':
      return 'Benutzen';
    case 'clothing':
      return g.player.appearance[def.clothing!.slot] === def.clothing!.style ? null : 'Anziehen';
    case 'equipment':
      return isEquipped(g, def.id) ? 'Ablegen' : 'Ausrüsten';
    default:
      return null;
  }
}

/** Grafisches Inventar mit Slots, Kategorien, Details und Aktionen. */
export function InventoryPanel() {
  const game = useFullGame();
  const applyItem = useGameStore((s) => s.useItem);
  const sort = useGameStore((s) => s.sortInventory);
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<number | null>(null);

  const slots = game?.inventory.slots ?? [];
  const sel = selected !== null ? slots[selected] : null;
  const selDef = sel ? getItem(sel.itemId) : undefined;
  const fx = useMemo(() => (game && selDef ? itemEffects(game, selDef.id) : null), [game, selDef]);
  if (!game) return null;

  const action = selDef ? actionLabel(game, selDef) : null;
  const wearing = selDef?.clothing && game.player.appearance[selDef.clothing.slot] === selDef.clothing.style;

  return (
    <Panel
      title="Inventar"
      icon="bag"
      wide
      subtitle={`${usedSlots(game.inventory)} / ${slots.length} Plätze belegt`}
      footer={
        <Button icon="check" onClick={sort}>
          Sortieren
        </Button>
      }
    >
      <Tabs tabs={FILTERS} value={filter} onChange={(f) => setFilter(f)} className="tabs-scroll" />
      <div className="inventory-layout">
        <div className="inv-grid" role="grid" aria-label="Inventarplätze">
          {slots.map((s, i) => {
            const def = s ? getItem(s.itemId) : undefined;
            const visible = def ? matches(filter, def.category) : filter === 'all';
            const equipped = def && (isEquipped(game, def.id) || (def.clothing && game.player.appearance[def.clothing.slot] === def.clothing.style));
            return (
              <button
                key={i}
                type="button"
                className={`inv-slot ${!visible ? 'inv-dim' : ''} ${selected === i && def ? 'inv-selected' : ''} ${equipped ? 'inv-equipped' : ''}`}
                disabled={!def}
                title={def?.name}
                onClick={() => setSelected(i)}
              >
                {def && <Icon id={def.icon} size={32} />}
                {s && s.qty > 1 && <span className="inv-qty">{s.qty}</span>}
                {equipped && <span className="inv-eq">✓</span>}
              </button>
            );
          })}
        </div>
        <aside className="inv-detail">
          {selDef && sel ? (
            <>
              <div className="inv-detail-head">
                <Icon id={selDef.icon} size={48} />
                <div>
                  <h3>{selDef.name}</h3>
                  <span className="tag">{ITEM_CATEGORY_LABELS[selDef.category]}</span>
                  <span className="muted small"> · Menge {sel.qty}</span>
                </div>
              </div>
              <p className="inv-desc">{selDef.description}</p>
              {fx && <EffectList effects={fx.effects} minutes={fx.minutes} />}
              {selDef.category === 'food' && !selDef.food?.edible && <p className="muted small">Zutat – wird in der Küche verarbeitet.</p>}
              {selDef.equipment && (
                <p className="muted small">{isEquipped(game, selDef.id) ? 'Ausgerüstet – der Bonus ist aktiv.' : 'Nicht ausgerüstet.'}</p>
              )}
              {wearing && <p className="muted small">Trägst du gerade.</p>}
              {action && (
                <Button
                  variant="primary"
                  block
                  icon={selDef.category === 'clothing' ? 'shoe' : selDef.category === 'equipment' ? 'dumbbell' : 'satiety'}
                  onClick={() => {
                    applyItem(selDef.id);
                  }}
                >
                  {action}
                </Button>
              )}
            </>
          ) : (
            <div className="inv-empty">
              <Icon id="bag" size={40} />
              <p>Wähle einen Gegenstand aus, um Details zu sehen.</p>
            </div>
          )}
        </aside>
      </div>
    </Panel>
  );
}
