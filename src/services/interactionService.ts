/**
 * Übersetzt Interaktionen in der Welt (Objekte, NPCs, Schilder) in UI-Aktionen und Store-Aufrufe.
 * Phaser kennt keine UI-Details – es ruft nur handleInteraction() auf.
 */
import { NPC_MAP } from '../data/npcs';
import { pickDialogue } from '../systems/npcs';
import { useGameStore } from '../stores/gameStore';
import { useUiStore, type DialogOption } from '../stores/uiStore';
import type { InteractionDef, MapId } from '../types/game';
import { audio } from './audioService';

export interface InteractionContext {
  mapId: MapId;
  isPark: boolean;
  /** Joggen starten/beenden (nur Park). */
  toggleJog?: () => void;
  /** Wird aufgerufen, wenn ein NPC-Gespräch endet. */
  onTalkEnd?: () => void;
}

const ui = () => useUiStore.getState();
const store = () => useGameStore.getState();

function talk(npcId: string, ctx: InteractionContext) {
  const def = NPC_MAP[npcId];
  const g = store().game;
  if (!def || !g) return;
  const text = pickDialogue(def, g.npcs[npcId], g.time.minutes);
  store().talkTo(npcId);
  audio.play('talk');
  const close = () => {
    ui().closeDialog();
    ctx.onTalkEnd?.();
  };
  const options: DialogOption[] = [];
  if (def.services?.includes('shop'))
    options.push({
      label: 'Einkaufen',
      primary: true,
      onSelect: () => {
        close();
        ui().openPanel({ id: 'shop' });
      },
    });
  if (def.services?.includes('job'))
    options.push({
      label: 'Schicht übernehmen',
      onSelect: () => {
        close();
        ui().openPanel({ id: 'job' });
      },
    });
  if (def.services?.includes('trainingTips'))
    options.push({
      label: 'Noch ein Tipp?',
      onSelect: () => {
        const gg = store().game;
        if (!gg) return close();
        store().talkTo(npcId);
        audio.play('talk');
        ui().showDialog({ speaker: def.name, npcId, text: pickDialogue(def, gg.npcs[npcId], gg.time.minutes), options: [{ label: 'Danke!', primary: true, onSelect: close }] });
      },
    });
  options.push({ label: 'Tschüss!', onSelect: close });
  ui().showDialog({ speaker: def.name, npcId, text, options });
}

export function handleInteraction(def: InteractionDef, ctx: InteractionContext): void {
  const s = store();
  switch (def.kind) {
    case 'bed':
      ui().openPanel({ id: 'bed' });
      break;
    case 'wardrobe':
    case 'mirror':
      ui().openPanel({ id: 'wardrobe' });
      break;
    case 'fridge':
    case 'table':
      ui().openPanel({ id: 'kitchen', kitchenTab: 'eat' });
      break;
    case 'stove':
      ui().openPanel({ id: 'kitchen', kitchenTab: 'cook' });
      break;
    case 'pantry':
      ui().openPanel({ id: 'kitchen', kitchenTab: 'pantry' });
      break;
    case 'tv':
      s.watchTv();
      break;
    case 'exercise':
      ui().openPanel({ id: 'training', exerciseId: def.exerciseId });
      break;
    case 'shop':
      ui().openPanel({ id: 'shop', shopCategory: def.category });
      break;
    case 'job':
      ui().openPanel({ id: 'job' });
      break;
    case 'bench':
      s.restBench(ctx.isPark);
      break;
    case 'stretch':
      s.stretch(ctx.isPark);
      break;
    case 'water':
      s.drinkWater();
      break;
    case 'statsBoard':
      ui().openPanel({ id: 'stats' });
      break;
    case 'jogStart':
      ctx.toggleJog?.();
      break;
    case 'sign':
      audio.play('open');
      ui().showDialog({ title: def.title, text: def.text });
      break;
    case 'locked':
      audio.play('door');
      ui().showDialog({ text: def.text });
      break;
    case 'npc':
      talk(def.npcId, ctx);
      break;
  }
}
