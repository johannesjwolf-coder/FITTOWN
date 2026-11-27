import { useCallback, useEffect, useState } from 'react';
import { saveService } from '../services/saveService';

export interface SavePeek {
  valid: boolean;
  name?: string;
  day?: number;
  level?: number;
  savedAt?: string;
  error?: string;
}

/** Kurzinfo zum gespeicherten Spielstand für das Hauptmenü. */
export function useSavePeek() {
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<SavePeek | null>(null);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setInfo(await saveService.peek());
    } catch {
      setInfo({ valid: false, error: 'Spielstand konnte nicht gelesen werden.' });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { loading, info, refresh };
}
