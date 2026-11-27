import { useState } from 'react';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { useFullGame } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { isStyleAvailable } from '../../systems/wardrobe';
import type { Appearance } from '../../types/game';
import { AppearanceEditor } from '../creator/AppearanceEditor';
import { PreviewStage } from '../creator/PreviewStage';

/** Kleiderschrank / Umkleide / Spiegel: Outfit und Frisur ändern. */
export function WardrobePanel() {
  const game = useFullGame();
  const [draft, setDraft] = useState<Appearance | null>(() => game?.player.appearance ?? null);
  if (!game || !draft) return null;
  const changed = JSON.stringify(draft) !== JSON.stringify(game.player.appearance);
  return (
    <Panel
      title="Kleiderschrank"
      icon="shoe"
      wide
      subtitle="Neue Stile schaltest du über Quests und Level frei."
      footer={
        <>
          <Button variant="ghost" disabled={!changed} onClick={() => setDraft(game.player.appearance)}>
            Zurücksetzen
          </Button>
          <Button
            variant="primary"
            icon="check"
            disabled={!changed}
            onClick={() => {
              if (useGameStore.getState().changeOutfit(draft)) useUiStore.getState().closePanel();
            }}
          >
            Anziehen
          </Button>
        </>
      }
    >
      <div className="wardrobe-layout">
        <div className="wardrobe-preview">
          <PreviewStage appearance={draft} scale={4} />
        </div>
        <div className="wardrobe-options">
          <AppearanceEditor value={draft} onChange={setDraft} mode="outfit" isAvailable={(slot, id) => isStyleAvailable(game, slot, id)} />
        </div>
      </div>
    </Panel>
  );
}
