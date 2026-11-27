import { useState } from 'react';
import { Button } from '../../components/Button';
import { EffectList } from '../../components/EffectList';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { Tabs } from '../../components/Tabs';
import { ACTIVITY_CONFIG } from '../../config/balancing';
import { getItem } from '../../data/items';
import { RECIPES } from '../../data/recipes';
import { useFullGame } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { checkIngredients, isRecipeUnlocked, itemEffects } from '../../systems/food';
import { countItem } from '../../systems/inventory';
import type { GameState, ItemDef, RecipeDef } from '../../types/game';

type Tab = 'cook' | 'eat' | 'pantry';

function RecipeCard({ game, recipe }: { game: GameState; recipe: RecipeDef }) {
  const alternatives = recipe.ingredients.find((i) => i.oneOf.length > 1);
  const [prefer, setPrefer] = useState<string | undefined>(alternatives?.oneOf.find((id) => countItem(game.inventory, id) > 0) ?? alternatives?.oneOf[0]);
  const unlocked = isRecipeUnlocked(game, recipe);
  const checks = checkIngredients(game.inventory, recipe, prefer);
  const ready = unlocked && checks.every((c) => c.chosen);
  const result = getItem(recipe.resultItemId);
  const fx = result ? itemEffects(game, result.id) : null;
  return (
    <li className={`recipe-card ${!unlocked ? 'locked' : ''}`}>
      <div className="recipe-head">
        <Icon id={result?.icon ?? 'pan'} size={40} />
        <div>
          <h3>{recipe.name}</h3>
          <p className="muted small">{recipe.description}</p>
        </div>
      </div>
      {!unlocked ? (
        <p className="locked-note">
          <Icon id="lock" size={16} /> Benötigt Kochen Level {recipe.requiredCookingLevel}
        </p>
      ) : (
        <>
          <ul className="ingredients">
            {recipe.ingredients.map((ing, i) => {
              const c = checks[i];
              if (ing.oneOf.length > 1)
                return (
                  <li key={i} className="ingredient-alt">
                    {ing.oneOf.map((id) => {
                      const have = countItem(game.inventory, id);
                      const def = getItem(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`ingredient chip ${prefer === id ? 'chip-active' : ''} ${have >= ing.qty ? 'have' : 'missing'}`}
                          onClick={() => setPrefer(id)}
                          title={`${def?.name}: ${have} vorhanden`}
                        >
                          <Icon id={def?.icon ?? id} size={20} />
                          {ing.qty}× {def?.name} <span className="ing-count">({have})</span>
                        </button>
                      );
                    })}
                  </li>
                );
              const id = ing.oneOf[0];
              const def = getItem(id);
              return (
                <li key={i} className={`ingredient ${c.chosen ? 'have' : 'missing'}`} title={`${c.available} vorhanden`}>
                  <Icon id={def?.icon ?? id} size={20} />
                  {ing.qty}× {def?.name} <span className="ing-count">({c.available})</span>
                </li>
              );
            })}
          </ul>
          {fx && <EffectList effects={fx.effects} />}
          <div className="recipe-foot">
            <span className="muted small">
              <Icon id="clock" size={14} /> {recipe.minutes} Min. · +{recipe.cookingXp} Koch-XP · +{recipe.xp} XP
            </span>
            <Button variant="primary" icon="pan" disabled={!ready} onClick={() => useGameStore.getState().cook(recipe.id, prefer)}>
              Kochen
            </Button>
          </div>
        </>
      )}
    </li>
  );
}

function EatList({ game }: { game: GameState }) {
  const ids = [...new Set(game.inventory.slots.flatMap((s) => (s ? [s.itemId] : [])))];
  const edible = ids
    .map((id) => getItem(id))
    .filter((d): d is ItemDef => Boolean(d) && (d!.category === 'meal' || d!.category === 'consumable' || Boolean(d!.food?.edible)));
  if (!edible.length)
    return (
      <div className="empty-state">
        <Icon id="satiety" size={40} />
        <p>Nichts Essbares im Inventar. Koche etwas, hol dir Haferbrei aus dem Vorrat oder geh einkaufen!</p>
      </div>
    );
  return (
    <ul className="eat-list">
      {edible.map((d) => {
        const fx = itemEffects(game, d.id);
        return (
          <li key={d.id} className="eat-row">
            <Icon id={d.icon} size={36} />
            <div className="eat-info">
              <div className="shop-name">
                {d.name} <span className="muted small">× {countItem(game.inventory, d.id)}</span>
              </div>
              {fx && <EffectList effects={fx.effects} minutes={fx.minutes} />}
            </div>
            <Button variant="primary" size="sm" onClick={() => useGameStore.getState().useItem(d.id)}>
              {d.category === 'consumable' ? 'Benutzen' : 'Essen'}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function Pantry({ game }: { game: GameState }) {
  const cfg = ACTIVITY_CONFIG.freeMeal;
  const left = Math.max(0, cfg.perDay - game.daily.freeMealsTaken);
  const porridge = getItem(cfg.itemId);
  return (
    <div className="pantry">
      <Icon id={porridge?.icon ?? 'porridge'} size={56} />
      <h3>Vorratsschrank</h3>
      <p>
        Im Vorrat ist immer etwas Haferbrei – kostenlos, damit niemand hungrig bleibt. Noch <strong>{left}</strong> von {cfg.perDay} Portionen heute.
      </p>
      {porridge && <EffectList effects={itemEffects(game, porridge.id)?.effects ?? {}} />}
      <Button variant="primary" icon="satiety" disabled={left <= 0} onClick={() => useGameStore.getState().takeFreeMeal()}>
        Portion nehmen
      </Button>
    </div>
  );
}

/** Küche: Kochen, Essen und Gratis-Vorrat. */
export function KitchenPanel({ initialTab = 'cook' }: { initialTab?: Tab }) {
  const game = useFullGame();
  const [tab, setTab] = useState<Tab>(initialTab);
  if (!game) return null;
  return (
    <Panel title="Küche" icon="pan" wide subtitle={`Kochen Level ${game.skills.cooking.level} · Mahlzeiten wirken stärker, je besser du kochst`}>
      <Tabs
        tabs={[
          { id: 'cook', label: 'Kochen', icon: 'pan' },
          { id: 'eat', label: 'Essen', icon: 'satiety' },
          { id: 'pantry', label: 'Vorrat', icon: 'home', badge: Math.max(0, ACTIVITY_CONFIG.freeMeal.perDay - game.daily.freeMealsTaken) },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'cook' && (
        <ul className="recipe-list">
          {RECIPES.map((r) => (
            <RecipeCard key={r.id} game={game} recipe={r} />
          ))}
        </ul>
      )}
      {tab === 'eat' && <EatList game={game} />}
      {tab === 'pantry' && <Pantry game={game} />}
    </Panel>
  );
}
