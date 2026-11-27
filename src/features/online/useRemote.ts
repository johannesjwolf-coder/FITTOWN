/**
 * Kleiner Daten-Hook für Online-RPCs: Laden, Fehler, Neu-Laden. Bricht veraltete Antworten ab.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../online/errors';
import { useUiStore } from '../../stores/uiStore';

export interface Remote<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (d: T | null) => void;
}

export function useRemote<T>(fn: () => Promise<T>, deps: unknown[], enabled = true): Remote<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const seq = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const d = await fnRef.current();
      if (my === seq.current) setData(d);
    } catch (e) {
      if (my === seq.current) setError(errorMessage(e));
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, reload, ...deps]);

  return { data, error, loading, reload, setData };
}

/** Führt eine Aktion aus, zeigt Fehler als Toast und meldet Erfolg. */
export async function runAction<T>(fn: () => Promise<T>, success?: string): Promise<T | null> {
  try {
    const r = await fn();
    if (success) useUiStore.getState().toast(success, 'success');
    return r;
  } catch (e) {
    useUiStore.getState().toast(errorMessage(e), 'error');
    return null;
  }
}

/** Wie runAction, meldet aber nur Erfolg/Misserfolg – für RPCs ohne Rückgabewert (void → null). */
export async function runOk(fn: () => Promise<unknown>, success?: string): Promise<boolean> {
  try {
    await fn();
    if (success) useUiStore.getState().toast(success, 'success');
    return true;
  } catch (e) {
    useUiStore.getState().toast(errorMessage(e), 'error');
    return false;
  }
}
