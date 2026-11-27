import { useEffect, useState } from 'react';
import { AccountChip } from '../../components/AccountChip';
import { Button } from '../../components/Button';
import { CloudConflictModal } from '../../components/CloudConflictModal';
import { useSavePeek } from '../../hooks/useSavePeek';
import { audio } from '../../services/audioService';
import { saveService } from '../../services/saveService';
import { useGameStore } from '../../stores/gameStore';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { weekdayOf } from '../../utils/format';
import { AccountPanel } from '../account/AccountPanel';
import { SettingsPanel } from '../settings/SettingsPanel';
import { Credits } from './Credits';
import { MenuBackground } from './MenuBackground';
import { PixelLogo } from './PixelLogo';

/** Hauptmenü mit Logo, Neues Spiel, Fortsetzen, Einstellungen, Credits und Version. */
export function MainMenu() {
  const { loading, info, refresh } = useSavePeek();
  const panel = useUiStore((s) => s.panel);
  const [credits, setCredits] = useState(false);
  const [busy, setBusy] = useState(false);
  const ui = useUiStore.getState;

  useEffect(() => {
    audio.setMood('menu');
  }, []);

  // Cloud-Abgleich (Konflikt gelöst / Cloud-Stand übernommen) → Spielstand-Vorschau aktualisieren
  const cloudKey = useOnlineStore((s) => `${s.cloud.conflict ? 1 : 0}:${s.cloud.lastSyncAt ?? 0}`);
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudKey]);

  const startNew = () => {
    const go = () => {
      ui().resetForMenu();
      ui().setScreen('creator');
    };
    if (info) {
      ui().askConfirm({
        title: 'Neues Spiel starten?',
        text: info.valid
          ? `Dein bisheriger Spielstand (${info.name}, Tag ${info.day}) wird beim Start überschrieben.`
          : 'Der vorhandene (beschädigte) Spielstand wird beim Start überschrieben.',
        confirmLabel: 'Neues Spiel',
        danger: true,
        onConfirm: go,
      });
    } else go();
  };

  const continueGame = async () => {
    setBusy(true);
    try {
      const r = await saveService.load();
      if (!r.ok) {
        ui().toast(r.error, 'error');
        await refresh();
        return;
      }
      useGameStore.getState().loadState(r.state);
      ui().resetForMenu();
      ui().setScreen('game');
      if (r.fromBackup) ui().toast('Der letzte Spielstand war beschädigt – das Backup wurde geladen.', 'warning');
      else if (r.repaired.length) ui().toast(`Spielstand repariert: ${[...new Set(r.repaired)].join(', ')}`, 'warning');
    } finally {
      setBusy(false);
    }
  };

  const savedLabel = info?.valid
    ? `${info.name} · Tag ${info.day} (${weekdayOf(info.day ?? 1)}) · Level ${info.level}`
    : undefined;

  return (
    <div className="screen main-menu">
      <MenuBackground />
      <div className="menu-center">
        <PixelLogo />
        <p className="menu-tagline">Dein gemütliches Fitness-Leben in einer kleinen Pixelstadt</p>
        <nav className="menu-card window" aria-label="Hauptmenü">
          <Button variant="primary" size="lg" block icon="heart" onClick={startNew} disabled={loading}>
            Neues Spiel
          </Button>
          <Button size="lg" block icon="home" onClick={continueGame} disabled={!info?.valid || busy}>
            Spiel fortsetzen
          </Button>
          {savedLabel && <div className="menu-save-info">{savedLabel}</div>}
          {info && !info.valid && <div className="menu-save-error">⚠ {info.error ?? 'Spielstand beschädigt.'} Du kannst ein neues Spiel starten.</div>}
          <div className="menu-row">
            <Button block icon="settings" onClick={() => ui().openPanel({ id: 'settings' })}>
              Einstellungen
            </Button>
            <Button block icon="star" onClick={() => setCredits(true)}>
              Credits
            </Button>
          </div>
        </nav>
      </div>
      <AccountChip />
      <div className="menu-version">v{__APP_VERSION__}</div>
      {panel?.id === 'settings' && <SettingsPanel inGame={false} onSaveChanged={refresh} />}
      {panel?.id === 'account' && <AccountPanel key={panel.tab ?? 'default'} tab={panel.tab} />}
      <CloudConflictModal />
      {credits && <Credits onClose={() => setCredits(false)} />}
    </div>
  );
}
