/**
 * Interaktive Weltkarte: Zoomen (Mausrad, Pinch, Buttons), Verschieben (Ziehen), Ortsnamen, Legende, Filter,
 * persönliche Wegpunkte (Klick/langes Drücken), Navigation zu Orten und Wegpunkten.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { Tabs } from '../../components/Tabs';
import { MAPS } from '../../data/maps';
import { PLACES, type PlaceDef } from '../../data/places';
import { getIconUrl } from '../../game/art/iconCache';
import { radar } from '../../game/world/radar';
import { useGameValue } from '../../hooks/useGameState';
import { useGameStore } from '../../stores/gameStore';
import type { MapId, Waypoint } from '../../types/game';
import { collectMarkers, MARKER_COLOR, MARKER_ICON, mapName, type MapMarker, type MarkerKind } from './markers';
import { iconImage, placeIcon, renderMapCanvas } from './mapRender';
import './map.css';

const PPT = 8;
const MAP_TABS: { id: MapId; label: string; icon: string }[] = [
  { id: 'town', label: 'Stadt', icon: 'map_house' },
  { id: 'park', label: 'Park', icon: 'map_park' },
  { id: 'home', label: 'Zuhause', icon: 'map_home' },
  { id: 'gym', label: 'Studio', icon: 'map_gym' },
  { id: 'market', label: 'Markt', icon: 'map_market' },
];

type Filter = 'buildings' | 'npcs' | 'friends' | 'players' | 'quests' | 'events' | 'waypoints';
const FILTERS: { id: Filter; label: string; icon: string }[] = [
  { id: 'buildings', label: 'Gebäude', icon: 'map_house' },
  { id: 'npcs', label: 'NPCs', icon: 'map_npc' },
  { id: 'friends', label: 'Freunde', icon: 'map_friend' },
  { id: 'players', label: 'Spieler', icon: 'map_player_other' },
  { id: 'quests', label: 'Quests', icon: 'map_quest' },
  { id: 'events', label: 'Events', icon: 'map_event' },
  { id: 'waypoints', label: 'Wegpunkte', icon: 'map_waypoint' },
];

const KIND_FILTER: Partial<Record<MarkerKind, Filter>> = {
  npc: 'npcs',
  friend: 'friends',
  remote: 'players',
  quest: 'quests',
  event: 'events',
  waypoint: 'waypoints',
};

type Selection = { kind: 'place'; place: PlaceDef } | { kind: 'waypoint'; wp: Waypoint } | { kind: 'new'; x: number; y: number } | null;

interface View {
  zoom: number;
  cx: number;
  cy: number;
}

export function WorldMapPanel() {
  const currentMap = (radar.player?.mapId ?? useGameStore.getState().game?.world.mapId ?? 'town') as MapId;
  const [mapId, setMapId] = useState<MapId>(currentMap);
  const [filters, setFilters] = useState<Set<Filter>>(() => new Set(FILTERS.map((f) => f.id)));
  const [sel, setSel] = useState<Selection>(null);
  const [wpName, setWpName] = useState('');
  const waypoints = useGameValue((g) => g.waypoints, [] as Waypoint[]);
  const navTarget = useGameValue((g) => g.navTarget, null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ zoom: 1, cx: 0, cy: 0 });
  const dirty = useRef(true);
  const selRef = useRef<Selection>(null);
  selRef.current = sel;
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const [dragging, setDragging] = useState(false);

  const map = MAPS[mapId];
  const base = useMemo(() => renderMapCanvas(mapId, PPT), [mapId]);
  const places = useMemo(() => PLACES.filter((p) => p.mapId === mapId && (p.label || p.interior)), [mapId]);

  // Ansicht beim Kartenwechsel einpassen (Spieler zentrieren, wenn auf dieser Karte)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const fit = Math.min(W / base.width, H / base.height);
    const pl = radar.player;
    const onMap = pl && pl.mapId === mapId;
    const zoom = onMap ? Math.max(fit, Math.min(2, fit * 1.8)) : fit;
    view.current = { zoom, cx: onMap ? (pl.x * PPT) / 32 : base.width / 2, cy: onMap ? (pl.y * PPT) / 32 : base.height / 2 };
    clampView(view.current, base, W, H);
    dirty.current = true;
    setSel(null);
  }, [mapId, base]);

  useEffect(() => {
    dirty.current = true;
  }, [filters, sel, waypoints, navTarget]);

  // Zeichenschleife
  useEffect(() => {
    let raf = 0;
    let lastVersion = -1;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 45) return;
      if (!dirty.current && radar.version === lastVersion) return;
      last = now;
      lastVersion = radar.version;
      dirty.current = false;
      const canvas = canvasRef.current;
      const stage = stageRef.current;
      if (!canvas || !stage) return;
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#2b2433';
      ctx.fillRect(0, 0, W, H);
      const v = view.current;
      const ox = W / 2 - v.cx * v.zoom;
      const oy = H / 2 - v.cy * v.zoom;
      ctx.drawImage(base, Math.round(ox), Math.round(oy), Math.round(base.width * v.zoom), Math.round(base.height * v.zoom));
      const s = (PPT / 32) * v.zoom;
      const toScreen = (x: number, y: number) => ({ x: ox + x * s, y: oy + y * s });
      const f = filtersRef.current;
      const selection = selRef.current;
      // Ausgewählter Ort
      if (selection?.kind === 'place') {
        const r = selection.place.rect;
        const a = toScreen(r.x * 32, r.y * 32);
        ctx.strokeStyle = '#ffd36b';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(a.x, a.y, r.w * 32 * s, r.h * 32 * s);
        ctx.setLineDash([]);
      }
      // Orte mit Namen
      if (f.has('buildings')) {
        ctx.font = `800 ${Math.round(Math.max(11, Math.min(15, 11 * v.zoom * 0.9)))}px Nunito, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const p of places) {
          const c = toScreen((p.rect.x + p.rect.w / 2) * 32, (p.rect.y + p.rect.h / 2) * 32);
          const im = iconImage(getIconUrl(placeIcon(p.category)));
          if (im.complete) ctx.drawImage(im, Math.round(c.x - 9), Math.round(c.y - 24), 18, 18);
          if (p.label) {
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(43,36,51,0.9)';
            ctx.strokeText(p.name, c.x, c.y + 4);
            ctx.fillStyle = '#fbf6e9';
            ctx.fillText(p.name, c.x, c.y + 4);
          }
        }
      }
      // Marker
      const game = useGameStore.getState().game;
      const markers = collectMarkers(mapId, game, { includeQuests: f.has('quests') });
      for (const m of markers) {
        const filt = KIND_FILTER[m.kind];
        if (filt && !f.has(filt)) continue;
        drawMarker(ctx, m, toScreen(m.x, m.y));
      }
      // neuer Wegpunkt (Vorschau)
      if (selection?.kind === 'new') {
        const p = toScreen((selection.x + 0.5) * 32, (selection.y + 0.5) * 32);
        ctx.strokeStyle = '#ffd36b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Spieler
      const pl = radar.player;
      if (pl && pl.mapId === mapId) {
        const p = toScreen(pl.x, pl.y - 6);
        ctx.fillStyle = 'rgba(255,211,107,0.35)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
        ctx.fill();
        arrow(ctx, p.x, p.y, pl.facing);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mapId, base, places]);

  // Zeiger-Interaktionen
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
    let pinch: { d: number; zoom: number } | null = null;
    let longTimer = 0;
    let longFired = false;
    const W = () => stage.clientWidth;
    const H = () => stage.clientHeight;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const zoomAt = (factor: number, sx: number, sy: number) => {
      const v = view.current;
      const bx = v.cx + (sx - W() / 2) / v.zoom;
      const by = v.cy + (sy - H() / 2) / v.zoom;
      v.zoom = Math.max(0.35, Math.min(5, v.zoom * factor));
      v.cx = bx - (sx - W() / 2) / v.zoom;
      v.cy = by - (sy - H() / 2) / v.zoom;
      clampView(v, base, W(), H());
      dirty.current = true;
    };
    const tileAt = (sx: number, sy: number) => {
      const v = view.current;
      const bx = v.cx + (sx - W() / 2) / v.zoom;
      const by = v.cy + (sy - H() / 2) / v.zoom;
      return { tx: Math.floor(bx / PPT), ty: Math.floor(by / PPT), bx, by };
    };
    const click = (sx: number, sy: number, long: boolean) => {
      const { tx, ty, bx, by } = tileAt(sx, sy);
      if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return;
      if (!long) {
        const z = view.current.zoom;
        const wp = useGameStore
          .getState()
          .game?.waypoints.find((w) => w.mapId === mapId && Math.hypot(((w.x + 0.5) * PPT - bx) * z, ((w.y + 0.5) * PPT - by) * z) < 16);
        if (wp) return setSel({ kind: 'waypoint', wp });
        const hit = places
          .filter((p) => tx >= p.rect.x && tx < p.rect.x + p.rect.w && ty >= p.rect.y && ty < p.rect.y + p.rect.h)
          .sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h)[0];
        if (hit) return setSel({ kind: 'place', place: hit });
      }
      setWpName('');
      setSel({ kind: 'new', x: tx, y: ty });
    };
    const down = (e: PointerEvent) => {
      stage.setPointerCapture(e.pointerId);
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.current.zoom };
        drag = null;
        window.clearTimeout(longTimer);
        return;
      }
      drag = { x: p.x, y: p.y, cx: view.current.cx, cy: view.current.cy, moved: false };
      longFired = false;
      window.clearTimeout(longTimer);
      longTimer = window.setTimeout(() => {
        if (drag && !drag.moved) {
          longFired = true;
          click(p.x, p.y, true);
        }
      }, 550);
    };
    const move = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const target = (pinch.zoom * d) / Math.max(1, pinch.d);
        zoomAt(target / view.current.zoom, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      if (!drag) return;
      const dx = p.x - drag.x;
      const dy = p.y - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 6) {
        drag.moved = true;
        setDragging(true);
      }
      if (drag.moved) {
        view.current.cx = drag.cx - dx / view.current.zoom;
        view.current.cy = drag.cy - dy / view.current.zoom;
        clampView(view.current, base, W(), H());
        dirty.current = true;
      }
    };
    const up = (e: PointerEvent) => {
      const p = local(e);
      pointers.delete(e.pointerId);
      window.clearTimeout(longTimer);
      if (pointers.size < 2) pinch = null;
      if (drag && !drag.moved && !longFired) click(p.x, p.y, false);
      drag = null;
      setDragging(false);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
    };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.clearTimeout(longTimer);
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', up);
      stage.removeEventListener('pointercancel', up);
      stage.removeEventListener('wheel', wheel);
    };
  }, [mapId, base, map, places]);

  const zoomBtn = (factor: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const v = view.current;
    v.zoom = Math.max(0.35, Math.min(5, v.zoom * factor));
    clampView(v, base, stage.clientWidth, stage.clientHeight);
    dirty.current = true;
  };
  const center = () => {
    const pl = radar.player;
    const stage = stageRef.current;
    if (!stage) return;
    if (pl && pl.mapId !== mapId) {
      setMapId(pl.mapId);
      return;
    }
    if (pl) {
      view.current.cx = (pl.x * PPT) / 32;
      view.current.cy = (pl.y * PPT) / 32;
      clampView(view.current, base, stage.clientWidth, stage.clientHeight);
      dirty.current = true;
    }
  };

  const store = useGameStore.getState;
  const navigatePlace = (p: PlaceDef) => {
    const target = p.interior && p.entrance && p.mapId !== p.interior ? p.entrance : { x: p.rect.x + p.rect.w / 2 - 0.5, y: p.rect.y + p.rect.h / 2 - 0.5 };
    store().setNavTarget({ mapId: p.mapId, x: target.x, y: target.y, label: p.name, kind: 'place' });
  };
  const toggleFilter = (f: Filter) =>
    setFilters((cur) => {
      const n = new Set(cur);
      if (n.has(f)) n.delete(f);
      else n.add(f);
      return n;
    });

  return (
    <Panel title="Weltkarte" icon="map" wide className="worldmap-panel" subtitle={`Ziehen zum Verschieben · Mausrad/Pinch zum Zoomen · Antippen für Wegpunkt`}>
      <Tabs tabs={MAP_TABS} value={mapId} onChange={setMapId} className="tabs-scroll" />
      <div className="worldmap-layout">
        <div ref={stageRef} className={`worldmap-stage ${dragging ? 'dragging' : ''}`} aria-label={`Karte: ${mapName(mapId)}`}>
          <canvas ref={canvasRef} />
          <div className="worldmap-zoom">
            <button type="button" aria-label="Hineinzoomen" onClick={() => zoomBtn(1.3)}>
              +
            </button>
            <button type="button" aria-label="Herauszoomen" onClick={() => zoomBtn(1 / 1.3)}>
              −
            </button>
            <button type="button" aria-label="Auf mich zentrieren" title="Auf mich zentrieren" onClick={center}>
              ◎
            </button>
          </div>
          <div className="worldmap-hint">{mapName(mapId)}</div>
        </div>
        <aside className="worldmap-side">
          {navTarget && (
            <div className="worldmap-card">
              <h3>
                <Icon id="flag" size={18} /> Navigation aktiv
              </h3>
              <div className="small">
                Ziel: <strong>{navTarget.label}</strong> ({mapName(navTarget.mapId)})
              </div>
              <Button size="sm" variant="ghost" onClick={() => store().setNavTarget(null)}>
                Navigation beenden
              </Button>
            </div>
          )}
          {sel?.kind === 'place' && (
            <div className="worldmap-card">
              <h3>
                <Icon id={placeIcon(sel.place.category)} size={18} /> {sel.place.name}
              </h3>
              <div className="small muted">{mapName(sel.place.mapId)}</div>
              <Button size="sm" variant="primary" icon="flag" onClick={() => navigatePlace(sel.place)}>
                Navigation starten
              </Button>
            </div>
          )}
          {sel?.kind === 'waypoint' && (
            <div className="worldmap-card">
              <h3>
                <Icon id="map_waypoint" size={18} /> {sel.wp.label}
              </h3>
              <div className="worldmap-wp-form">
                <Button size="sm" variant="primary" onClick={() => store().setNavTarget({ mapId: sel.wp.mapId, x: sel.wp.x, y: sel.wp.y, label: sel.wp.label, kind: 'waypoint' })}>
                  Navigieren
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    store().removeWaypoint(sel.wp.id);
                    setSel(null);
                  }}
                >
                  Löschen
                </Button>
              </div>
            </div>
          )}
          {sel?.kind === 'new' && (
            <div className="worldmap-card">
              <h3>
                <Icon id="map_waypoint" size={18} /> Neuer Wegpunkt
              </h3>
              <form
                className="worldmap-wp-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const label = wpName.trim().slice(0, 24) || `Wegpunkt ${waypoints.length + 1}`;
                  store().addWaypoint({ mapId, x: sel.x, y: sel.y, label });
                  setSel(null);
                }}
              >
                <input value={wpName} maxLength={24} placeholder={`Wegpunkt ${waypoints.length + 1}`} onChange={(e) => setWpName(e.target.value)} aria-label="Name des Wegpunkts" />
                <Button size="sm" variant="primary" type="submit">
                  Setzen
                </Button>
              </form>
              <Button size="sm" variant="ghost" onClick={() => store().setNavTarget({ mapId, x: sel.x, y: sel.y, label: 'Markierter Punkt', kind: 'waypoint' })}>
                Direkt hierhin navigieren
              </Button>
            </div>
          )}
          <div className="worldmap-card">
            <h3>Filter</h3>
            <div className="worldmap-filters">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" className={`chip ${filters.has(f.id) ? 'chip-active' : ''}`} aria-pressed={filters.has(f.id)} onClick={() => toggleFilter(f.id)}>
                  <Icon id={f.icon} size={14} /> {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="worldmap-card">
            <h3>Legende</h3>
            <div className="worldmap-legend">
              <span>
                <span className="legend-dot" style={{ background: '#fbf7ee' }} /> Du
              </span>
              <span>
                <span className="legend-dot" style={{ background: MARKER_COLOR.npc }} /> NPC
              </span>
              <span>
                <span className="legend-dot" style={{ background: MARKER_COLOR.friend }} /> Freund
              </span>
              <span>
                <span className="legend-dot" style={{ background: MARKER_COLOR.remote }} /> Spieler
              </span>
              <span>
                <Icon id="map_quest" size={14} /> Quest
              </span>
              <span>
                <Icon id="map_event" size={14} /> Event
              </span>
              <span>
                <Icon id="map_door" size={14} /> Eingang
              </span>
              <span>
                <Icon id="map_waypoint" size={14} /> Wegpunkt
              </span>
            </div>
          </div>
          <div className="worldmap-card">
            <h3>Wegpunkte</h3>
            {waypoints.length === 0 ? (
              <div className="small muted">Tippe auf die Karte (oder halte gedrückt), um einen Wegpunkt zu setzen.</div>
            ) : (
              <ul className="worldmap-wplist">
                {waypoints.map((w) => (
                  <li key={w.id}>
                    <Icon id="map_waypoint" size={14} />
                    <span title={`${w.label} (${mapName(w.mapId)})`}>
                      {w.label} <span className="muted">· {mapName(w.mapId)}</span>
                    </span>
                    <button type="button" className="mini-btn" onClick={() => store().setNavTarget({ mapId: w.mapId, x: w.x, y: w.y, label: w.label, kind: 'waypoint' })}>
                      Los
                    </button>
                    <button type="button" className="mini-btn mini-btn-danger" aria-label={`${w.label} löschen`} onClick={() => store().removeWaypoint(w.id)}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </Panel>
  );
}

function clampView(v: View, base: HTMLCanvasElement, W: number, H: number) {
  const halfW = W / 2 / v.zoom;
  const halfH = H / 2 / v.zoom;
  v.cx = base.width <= halfW * 2 ? base.width / 2 : Math.max(halfW, Math.min(base.width - halfW, v.cx));
  v.cy = base.height <= halfH * 2 ? base.height / 2 : Math.max(halfH, Math.min(base.height - halfH, v.cy));
}

function drawMarker(ctx: CanvasRenderingContext2D, m: MapMarker, p: { x: number; y: number }) {
  const color = MARKER_COLOR[m.kind];
  if (color && (m.kind === 'npc' || m.kind === 'remote' || m.kind === 'friend' || m.kind === 'animal')) {
    ctx.fillStyle = '#2b2433';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (m.label && m.kind !== 'npc') {
      ctx.font = '800 11px Nunito, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(43,36,51,0.9)';
      ctx.strokeText(m.label, p.x, p.y - 12);
      ctx.fillStyle = '#fbf6e9';
      ctx.fillText(m.label, p.x, p.y - 12);
    }
    return;
  }
  const icon = MARKER_ICON[m.kind];
  if (!icon) return;
  const im = iconImage(getIconUrl(icon));
  const sz = m.kind === 'door' ? 16 : 20;
  if (im.complete) ctx.drawImage(im, Math.round(p.x - sz / 2), Math.round(p.y - sz + 4), sz, sz);
}

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, facing: string) {
  const a = facing === 'up' ? -Math.PI / 2 : facing === 'down' ? Math.PI / 2 : facing === 'left' ? Math.PI : 0;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(a);
  ctx.fillStyle = '#2b2433';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fbf7ee';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5.5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
