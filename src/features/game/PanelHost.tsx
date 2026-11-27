import { useUiStore } from '../../stores/uiStore';
import { BedPanel } from '../bed/BedPanel';
import { HelpPanel } from '../help/HelpPanel';
import { InventoryPanel } from '../inventory/InventoryPanel';
import { JobPanel } from '../job/JobPanel';
import { KitchenPanel } from '../kitchen/KitchenPanel';
import { PausePanel } from '../pause/PausePanel';
import { ProfilePanel } from '../profile/ProfilePanel';
import { QuestsPanel } from '../quests/QuestsPanel';
import { SettingsPanel } from '../settings/SettingsPanel';
import { ShopPanel } from '../shop/ShopPanel';
import { SkillsPanel } from '../skills/SkillsPanel';
import { StatsPanel } from '../stats/StatsPanel';
import { TrainingPanel } from '../training/TrainingPanel';
import { WardrobePanel } from '../wardrobe/WardrobePanel';
import { WorldMapPanel } from '../map/WorldMapPanel';

/**
 * Rendert das aktive Panel. Während eines Minigames bleibt es gemountet, aber unsichtbar
 * (damit z. B. die laufende Trainingseinheit erhalten bleibt).
 */
export function PanelHost() {
  const panel = useUiStore((s) => s.panel);
  const minigame = useUiStore((s) => Boolean(s.minigame));
  if (!panel) return null;
  let content: React.ReactNode = null;
  switch (panel.id) {
    case 'inventory':
      content = <InventoryPanel />;
      break;
    case 'shop':
      content = <ShopPanel key={panel.shopCategory ?? 'all'} category={panel.shopCategory} />;
      break;
    case 'kitchen':
      content = <KitchenPanel key={panel.kitchenTab ?? 'cook'} initialTab={panel.kitchenTab ?? 'cook'} />;
      break;
    case 'training':
      content = panel.exerciseId ? <TrainingPanel key={panel.exerciseId} exerciseId={panel.exerciseId} /> : null;
      break;
    case 'job':
      content = <JobPanel />;
      break;
    case 'bed':
      content = <BedPanel />;
      break;
    case 'wardrobe':
      content = <WardrobePanel />;
      break;
    case 'quests':
      content = <QuestsPanel />;
      break;
    case 'profile':
      content = <ProfilePanel />;
      break;
    case 'stats':
      content = <StatsPanel />;
      break;
    case 'skills':
      content = <SkillsPanel />;
      break;
    case 'settings':
      content = <SettingsPanel inGame />;
      break;
    case 'pause':
      content = <PausePanel />;
      break;
    case 'help':
      content = <HelpPanel />;
      break;
    case 'worldmap':
      content = <WorldMapPanel />;
      break;
  }
  return <div className={`panel-host ${minigame ? 'panel-hidden' : ''}`}>{content}</div>;
}
