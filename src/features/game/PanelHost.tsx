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
import { AccountPanel } from '../account/AccountPanel';
import { ActivityPanel } from '../activity/ActivityPanel';
import { CareerPanel } from '../career/CareerPanel';
import { ClubsPanel } from '../clubs/ClubsPanel';
import { CollectionPanel } from '../collection/CollectionPanel';
import { CommunityPanel } from '../community/CommunityPanel';
import { EventsPanel } from '../events/EventsPanel';
import { LeaderboardsPanel } from '../leaderboards/LeaderboardsPanel';
import { NotificationsPanel } from '../notifications/NotificationsPanel';
import { PlayerProfilePanel } from '../player/PlayerProfilePanel';
import { SeasonPanel } from '../season/SeasonPanel';
import { SocialPanel } from '../social/SocialPanel';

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
    // 2.0 – Online & Karriere
    case 'account':
      content = <AccountPanel key={panel.tab ?? 'default'} tab={panel.tab} />;
      break;
    case 'social':
      content = <SocialPanel key={panel.tab ?? 'default'} tab={panel.tab} />;
      break;
    case 'notifications':
      content = <NotificationsPanel />;
      break;
    case 'playerProfile':
      content = <PlayerProfilePanel key={panel.playerId ?? 'none'} playerId={panel.playerId} />;
      break;
    case 'leaderboards':
      content = <LeaderboardsPanel />;
      break;
    case 'career':
      content = <CareerPanel />;
      break;
    case 'collection':
      content = <CollectionPanel />;
      break;
    case 'season':
      content = <SeasonPanel key={panel.tab ?? 'default'} tab={panel.tab} />;
      break;
    case 'events':
      content = <EventsPanel key={panel.eventId ?? 'none'} eventId={panel.eventId} />;
      break;
    case 'clubs':
      content = <ClubsPanel key={panel.clubId ?? 'none'} clubId={panel.clubId} />;
      break;
    case 'community':
      content = <CommunityPanel />;
      break;
    case 'activity':
      content = <ActivityPanel key={panel.activityId ?? 'none'} activityId={panel.activityId} />;
      break;
  }
  return <div className={`panel-host ${minigame ? 'panel-hidden' : ''}`}>{content}</div>;
}
