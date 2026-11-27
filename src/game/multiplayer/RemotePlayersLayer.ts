/**
 * Darstellung anderer echter Spieler in der Welt: interpolierte Bewegung, Animation, Namensschild mit Titel,
 * Rangabzeichen und Club-Kürzel, Emote-Blasen, Kontextmenü beim Antippen. Andere Spieler blockieren NIE die
 * eigene Bewegung. Sendet zudem die eigene Position (gedrosselt) über den RoomClient.
 */
import Phaser from 'phaser';
import { appearanceKey } from '../../data/appearance';
import { CAREER_TIER_MAP, type CareerTierId } from '../../data/career';
import { EMOTE_MAP, QUICK_MESSAGES, TITLE_MAP } from '../../data/achievements';
import { MP_CONFIG } from '../../online/config';
import { interpolate, remoteRegistry, type RemoteEntry } from '../../online/multiplayer/remoteRegistry';
import { roomClient } from '../../online/multiplayer/roomClient';
import { isFriend } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import type { Facing, MapId } from '../../types/game';
import { renderIconCanvas } from '../art';
import { bridge } from '../bridge';
import { Character } from '../entities/Character';
import type { Player } from '../entities/Player';
import { radar } from '../world/radar';
import { creatureTextureKey } from '../textures';
import type { CharAnim } from '../art/characterSpec';

const FACING: Facing[] = ['down', 'left', 'right', 'up'];
const ANIM: Record<string, CharAnim> = { i: 'idle', w: 'walk', r: 'run', t: 'train', s: 'sleep' };
const FONT = '"FT Pixel", "Nunito", monospace';

interface RemoteView {
  uid: string;
  char: Character;
  appearanceKey: string;
  plate: Phaser.GameObjects.Container;
  name: Phaser.GameObjects.Text;
  title: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Image;
  presenceKey: string;
  emoteUntil: number;
  emoteAnim: CharAnim | null;
}

function iconTexture(scene: Phaser.Scene, iconId: string): string {
  const key = `icon_${iconId}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, renderIconCanvas(iconId, 1));
  return key;
}

export class RemotePlayersLayer {
  private scene: Phaser.Scene;
  private mapId: MapId;
  private views = new Map<string, RemoteView>();
  private lastEmoteCheck = performance.now();
  private radarAt = 0;
  private unsub: () => void;
  private localPlayer: Player | null = null;
  private res: number;

  constructor(scene: Phaser.Scene, mapId: MapId) {
    this.scene = scene;
    this.mapId = mapId;
    this.res = Math.min(4, (window.devicePixelRatio || 1) * Math.max(1, scene.cameras.main.zoom));
    void roomClient.setMap(mapId);
    this.unsub = bridge.events.on('emote', ({ emoteId }) => {
      if (this.localPlayer) this.showBubble(() => ({ x: this.localPlayer!.x, y: this.localPlayer!.y }), emoteId);
    });
  }

  update(time: number, player: Player, camera: Phaser.Cameras.Scene2D.Camera) {
    this.localPlayer = player;
    // Eigene Position melden (gedrosselt im RoomClient)
    const anim: 'i' | 'w' | 'r' | 't' = player.pose === 'train' ? 't' : player.moving ? (player.jogging ? 'r' : 'w') : 'i';
    roomClient.reportLocal({ mapId: this.mapId, x: player.x, y: player.y, facing: player.facing, anim });
    roomClient.setActivity(player.pose === 'train' ? 'train' : player.jogging ? 'jog' : null);

    const now = performance.now();
    const renderT = now - MP_CONFIG.interpolationDelayMs;
    const view = camera.worldView;
    const seen = new Set<string>();
    for (const e of remoteRegistry.players.values()) {
      if (e.map !== this.mapId || e.presence.status === 'invisible') continue;
      if (now - e.lastSeen > MP_CONFIG.staleSec * 1000 && e.snapshots.length) continue;
      const pos = interpolate(e.snapshots, renderT);
      if (!pos) continue;
      seen.add(e.uid);
      const v = this.ensureView(e);
      v.char.facing = FACING[pos.f] ?? 'down';
      v.char.setPosition(pos.x, pos.y);
      const emoteActive = v.emoteUntil > time && v.emoteAnim;
      const a = emoteActive ? v.emoteAnim! : ANIM[pos.a] ?? 'idle';
      v.char.play(a, a !== 'train' && a !== 'sleep');
      const visible = pos.x > view.x - 48 && pos.x < view.right + 48 && pos.y > view.y - 64 && pos.y < view.bottom + 64;
      v.char.sprite.setVisible(visible);
      v.char.shadow.setVisible(visible);
      v.plate.setVisible(visible);
      v.plate.setPosition(Math.round(pos.x), Math.round(pos.y - 50)).setDepth(pos.y + 10000);
    }
    for (const [uid, v] of this.views)
      if (!seen.has(uid)) {
        this.destroyView(v);
        this.views.delete(uid);
      }
    // Emotes
    for (const ev of remoteRegistry.emotesSince(this.lastEmoteCheck)) {
      const v = this.views.get(ev.uid);
      if (!v) continue;
      const def = EMOTE_MAP[ev.emote];
      v.emoteUntil = time + 1400;
      v.emoteAnim = def?.anim ?? null;
      this.showBubble(() => ({ x: v.char.x, y: v.char.y }), ev.emote, ev.quick);
    }
    this.lastEmoteCheck = now;
    // Minimap-Marker (5 Hz)
    if (time > this.radarAt) {
      this.radarAt = time + 200;
      radar.clearKind('remote');
      radar.clearKind('friend');
      for (const e of remoteRegistry.players.values()) {
        const last = e.snapshots[e.snapshots.length - 1];
        if (!last || e.presence.status === 'invisible') continue;
        radar.set({ id: `p_${e.uid}`, kind: isFriend(e.uid) ? 'friend' : 'remote', mapId: e.map, x: last.x, y: last.y, label: e.presence.name });
      }
    }
  }

  private ensureView(e: RemoteEntry): RemoteView {
    const p = e.presence;
    const key = appearanceKey(p.appearance);
    let v = this.views.get(e.uid);
    if (!v) {
      const char = new Character(this.scene, 0, 0, p.appearance, 'down');
      char.sprite.setInteractive({ useHandCursor: true });
      char.sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        const rect = this.scene.game.canvas.getBoundingClientRect();
        useUiStore.getState().setPlayerMenu({ userId: e.uid, x: rect.left + pointer.x, y: rect.top + pointer.y });
      });
      const title = this.scene.add.text(0, -9, '', { fontFamily: FONT, fontSize: '7px', color: '#f7d774' }).setOrigin(0.5, 1).setResolution(this.res);
      title.setStroke('#2b2433', 2);
      const name = this.scene.add.text(6, 0, '', { fontFamily: FONT, fontSize: '8px', color: '#fbf7ee' }).setOrigin(0.5, 1).setResolution(this.res);
      name.setStroke('#2b2433', 3);
      const badge = this.scene.add.image(0, -4, iconTexture(this.scene, 'badge_rookie')).setScale(0.6).setOrigin(1, 0.5);
      const plate = this.scene.add.container(0, 0, [title, name, badge]);
      v = { uid: e.uid, char, appearanceKey: key, plate, name, title, badge, presenceKey: '', emoteUntil: 0, emoteAnim: null };
      this.views.set(e.uid, v);
    }
    if (v.appearanceKey !== key) {
      v.char.setAppearance(p.appearance);
      v.appearanceKey = key;
    }
    const pk = `${p.name}|${p.title}|${p.tier}|${p.club_tag}|${p.level}|${isFriend(e.uid)}`;
    if (v.presenceKey !== pk) {
      v.presenceKey = pk;
      const friend = isFriend(e.uid);
      v.name.setText(`${p.club_tag ? `[${p.club_tag}] ` : ''}${p.name}`).setColor(friend ? '#9be6b4' : '#fbf7ee');
      const t = p.title ? TITLE_MAP[p.title] : null;
      v.title.setText(t ? t.name : `Lv. ${p.level}`).setColor(t ? t.color : '#cfd6de');
      const tier = CAREER_TIER_MAP[p.tier as CareerTierId] ?? CAREER_TIER_MAP.rookie;
      v.badge.setTexture(iconTexture(this.scene, tier.badgeIcon));
      v.badge.setX(v.name.x - v.name.width / 2 - 1);
    }
    return v;
  }

  private showBubble(target: () => { x: number; y: number }, emoteId: string, quick?: number) {
    const scene = this.scene;
    const items: Phaser.GameObjects.GameObject[] = [];
    if (quick !== undefined && QUICK_MESSAGES[quick]) {
      const text = scene.add.text(0, 0, QUICK_MESSAGES[quick], { fontFamily: FONT, fontSize: '8px', color: '#2b2433' }).setOrigin(0.5).setResolution(this.res);
      const g = scene.add.graphics();
      const w = text.width + 10;
      g.fillStyle(0x2b2433, 1).fillRoundedRect(-w / 2 - 1, -9, w + 2, 18, 5);
      g.fillStyle(0xfbf7ee, 1).fillRoundedRect(-w / 2, -8, w, 16, 4);
      items.push(g, text);
    } else {
      const def = EMOTE_MAP[emoteId];
      const bubbleKey = creatureTextureKey('emote_bubble');
      if (scene.textures.exists(bubbleKey)) items.push(scene.add.image(0, 0, bubbleKey, 0));
      items.push(scene.add.image(0, -2, iconTexture(scene, def?.icon ?? 'emote')));
    }
    const c = scene.add.container(0, 0, items).setDepth(95000);
    const follow = () => {
      const p = target();
      c.setPosition(Math.round(p.x), Math.round(p.y - 66));
    };
    follow();
    c.setScale(0.4);
    scene.tweens.add({ targets: c, scale: 1, duration: 160, ease: 'Back.easeOut' });
    const ev = scene.time.addEvent({ delay: 16, loop: true, callback: follow });
    scene.time.delayedCall(2600, () => {
      scene.tweens.add({ targets: c, alpha: 0, y: c.y - 8, duration: 250, onComplete: () => c.destroy() });
      ev.remove();
    });
  }

  private destroyView(v: RemoteView) {
    v.char.destroy();
    v.plate.destroy(true);
  }

  destroy() {
    for (const v of this.views.values()) this.destroyView(v);
    this.views.clear();
    this.unsub();
    radar.clearKind('remote');
    radar.clearKind('friend');
  }
}
