/**
 * Minimap oben rechts: echte Kartendaten (gecacht), Spieler mit Blickrichtung, NPCs, andere Spieler, Freunde,
 * Quests, Events, Türen und Navigationsziel (mit Randpfeil, wenn ausserhalb). Zeichnet ~10× pro Sekunde
 * per requestAnimationFrame ohne React-Renders. Klick öffnet die Weltkarte; einklappbar.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { getIconUrl } from '../../game/art/iconCache';
import { radar } from '../../game/world/radar';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';
import { audio } from '../../services/audioService';
import type { MapId } from '../../types/game';
import { collectMarkers, MARKER_COLOR, MARKER_ICON, mapName } from './markers';
import { iconImage, renderMapCanvas } from './mapRender';
import './map.css';

const PPT = 6;

/** Grösse je nach Bildschirm (klein auf Handys, sehr klein im Querformat). */
const minimapSize = () => (window.innerHeight < 480 ? 84 : Math.min(window.innerWidth, window.innerHeight) < 560 ? 108 : 148);

function useMinimapPlacement(collapsed: boolean, size: number) {
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    const menu = document.querySelector('.hud-menu');
    const screen = document.querySelector<HTMLElement>('.game-screen');
    const measure = () => {
      if (!menu) return setTop(null);
      const r = menu.getBoundingClientRect();
      const host = screen?.getBoundingClientRect();
      setTop(r.bottom - (host?.top ?? 0) + 8);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (menu) ro.observe(menu);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  // Platz für den Jogging-HUD darunter reservieren
  useEffect(() => {
    const screen = document.querySelector<HTMLElement>('.game-screen');
    screen?.style.setProperty('--minimap-space', `${(collapsed ? 48 : size + 34) + 8}px`);
    return () => {
      screen?.style.removeProperty('--minimap-space');
    };
  }, [collapsed, size]);
  return top;
}

export function Minimap() {
  const collapsed = useUiStore((s) => s.minimapCollapsed);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mapId, setMapId] = useState<MapId | null>(radar.player?.mapId ?? null);
  const [size, setSize] = useState(minimapSize);
  const top = useMinimapPlacement(collapsed, size);

  useEffect(() => {
    const onResize = () => setSize(minimapSize());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (collapsed) return;
    let raf = 0;
    let last = 0;
    let lastVersion = -1;
    let lastNav = '';
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 100) return;
      last = now;
      const canvas = canvasRef.current;
      const pl = radar.player;
      if (!canvas || !pl) return;
      const game = useGameStore.getState().game;
      const navKey = `${game?.navTarget?.mapId}:${game?.navTarget?.x}:${game?.navTarget?.y}:${game?.waypoints.length}:${game?.dailyQuests.quests.map((q) => q.status).join()}`;
      if (radar.version === lastVersion && navKey === lastNav) return;
      lastVersion = radar.version;
      lastNav = navKey;
      if (pl.mapId !== mapId) setMapId(pl.mapId);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = size;
      const H = size;
      if (canvas.width !== Math.round(W * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#2b2433';
      ctx.fillRect(0, 0, W, H);
      const img = renderMapCanvas(pl.mapId, PPT);
      const s = PPT / 32;
      // Ausschnitt: Spieler in der Mitte (kleine Karten werden zentriert)
      let ox = pl.x * s - W / 2;
      let oy = pl.y * s - H / 2;
      if (img.width <= W) ox = (img.width - W) / 2;
      else ox = Math.max(0, Math.min(img.width - W, ox));
      if (img.height <= H) oy = (img.height - H) / 2;
      else oy = Math.max(0, Math.min(img.height - H, oy));
      ox = Math.round(ox);
      oy = Math.round(oy);
      ctx.drawImage(img, -ox, -oy);
      const toScreen = (x: number, y: number) => ({ x: x * s - ox, y: y * s - oy });
      const markers = collectMarkers(pl.mapId, game);
      // Marker (Punkte zuerst, Icons danach)
      for (const m of markers) {
        const p = toScreen(m.x, m.y);
        const color = MARKER_COLOR[m.kind];
        if (color && (m.kind === 'npc' || m.kind === 'remote' || m.kind === 'friend' || m.kind === 'animal')) {
          if (p.x < -4 || p.y < -4 || p.x > W + 4 || p.y > H + 4) continue;
          const r = m.kind === 'friend' ? 3.5 : 2.5;
          ctx.fillStyle = '#2b2433';
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 1.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const m of markers) {
        const icon = MARKER_ICON[m.kind];
        if (!icon || m.kind === 'npc' || m.kind === 'remote' || m.kind === 'friend') continue;
        const p = toScreen(m.x, m.y);
        const inside = p.x >= 6 && p.y >= 6 && p.x <= W - 6 && p.y <= H - 6;
        if (!inside) {
          if (m.kind === 'nav') edgeArrow(ctx, W, H, p.x, p.y);
          continue;
        }
        const sz = m.kind === 'door' ? 10 : 12;
        const im = iconImage(getIconUrl(icon));
        if (im.complete) ctx.drawImage(im, Math.round(p.x - sz / 2), Math.round(p.y - sz / 2 - (m.kind === 'door' ? 0 : 3)), sz, sz);
      }
      // Spielerpfeil
      const pp = toScreen(pl.x, pl.y - 6);
      playerArrow(ctx, pp.x, pp.y, pl.facing);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [collapsed, size, mapId]);

  const ui = useUiStore.getState;
  const placeStyle = top !== null ? { top } : undefined;
  if (collapsed)
    return (
      <button
        type="button"
        className="minimap-collapsed"
        style={placeStyle}
        aria-label="Minimap anzeigen"
        title="Minimap anzeigen"
        onClick={() => {
          audio.play('open');
          ui().setMinimapCollapsed(false);
        }}
      >
        <Icon id="map" size={24} />
      </button>
    );
  return (
    <div className="minimap window" style={placeStyle}>
      <div className="minimap-head">
        <span className="minimap-title">{mapId ? mapName(mapId) : 'Karte'}</span>
        <button
          type="button"
          className="minimap-btn"
          aria-label="Minimap einklappen"
          title="Einklappen"
          onClick={() => {
            audio.play('close');
            ui().setMinimapCollapsed(true);
          }}
        >
          –
        </button>
      </div>
      <button
        type="button"
        className="minimap-canvas-btn"
        aria-label="Weltkarte öffnen"
        title="Weltkarte öffnen"
        onClick={() => {
          audio.play('open');
          ui().openPanel({ id: 'worldmap' });
        }}
      >
        <canvas ref={canvasRef} className="minimap-canvas" style={{ width: size, height: size }} />
      </button>
    </div>
  );
}

function playerArrow(ctx: CanvasRenderingContext2D, x: number, y: number, facing: string) {
  const a = facing === 'up' ? -Math.PI / 2 : facing === 'down' ? Math.PI / 2 : facing === 'left' ? Math.PI : 0;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(a);
  ctx.fillStyle = '#2b2433';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5.5);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-5, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fbf7ee';
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3.5, -3.8);
  ctx.lineTo(-1.5, 0);
  ctx.lineTo(-3.5, 3.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Pfeil am Rand, der zu einem Ziel ausserhalb des Ausschnitts zeigt. */
function edgeArrow(ctx: CanvasRenderingContext2D, W: number, H: number, tx: number, ty: number) {
  const cx = W / 2;
  const cy = H / 2;
  const a = Math.atan2(ty - cy, tx - cx);
  const m = 9;
  const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
  const x = cx + Math.cos(a) * k;
  const y = cy + Math.sin(a) * k;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = '#2b2433';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -6);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd36b';
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3.5, -4);
  ctx.lineTo(-3.5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
