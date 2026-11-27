/**
 * Erzeugt und cached Icon-Bilder (Data-URLs) für React-Komponenten.
 */
import { renderIconCanvas } from './index';

const cache = new Map<string, string>();

export function getIconUrl(iconId: string, scale = 1): string {
  const key = `${iconId}@${scale}`;
  let url = cache.get(key);
  if (!url) {
    url = renderIconCanvas(iconId, scale).toDataURL('image/png');
    cache.set(key, url);
  }
  return url;
}
