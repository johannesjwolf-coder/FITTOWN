import { useGameStore } from '../stores/gameStore';

export const useReducedMotion = () => useGameStore((s) => s.settings.reduceMotion);
