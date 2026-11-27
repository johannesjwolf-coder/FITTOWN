/** Kleiner UI-Zustand für Social-Dialoge (Melden, Challenge), unabhängig vom aktiven Panel. */
import { create } from 'zustand';

export interface DialogTarget {
  id: string;
  name: string;
}

interface SocialDialogState {
  report: DialogTarget | null;
  challenge: DialogTarget | null;
  set: (patch: Partial<Omit<SocialDialogState, 'set'>>) => void;
}

export const useSocialDialogs = create<SocialDialogState>()((set) => ({
  report: null,
  challenge: null,
  set: (patch) => set(patch),
}));
