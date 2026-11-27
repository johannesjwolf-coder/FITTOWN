import { useEffect } from 'react';
import { Panel } from '../../components/Panel';

/** Credits & Lizenzen. */
export function Credits({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <Panel title="Credits" icon="star" onClose={onClose}>
      <div className="prose">
        <p>
          <strong>FitTown</strong> ist ein gemütlicher Fitness-Lebenssimulator. Trainiere, koche, lerne die Nachbarn kennen und finde deinen eigenen
          Rhythmus.
        </p>
        <h3>Technik</h3>
        <ul>
          <li>React · TypeScript · Vite</li>
          <li>Phaser 3 (Spielwelt & Minigames)</li>
          <li>Zustand (Spielzustand)</li>
          <li>vite-plugin-pwa (Offline-Fähigkeit)</li>
        </ul>
        <h3>Grafik & Audio</h3>
        <p>
          Alle Pixel-Grafiken (Kacheln, Gebäude, Möbel, Charaktere, Icons) und alle Klänge inklusive Musik werden zur Laufzeit im Code erzeugt. Es
          werden keine fremden Bild- oder Audiodateien verwendet.
        </p>
        <h3>Schriften</h3>
        <ul>
          <li>
            Jersey 10 – Sarah Cadigan-Fried, SIL Open Font License 1.1 (via @fontsource)
          </li>
          <li>Nunito – Vernon Adams u. a., SIL Open Font License 1.1 (via @fontsource)</li>
        </ul>
        <p className="muted">Keine Mikrotransaktionen. Keine Werbung. Nur gute Laune.</p>
      </div>
    </Panel>
  );
}
