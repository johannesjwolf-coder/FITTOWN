import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';
import './styles/hud.css';
import './styles/panels.css';
import './styles/online.css';
import App from './App';
import { audio } from './services/audioService';
import { useGameStore } from './stores/gameStore';
import { useUiStore } from './stores/uiStore';
import { saveService } from './services/saveService';
import { bridge } from './game/bridge';
import { initOnline } from './online/auth';
import { installCloudSync } from './online/cloudSync';
import { installMultiplayer } from './online/multiplayer/roomClient';
import { installSessionReporting } from './online/sessions';
import { installSocial } from './online/social';
import { useOnlineStore } from './stores/onlineStore';

audio.bindUnlock();
void useGameStore.getState().initSettings();

// 2.0 Online-Schicht (bleibt inaktiv, wenn Supabase nicht konfiguriert ist → Gastmodus)
installCloudSync();
installMultiplayer();
installSessionReporting();
installSocial();
void initOnline();

// Debug-Zugriff für Entwicklung und End-to-End-Tests (?debug=1).
if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug')) {
  void Promise.all([import('./online/auth'), import('./online/api'), import('./online/multiplayer/remoteRegistry'), import('./online/multiplayer/roomClient'), import('./game/world/radar')]).then(
    ([auth, api, reg, room, radar]) => {
      (window as unknown as { __fittown: unknown }).__fittown = {
        game: useGameStore,
        ui: useUiStore,
        save: saveService,
        bridge,
        online: useOnlineStore,
        auth,
        api,
        remote: reg.remoteRegistry,
        room: room.roomClient,
        radar: radar.radar,
      };
    },
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
