/**
 * Entwickler-Harness: startet die Phaser-Welt ohne React-UI (nur Dev-Server: /world.html?map=town&x=10&y=10&t=600).
 */
import Phaser from 'phaser';
import { createGameConfig } from '../game/config';
import { useGameStore } from '../stores/gameStore';
import { useUiStore } from '../stores/uiStore';
import { createNewGame } from '../systems/newGame';
import { DEFAULT_APPEARANCE } from '../data/appearance';
import { spawnPosition } from '../data/maps';
import type { MapId } from '../types/game';
import { bridge } from '../game/bridge';

const q = new URLSearchParams(location.search);
const state = createNewGame('Dev', DEFAULT_APPEARANCE);
const mapId = (q.get('map') ?? 'town') as MapId;
const spawn = spawnPosition(mapId, q.get('spawn') ?? Object.keys({ door: 1 })[0]);
const x = q.has('x') ? (Number(q.get('x')) + 0.5) * 32 : spawn.x;
const y = q.has('y') ? (Number(q.get('y')) + 0.5) * 32 + 8 : spawn.y;
state.world = { mapId, x, y, facing: 'down' };
if (q.has('t')) state.time.minutes = Number(q.get('t'));
useGameStore.setState({ game: state });
useUiStore.setState({ screen: 'game' });
const game = new Phaser.Game(createGameConfig(document.getElementById('game')!));
Object.assign(window, { __phaser: game, __game: useGameStore, __ui: useUiStore, __bridge: bridge });
