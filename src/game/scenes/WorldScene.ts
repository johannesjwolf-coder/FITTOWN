/**
 * Spielwelt-Szene: lädt eine Karte, steuert Spieler, NPCs, Kamera, Interaktionen, Portale, Uhr, Joggen
 * und Tag-Nacht-Zyklus. Kommuniziert mit der App ausschliesslich über Stores, bridge und interactionService.
 */
import Phaser from 'phaser';
import { getMap, spawnPosition, type MapDef } from '../../data/maps';
import { JOG_CONFIG, TIME_CONFIG } from '../../config/balancing';
import { NEEDS_CONFIG } from '../../config/balancing';
import type { Rect } from '../../data/objects';
import type { Facing, MapId } from '../../types/game';
import { useGameStore } from '../../stores/gameStore';
import { isWorldBlocked, useUiStore } from '../../stores/uiStore';
import { handleInteraction } from '../../services/interactionService';
import { audio } from '../../services/audioService';
import { equipmentBonus } from '../../systems/training';
import { bridge } from '../bridge';
import { Player } from '../entities/Player';
import type { Npc } from '../entities/Npc';
import { LivingWorld, type DynamicTarget } from '../world/LivingWorld';
import { NavigationArrow } from '../world/Navigation';
import { radar } from '../world/radar';
import { RemotePlayersLayer } from '../multiplayer/RemotePlayersLayer';
import { placesAt } from '../../data/places';
import { TROPHIES } from '../../data/achievements';
import { renderIconCanvas } from '../art';
import { onlineHooks } from '../../online/hooks';
import { buildMap, DEPTH, INTERACTION_LABELS, type BuiltMap, type Interactable } from '../systems/MapBuilder';
import { pointInRect, rectsOverlap } from '../systems/Collision';
import { DayNight } from '../systems/DayNight';
import { LapTracker } from '../systems/LapTracker';
import { touchInput } from '../systems/inputState';

export interface WorldSceneData {
  mapId: MapId;
  spawn?: string;
  x?: number;
  y?: number;
  facing?: Facing;
}

type Target = { kind: 'object'; it: Interactable } | { kind: 'npc'; npc: Npc } | { kind: 'dynamic'; dt: DynamicTarget };

const store = () => useGameStore.getState();
const ui = () => useUiStore.getState();

export function computeZoom(w: number, h: number): number {
  return Math.max(1, Math.min(6, Math.round(Math.min(w / (18 * 32), h / (10.5 * 32)))));
}

export class WorldScene extends Phaser.Scene {
  private mapDef!: MapDef;
  private built!: BuiltMap;
  private player!: Player;
  private living!: LivingWorld;
  private nav!: NavigationArrow;
  private remote!: RemotePlayersLayer;
  private placeCheckAt = 0;
  private walkAccum = 0;
  private lastWalkX = 0;
  private lastWalkY = 0;
  private dayNight!: DayNight;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd' | 'e' | 'space' | 'enter' | 'shift', Phaser.Input.Keyboard.Key>;
  private indicator!: Phaser.GameObjects.Image;
  private target: Target | null = null;
  private clockAcc = 0;
  private traveling = false;
  private portalArmed = false;
  private unblockedAt = 0;
  private wasBlocked = false;
  private unsubs: (() => void)[] = [];
  private camX = 0;
  private camY = 0;
  // Joggen
  private jogTracker: LapTracker | null = null;
  private jogLaps = 0;
  private lapTime = 0;
  private bestLap = 0;
  private lastLap: number | null = null;
  private insideCheckpoint = -1;
  private jogHudTimer = 0;

  constructor() {
    super('World');
  }

  init(data: WorldSceneData) {
    this.mapDef = getMap(data.mapId);
    this.target = null;
    this.clockAcc = 0;
    this.traveling = false;
    this.portalArmed = false;
    this.unsubs = [];
    this.jogTracker = null;
    void data;
  }

  create(data: WorldSceneData) {
    const game = store().game;
    if (!game) return;
    this.built = buildMap(this, this.mapDef);
    this.cameras.main.setBackgroundColor(this.mapDef.outdoor ? '#557a45' : '#1d1820');

    // Startposition
    let pos: { x: number; y: number; facing: Facing };
    if (data.spawn) pos = spawnPosition(this.mapDef.id, data.spawn);
    else if (data.x !== undefined && data.y !== undefined) pos = { x: data.x, y: data.y, facing: data.facing ?? 'down' };
    else pos = spawnPosition(this.mapDef.id, Object.keys(this.mapDef.spawns)[0]);
    this.player = new Player(this, pos.x, pos.y, game.player.appearance, pos.facing);
    if (this.built.collision.blocked(this.player.box)) {
      const fallback = spawnPosition(this.mapDef.id, Object.keys(this.mapDef.spawns)[0]);
      this.player.setPosition(fallback.x, fallback.y);
    }

    // Lebendige Welt (wichtige NPCs mit Tagesablauf, Passanten, Tiere, Umgebung) und andere Spieler
    this.living = new LivingWorld({ scene: this, map: this.mapDef, built: this.built, player: this.player, getMinutes: () => store().game?.time.minutes ?? 600 });
    this.built.collision.dynamic = () => this.living.blockingBoxes();
    this.nav = new NavigationArrow(this, this.mapDef, this.player);
    this.remote = new RemotePlayersLayer(this, this.mapDef.id);
    this.lastWalkX = this.player.x;
    this.lastWalkY = this.player.y;
    if (this.mapDef.id === 'home') this.decorateHome();

    this.dayNight = new DayNight(this, this.built.widthPx, this.built.heightPx, this.built.lights, this.mapDef.outdoor);

    this.indicator = this.add.image(0, 0, 'arrow').setDepth(DEPTH.indicator).setVisible(false);
    this.tweens.add({ targets: this.indicator, y: '+=3', duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: kb.addKey(K.UP, false),
      down: kb.addKey(K.DOWN, false),
      left: kb.addKey(K.LEFT, false),
      right: kb.addKey(K.RIGHT, false),
      w: kb.addKey(K.W, false),
      a: kb.addKey(K.A, false),
      s: kb.addKey(K.S, false),
      d: kb.addKey(K.D, false),
      e: kb.addKey(K.E, false),
      space: kb.addKey(K.SPACE, false),
      enter: kb.addKey(K.ENTER, false),
      shift: kb.addKey(K.SHIFT, false),
    };

    // Kamera
    this.applyZoom();
    this.scale.on('resize', this.applyZoom, this);
    this.updateCamera(0, true);

    // Bridge & Store-Abos
    bridge.setPositionProvider(() => ({ mapId: this.mapDef.id, x: Math.round(this.player.x), y: Math.round(this.player.y), facing: this.player.facing }));
    store().setWorldPosition({ mapId: this.mapDef.id, x: this.player.x, y: this.player.y, facing: this.player.facing });
    this.unsubs.push(
      useGameStore.subscribe(
        (s) => s.game?.player.appearance,
        (a) => a && this.player.setAppearance(a),
      ),
      useUiStore.subscribe(
        (s) => s.minigame,
        (mg) => this.onMinigameChange(mg !== null),
      ),
      useUiStore.subscribe(
        (s) => s.dialog,
        (d) => {
          if (!d) for (const n of this.npcs) n.setTalking(false);
        },
      ),
      bridge.events.on('travel', ({ mapId, spawn, fade }) => this.travel(mapId, spawn, fade)),
      bridge.events.on('pose', ({ pose }) => this.player.setPose(pose)),
      bridge.events.on('fx', ({ kind }) => this.playFx(kind)),
      bridge.events.on('teleport', ({ x, y }) => {
        const px = (x + 0.5) * 32;
        const py = (y + 0.5) * 32 + 8;
        const box = { x: px - this.player.box.w / 2, y: py - this.player.box.h, w: this.player.box.w, h: this.player.box.h };
        if (!this.built.collision.blocked(box)) {
          this.player.setPosition(px, py);
          this.updateCamera(0, true);
        }
      }),
    );
    // Aufräumen bei Szenenneustart (shutdown) UND beim Zerstören des ganzen Spiels (destroy).
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    audio.setMood(this.currentMood());
    if (ui().minigame) this.onMinigameChange(true);

    this.cameras.main.fadeIn(260, 29, 24, 32);
    this.time.delayedCall(240, () => ui().setFading(false));
  }

  /** Trophäen aus Karriere, Events, Saisons und Achievements stehen im Bücherregal zu Hause. */
  private decorateHome() {
    const g = store().game;
    if (!g) return;
    const trophies = TROPHIES.filter((t) => g.unlocks.includes(`trophy:${t.id}`));
    const shelf = this.mapDef.objects.find((o) => o.type === 'bookshelf');
    if (!shelf || !trophies.length) return;
    const baseX = shelf.x * 32 + (shelf.ox ?? 0) + 10;
    const baseY = shelf.y * 32 + (shelf.oy ?? 0) + 2;
    trophies.slice(0, 4).forEach((t, i) => {
      const key = `icon_${t.icon}`;
      if (!this.textures.exists(key)) this.textures.addCanvas(key, renderIconCanvas(t.icon, 1));
      this.add.image(baseX + i * 15, baseY, key).setOrigin(0.5, 1).setDepth(shelf.y * 32 + 70);
    });
  }

  /** Wichtige NPCs, die gerade auf dieser Karte sind. */
  private get npcs(): Npc[] {
    return this.living ? this.living.importantNpcs : [];
  }

  /** Entdeckte Orte und zurückgelegte Strecke (für Karriere/Achievements), ca. 2× pro Sekunde. */
  private trackExploration(time: number) {
    const dx = this.player.x - this.lastWalkX;
    const dy = this.player.y - this.lastWalkY;
    this.walkAccum += Math.hypot(dx, dy) / 32;
    this.lastWalkX = this.player.x;
    this.lastWalkY = this.player.y;
    if (this.mapDef.id === 'home') this.decorateHome();
    if (time < this.placeCheckAt) return;
    this.placeCheckAt = time + 500;
    if (this.walkAccum >= 5) {
      store().addWalked(Math.floor(this.walkAccum));
      this.walkAccum -= Math.floor(this.walkAccum);
    }
    for (const p of placesAt(this.mapDef.id, Math.floor(this.player.x / 32), Math.floor((this.player.y - 4) / 32))) if (p.discoverable) store().visitPlace(p.id);
  }

  private cleanup() {
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.scale.off('resize', this.applyZoom, this);
    bridge.setPositionProvider(null);
    ui().setPrompt(null);
    this.living?.destroy();
    this.nav?.destroy();
    this.remote?.destroy();
    this.player?.destroy();
  }

  private currentMood() {
    const g = store().game;
    const m = g ? g.time.minutes % 1440 : 600;
    if (this.mapDef.outdoor && (m >= 21 * 60 || m < 5 * 60)) return 'night' as const;
    return this.mapDef.mood;
  }

  private applyZoom() {
    const cam = this.cameras.main;
    cam.setZoom(computeZoom(this.scale.width, this.scale.height));
    this.updateCamera(0, true);
  }

  private updateCamera(delta: number, instant = false) {
    const cam = this.cameras.main;
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    const mw = this.built.widthPx;
    const mh = this.built.heightPx;
    let cx = this.player.x;
    let cy = this.player.y - 16;
    cx = mw <= vw ? mw / 2 : Phaser.Math.Clamp(cx, vw / 2, mw - vw / 2);
    cy = mh <= vh ? mh / 2 : Phaser.Math.Clamp(cy, vh / 2, mh - vh / 2);
    if (instant) {
      this.camX = cx;
      this.camY = cy;
    } else {
      const k = 1 - Math.exp(-delta / 90);
      this.camX += (cx - this.camX) * k;
      this.camY += (cy - this.camY) * k;
    }
    const z = cam.zoom;
    cam.centerOn(Math.round(this.camX * z) / z, Math.round(this.camY * z) / z);
  }

  // ───────────────────────── Update ─────────────────────────

  update(time: number, delta: number) {
    if (!this.player) return;
    const blocked = isWorldBlocked() || this.traveling;
    // Eingaben immer konsumieren, damit kein "gespeicherter" Tastendruck nach dem Schliessen eines Menüs auslöst.
    const interactPressed =
      Phaser.Input.Keyboard.JustDown(this.keys.e) || Phaser.Input.Keyboard.JustDown(this.keys.enter) || touchInput.consumeInteract();
    const spacePressed = Phaser.Input.Keyboard.JustDown(this.keys.space);
    if (blocked) {
      this.wasBlocked = true;
      if (this.player.pose === 'normal') this.player.play('idle');
      ui().setPrompt(null);
      this.indicator.setVisible(false);
    } else {
      if (this.wasBlocked) {
        this.wasBlocked = false;
        this.unblockedAt = time;
      }
      // Bewegung, Uhr und Rundenzeit laufen in Echtzeit (rawDelta), unabhängig von der Bildrate.
      const real = Math.min(this.game.loop.rawDelta, 250);
      const step = Math.min(real, 100);
      this.updateMovement(step);
      this.living.update(time, step);
      this.trackExploration(time);
      this.updateClock(real);
      this.updateJog(real);
      this.checkPortals();
      this.updateTarget();
      if ((interactPressed || spacePressed) && time - this.unblockedAt > 180) this.interact();
    }
    this.updateCamera(delta);
    const g = store().game;
    if (g) this.dayNight.update(g.time.minutes, time);
    this.nav.update(time);
    this.remote.update(time, this.player, this.cameras.main);
    radar.setPlayer(this.mapDef.id, this.player.x, this.player.y, this.player.facing);
  }

  private inputVector(): { x: number; y: number } {
    const k = this.keys;
    let x = 0;
    let y = 0;
    if (k.left.isDown || k.a.isDown) x -= 1;
    if (k.right.isDown || k.d.isDown) x += 1;
    if (k.up.isDown || k.w.isDown) y -= 1;
    if (k.down.isDown || k.s.isDown) y += 1;
    if (x || y) {
      const l = Math.hypot(x, y);
      return { x: x / l, y: y / l };
    }
    return { x: touchInput.x, y: touchInput.y };
  }

  private updateMovement(delta: number) {
    const g = store().game;
    const v = this.inputVector();
    let mult = 1;
    if (g && g.needs.energy < NEEDS_CONFIG.tiredEnergyThreshold) mult *= NEEDS_CONFIG.tiredSpeedMultiplier;
    if (this.player.jogging && g) mult *= JOG_CONFIG.speedMultiplier * (1 + equipmentBonus(g).jogSpeed);
    this.player.update(delta, v.x, v.y, this.built.collision, mult);
  }

  private updateClock(delta: number) {
    const g = store().game;
    if (!g) return;
    const speed = store().settings.timeSpeed;
    this.clockAcc += (delta / 1000) * (60 / TIME_CONFIG.realSecondsPerGameHour) * speed;
    if (this.clockAcc >= 1) {
      const whole = Math.floor(this.clockAcc);
      this.clockAcc -= whole;
      const before = g.time.minutes % 1440;
      store().tick(whole, { inPark: Boolean(this.mapDef.isPark) });
      const after = (store().game?.time.minutes ?? 0) % 1440;
      // Musik bei Einbruch der Nacht / am Morgen wechseln
      if (Math.floor(before / 60) !== Math.floor(after / 60)) audio.setMood(this.currentMood());
    }
  }

  private checkPortals() {
    const feet = { x: this.player.box.x, y: this.player.box.y, w: this.player.box.w, h: this.player.box.h };
    let inside: (typeof this.built.portals)[number] | null = null;
    for (const p of this.built.portals) if (rectsOverlap(feet, p.rect)) inside = p;
    if (!inside) {
      this.portalArmed = true;
      return;
    }
    if (this.portalArmed) this.travel(inside.to, inside.spawn, true);
  }

  // ───────────────────────── Interaktion ─────────────────────────

  private facingVector(): { x: number; y: number } {
    switch (this.player.facing) {
      case 'up':
        return { x: 0, y: -1 };
      case 'down':
        return { x: 0, y: 1 };
      case 'left':
        return { x: -1, y: 0 };
      default:
        return { x: 1, y: 0 };
    }
  }

  private updateTarget() {
    const f = this.facingVector();
    const px = this.player.x + f.x * 16;
    const py = this.player.y - 4 + f.y * 16;
    let best: Target | null = null;
    let bestD = Infinity;
    const consider = (r: Rect, t: Target) => {
      const grow = 6;
      const rr = { x: r.x - grow, y: r.y - grow, w: r.w + grow * 2, h: r.h + grow * 2 };
      if (!pointInRect(px, py, rr) && !pointInRect(this.player.x, this.player.y - 4, rr)) return;
      const d = Math.hypot(r.x + r.w / 2 - px, r.y + r.h / 2 - py);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    };
    for (const it of this.built.interactables) consider(it.rect, { kind: 'object', it });
    for (const npc of this.npcs) consider(npc.talkRect, { kind: 'npc', npc });
    for (const dt of this.living.targets()) consider(dt.rect, { kind: 'dynamic', dt });
    this.target = best;
    const t = this.target as Target | null;
    if (!t) {
      if (this.player.jogging) ui().setPrompt({ label: '', verb: 'Lauf beenden' });
      else ui().setPrompt(null);
      this.indicator.setVisible(false);
      return;
    }
    if (t.kind === 'npc') {
      ui().setPrompt({ label: t.npc.def.name, verb: 'Sprechen mit' });
      this.indicator.setVisible(true).setPosition(Math.round(t.npc.x), Math.round(t.npc.y - 52));
    } else if (t.kind === 'dynamic') {
      ui().setPrompt({ label: t.dt.label, verb: t.dt.verb });
      this.indicator.setVisible(true).setPosition(Math.round(t.dt.anchorX), Math.round(t.dt.anchorY - 10));
    } else {
      let verb = INTERACTION_LABELS[t.it.def.kind] ?? 'Benutzen';
      if (t.it.def.kind === 'jogStart') verb = this.player.jogging ? 'Lauf beenden' : 'Joggen starten';
      ui().setPrompt({ label: t.it.def.kind === 'jogStart' ? '' : t.it.label, verb });
      this.indicator.setVisible(true);
      this.indicator.x = Math.round(t.it.anchorX);
      if (!this.tweens.isTweening(this.indicator)) this.indicator.y = Math.round(t.it.anchorY - 10);
      else if (Math.abs(this.indicator.y - (t.it.anchorY - 10)) > 6) this.indicator.y = Math.round(t.it.anchorY - 10);
    }
  }

  private interact() {
    const t = this.target;
    if (!t) {
      if (this.player.jogging) this.stopJog('Lauf beendet.');
      return;
    }
    const ctx = {
      mapId: this.mapDef.id,
      isPark: Boolean(this.mapDef.isPark),
      toggleJog: () => (this.player.jogging ? this.stopJog('Lauf beendet.') : this.startJog()),
      onTalkEnd: () => undefined,
    };
    if (t.kind === 'dynamic') {
      this.player.faceTowards(t.dt.anchorX, t.dt.anchorY + 10);
      t.dt.onInteract();
      return;
    }
    if (t.kind === 'npc') {
      t.npc.setTalking(true, this.player.x, this.player.y);
      this.player.faceTowards(t.npc.x, t.npc.y);
      this.player.play('idle');
      handleInteraction({ kind: 'npc', npcId: t.npc.def.id }, ctx);
    } else {
      if (this.player.jogging && t.it.def.kind !== 'jogStart') this.stopJog('Lauf beendet.');
      handleInteraction(t.it.def, ctx);
    }
  }

  // ───────────────────────── Joggen ─────────────────────────

  private startJog() {
    if (!this.mapDef.jogCheckpoints || !store().canStartJog()) return;
    this.player.jogging = true;
    this.jogTracker = new LapTracker(this.mapDef.jogCheckpoints.length);
    this.jogLaps = 0;
    this.lapTime = 0;
    this.bestLap = store().game?.stats.jogging.bestLapSeconds ?? 0;
    this.lastLap = null;
    this.insideCheckpoint = -1;
    audio.play('bell');
    ui().toast('Zeitmessung aktiv! Lauf über die Startlinie und dann einmal rund um die Bahn.', 'info', 'shoe');
    this.pushJogHud();
  }

  private stopJog(message?: string) {
    if (!this.player.jogging) return;
    this.player.jogging = false;
    const laps = this.jogLaps;
    this.jogTracker = null;
    ui().setJog(null);
    store().endJog(laps);
    if (message) ui().toast(laps > 0 ? `${message} ${laps} ${laps === 1 ? 'Runde' : 'Runden'} gelaufen.` : message, 'info', 'shoe');
  }

  private pushJogHud() {
    ui().setJog({
      laps: this.jogLaps,
      lapStartedAt: this.jogTracker?.isStarted ? performance.now() - this.lapTime * 1000 : -1,
      lastLap: this.lastLap,
      bestLap: this.bestLap || null,
      nextCheckpoint: this.jogTracker?.expected ?? 0,
    });
  }

  private updateJog(delta: number) {
    if (!this.player.jogging || !this.jogTracker || !this.mapDef.jogCheckpoints) return;
    const g = store().game;
    if (g && g.needs.energy < JOG_CONFIG.minEnergy) {
      this.stopJog('Puste aus! Zeit für eine Pause.');
      return;
    }
    if (this.jogTracker.isStarted) this.lapTime += delta / 1000;
    let inside = -1;
    this.mapDef.jogCheckpoints.forEach((c, i) => {
      if (pointInRect(this.player.x, this.player.y - 4, { x: c.x * 32, y: c.y * 32, w: c.w * 32, h: c.h * 32 })) inside = i;
    });
    if (inside !== -1 && inside !== this.insideCheckpoint) {
      const ev = this.jogTracker.hit(inside);
      if (ev === 'start') {
        this.lapTime = 0;
        audio.play('beat');
        onlineHooks.emit('lapStart', {});
      } else if (ev === 'checkpoint') audio.play('beat');
      else if (ev === 'lap') {
        const secs = this.lapTime;
        this.jogLaps++;
        this.lastLap = secs;
        if (!this.bestLap || secs < this.bestLap) this.bestLap = secs;
        store().jogLap(secs);
        onlineHooks.emit('lapStart', {});
        this.lapTime = 0;
        this.playFx('sparkle');
      }
      this.pushJogHud();
    }
    this.insideCheckpoint = inside;
    this.jogHudTimer += delta;
    if (this.jogHudTimer > 250) {
      this.jogHudTimer = 0;
      const cur = ui().jog;
      // Zeitstempel so setzen, dass die HUD-Uhr die (pausenbereinigte) Rundenzeit anzeigt.
      if (cur) ui().setJog({ ...cur, lapStartedAt: this.jogTracker.isStarted ? performance.now() - this.lapTime * 1000 : -1, nextCheckpoint: this.jogTracker.expected });
    }
  }

  // ───────────────────────── Reisen, Minigames, Effekte ─────────────────────────

  travel(mapId: MapId, spawn: string, fade = true) {
    if (this.traveling) return;
    this.traveling = true;
    if (this.player.jogging) this.stopJog();
    ui().setFading(true);
    ui().setPrompt(null);
    audio.play('door');
    const go = () => {
      const pos = spawnPosition(mapId, spawn);
      store().setWorldPosition({ mapId, x: pos.x, y: pos.y, facing: pos.facing });
      bridge.setPositionProvider(null);
      void store().saveNow();
      this.scene.restart({ mapId, spawn } satisfies WorldSceneData);
    };
    if (fade) {
      this.cameras.main.fadeOut(220, 29, 24, 32);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, go);
    } else go();
  }

  private onMinigameChange(active: boolean) {
    const mg = ui().minigame;
    if (active && mg) {
      if (!this.scene.isActive('Minigame')) this.scene.launch('Minigame', { request: mg.request, id: mg.id });
      this.player.setPose(mg.request.type === 'sorting' ? 'normal' : 'train');
    } else {
      if (this.scene.isActive('Minigame')) this.scene.stop('Minigame');
      this.player.setPose('normal');
    }
  }

  private playFx(kind: 'levelup' | 'coins' | 'sparkle') {
    if (!this.player || !this.textures.exists('spark')) return;
    const count = kind === 'levelup' ? 28 : 12;
    const emitter = this.add.particles(this.player.x, this.player.y - 24, 'spark', {
      lifespan: 900,
      speed: { min: 30, max: kind === 'levelup' ? 110 : 60 },
      scale: { start: 1.2, end: 0 },
      alpha: { start: 1, end: 0 },
      gravityY: 60,
      tint: kind === 'levelup' ? [0xffe58a, 0xffffff, 0x9be6b4] : [0xffffff, 0xffe58a],
      emitting: false,
    });
    emitter.setDepth(DEPTH.indicator);
    emitter.explode(count);
    this.time.delayedCall(1200, () => emitter.destroy());
    if (kind === 'levelup') this.cameras.main.flash(250, 255, 240, 200, false);
  }
}
