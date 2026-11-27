import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { saveService } from '../../services/saveService';
import { useGameStore } from '../../stores/gameStore';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import type { Settings, TimeSpeed } from '../../types/game';
import { enterGameWith, exportState, goToMenu, pickFile } from './saveActions';

function Toggle({ label, value, onChange, icon }: { label: string; value: boolean; onChange: (v: boolean) => void; icon?: string }) {
  return (
    <label className="setting-row">
      {icon && <Icon id={icon} size={20} />}
      <span className="setting-label">{label}</span>
      <button type="button" role="switch" aria-checked={value} className={`switch ${value ? 'on' : ''}`} onClick={() => onChange(!value)}>
        <span />
      </button>
    </label>
  );
}

function Slider({ label, value, onChange, disabled }: { label: string; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <label className={`setting-row ${disabled ? 'disabled' : ''}`}>
      <span className="setting-label indent">{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} disabled={disabled} onChange={(e) => onChange(Number(e.target.value) / 100)} />
      <span className="setting-val">{Math.round(value * 100)} %</span>
    </label>
  );
}

function Segmented<T extends string | number>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="setting-row">
      <span className="setting-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.id)} type="button" role="radio" aria-checked={o.id === value} className={o.id === value ? 'seg-active' : ''} onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Verknüpfung zum Online-Konto (Anmeldung, Multiplayer, Cloud, Privatsphäre). */
function OnlineSettingsLink() {
  const status = useOnlineStore((st) => st.status);
  const username = useOnlineStore((st) => st.profile?.username ?? null);
  const text =
    status === 'disabled'
      ? 'Auf dieser Version ist kein Online-Server eingerichtet – du spielst im Gastmodus.'
      : status === 'ready'
        ? `Angemeldet als @${username ?? '…'} · Multiplayer, Cloud-Speicherstand & Privatsphäre`
        : 'Konto erstellen oder anmelden für Freunde, Multiplayer, Ranglisten und Cloud-Speicherstand.';
  return (
    <section className="settings-section">
      <h3 className="section-title">
        <Icon id="globe" size={20} /> Online & Multiplayer
      </h3>
      <div className="online-link">
        <span className="small">{text}</span>
        {status !== 'disabled' && (
          <Button size="sm" icon={status === 'ready' ? 'settings' : 'login'} onClick={() => useUiStore.getState().openPanel({ id: 'account', tab: status === 'ready' ? 'cloud' : undefined })}>
            {status === 'ready' ? 'Öffnen' : 'Anmelden'}
          </Button>
        )}
      </div>
    </section>
  );
}

/** Einstellungen (Audio, Spielzeit, Steuerung, Spielstand). */
export function SettingsPanel({ inGame, onSaveChanged }: { inGame: boolean; onSaveChanged?: () => void }) {
  const s = useGameStore((st) => st.settings);
  const update = (patch: Partial<Settings>) => useGameStore.getState().updateSettings(patch);
  const lastSavedAt = useGameStore((st) => st.lastSavedAt);
  const ui = useUiStore.getState;

  const doImport = async () => {
    const text = await pickFile();
    if (!text) return;
    const apply = async () => {
      const r = await saveService.importSave(text);
      if (!r.ok) {
        ui().toast(r.error, 'error');
        return;
      }
      ui().toast(`Spielstand „${r.state.player.name}“ (Tag ${r.state.time.day}) importiert.`, 'success', 'save');
      if (inGame) enterGameWith(r.state);
      else onSaveChanged?.();
    };
    ui().askConfirm({
      title: 'Spielstand importieren?',
      text: 'Der aktuell gespeicherte Spielstand wird durch die importierte Datei ersetzt.',
      confirmLabel: 'Importieren',
      danger: true,
      onConfirm: () => void apply(),
    });
  };

  const doExportStored = async () => {
    const r = await saveService.load();
    if (!r.ok) {
      ui().toast(r.error, 'error');
      return;
    }
    exportState(r.state);
  };

  const doDelete = () =>
    ui().askConfirm({
      title: 'Spielstand löschen?',
      text: 'Dein Fortschritt wird unwiderruflich gelöscht (inklusive Backup). Exportiere ihn vorher, wenn du ihn behalten möchtest.',
      confirmLabel: 'Endgültig löschen',
      danger: true,
      onConfirm: async () => {
        if (inGame) await goToMenu({ discard: true });
        await saveService.deleteSave();
        ui().toast('Spielstand gelöscht.', 'info');
        onSaveChanged?.();
      },
    });

  return (
    <Panel title="Einstellungen" icon="settings">
      <OnlineSettingsLink />
      <section className="settings-section">
        <h3 className="section-title">Audio</h3>
        <Toggle label="Musik" icon="music" value={s.musicEnabled} onChange={(v) => update({ musicEnabled: v })} />
        <Slider label="Lautstärke Musik" value={s.musicVolume} disabled={!s.musicEnabled} onChange={(v) => update({ musicVolume: v })} />
        <Toggle label="Soundeffekte" icon="sound" value={s.sfxEnabled} onChange={(v) => update({ sfxEnabled: v })} />
        <Slider label="Lautstärke Effekte" value={s.sfxVolume} disabled={!s.sfxEnabled} onChange={(v) => update({ sfxVolume: v })} />
      </section>
      <section className="settings-section">
        <h3 className="section-title">Spiel</h3>
        <Segmented<TimeSpeed>
          label="Spielgeschwindigkeit"
          value={s.timeSpeed}
          onChange={(v) => update({ timeSpeed: v })}
          options={[
            { id: 0.5, label: '0.5×' },
            { id: 1, label: '1×' },
            { id: 2, label: '2×' },
          ]}
        />
        <p className="muted small indent">1× = eine Spielstunde pro Echtminute (ein Tag ≈ 16 Minuten).</p>
        <Segmented<Settings['touchControls']>
          label="Touch-Steuerung"
          value={s.touchControls}
          onChange={(v) => update({ touchControls: v })}
          options={[
            { id: 'auto', label: 'Auto' },
            { id: 'on', label: 'An' },
            { id: 'off', label: 'Aus' },
          ]}
        />
        <Toggle label="Reduzierte Bewegung" icon="heart" value={s.reduceMotion} onChange={(v) => update({ reduceMotion: v })} />
      </section>
      <section className="settings-section">
        <h3 className="section-title">Spielstand</h3>
        {inGame ? (
          <>
            <div className="button-row">
              <Button
                icon="save"
                onClick={async () => {
                  if (await useGameStore.getState().saveNow()) ui().toast('Spiel gespeichert.', 'success', 'save');
                }}
              >
                Jetzt speichern
              </Button>
              <Button
                icon="bag"
                onClick={() => {
                  useGameStore.getState().syncPosition();
                  const g = useGameStore.getState().game;
                  if (g) exportState(g);
                }}
              >
                Exportieren
              </Button>
              <Button icon="home" onClick={() => void doImport()}>
                Importieren
              </Button>
            </div>
            {lastSavedAt && <p className="muted small">Zuletzt gespeichert um {new Date(lastSavedAt).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })} Uhr. Autosave ist aktiv.</p>}
          </>
        ) : (
          <div className="button-row">
            <Button icon="bag" onClick={() => void doExportStored()}>
              Exportieren
            </Button>
            <Button icon="home" onClick={() => void doImport()}>
              Importieren
            </Button>
          </div>
        )}
        <Button variant="danger" size="sm" icon="lock" onClick={doDelete}>
          Spielstand löschen
        </Button>
      </section>
    </Panel>
  );
}
