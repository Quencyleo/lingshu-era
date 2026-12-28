// LingShu Era — Route-A Protocol v3.5 Multiplayer Authority & Security Verification Suite
// Zero-dependency Node v26 ESM integration & security test harness covering all 8 verification groups:
//   1. Solo Zero-Overhead Parity & Legacy `host_only` Preservation (+ Tier-0 Leaf DAG)
//   2. Cloudflare Durable Object `CoopRoom` v3.5 Unit & Anti-Spoof Audit
//   3. Live `server.py` RFC 6455 HTTP & Multi-Client Handshake, Appearance `ap` & `facingDir`
//   4. Live WebSocket Guest RPC Round-Trips & Split-Wallet Conservation
//   5. Live WebSocket >300-Tile `host_snapshot` (320 Modified Tiles) & `LateJoiner` Convergence
//   6. Live WebSocket Host Disconnect & Automatic Host Migration (`_coopSaveIsolated` vs `isHost`)
//   7. Live WebSocket 5Hz `enemy_sync` & 60FPS Guest Interpolation + Atomic `coop_drop_claim`
//   8. Live WebSocket Co-op 6-Floor Secret Realm & Co-op 360-Deg Space Battle Dual-Role Settlement

import { PYTHON_BIN } from './python_bin.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createEventBus } from '../js/eventBus.js';
import * as CoreRegistry from '../js/coreRegistry.js';
import * as Config from '../js/config.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import * as Farming from '../js/farming.js';
import * as Ranching from '../js/ranching.js';
import * as Artisan from '../js/artisanMachines.js';
import * as FarmEconomy from '../js/farmEconomy.js';
import * as SandboxFusion from '../js/sandboxFusion.js';
import * as NetAuthority from '../js/netAuthority.js';
import * as RealmMod from '../js/realm.js';
import '../js/worldDepthAndAi.js';
import * as Research from '../js/researchSystem.js';
import { startGateStory, lodging, HIRE_COST } from '../js/gateStory.js';
import * as Starport from '../js/starportIndustry.js';
import { OPENING_SCENARIOS } from '../js/intro.js';
import * as Saves from '../js/saveMigrator.js';
import * as SpaceBattleMod from '../js/spacebattle.js';
import { CoopRoom } from '../coop_worker/src/index.js';

function spellFrame(x,y,scrollFire,extra={}) {
  return {type:'action',kind:'enemy_hit',payload:{
    enemyId:'target11',typeId:'zombie',dmg:31,x,y,layer:'surface',scrollFire,...extra,
  }};
}
const extraSpellCases=[[1,{},1],[true,{},undefined],['2',{},undefined],[3,{},undefined],
  [1,{layer:'cavern'},undefined],[2,{killed:true},undefined],[1,{x:40000},undefined]];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');


let passedGroups = 0;
async function runGroup(title, fn) {
  await fn();
  passedGroups += 1;
  console.log(`[PASS] ${passedGroups}. ${title}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

function makeMockElement(tag = 'div') {
  const classes = new Set();
  const children = [];
  const style = {};
  const dataset = {};
  const el = {
    tagName: String(tag).toUpperCase(),
    id: '',
    textContent: '',
    innerHTML: '',
    value: '',
    title: '',
    disabled: false,
    style,
    dataset,
    children,
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        if (force === true) { classes.add(c); return true; }
        if (force === false) { classes.delete(c); return false; }
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c);
        return true;
      },
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    remove() {},
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    getAttribute() { return null; },
    toDataURL() { return ''; },
    querySelector() { return makeMockElement('span'); },
    querySelectorAll() { return []; },
    getContext() {
      const base = {
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        imageSmoothingEnabled: false,
        font: '12px sans-serif',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        shadowBlur: 0,
        shadowColor: 'transparent',
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
        getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
        measureText: (s) => ({ width: String(s || '').length * 8 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        createPattern: () => ({}),
      };
      return new Proxy(base, {
        get(target, prop) {
          if (prop in target) return target[prop];
          return () => {};
        },
      });
    },
  };
  return el;
}

function installHeadlessDomShim() {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const byId = new Map();
  const head = makeMockElement('head');
  const body = makeMockElement('body');
  const origAppendHead = head.appendChild.bind(head);
  head.appendChild = (node) => {
    if (node?.id) byId.set(node.id, node);
    return origAppendHead(node);
  };
  const origAppendBody = body.appendChild.bind(body);
  body.appendChild = (node) => {
    if (node?.id) byId.set(node.id, node);
    return origAppendBody(node);
  };
  const mockDoc = {
    head,
    body,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => {
      const el = makeMockElement(tag);
      const origRemove = el.remove.bind(el);
      el.remove = () => {
        if (el.id && byId.get(el.id) === el) byId.delete(el.id);
        origRemove();
      };
      return el;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  const mockWin = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.document = mockDoc;
  globalThis.window = mockWin;
  return () => {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  };
}

function makeTestGame({ seed = 4040, sectName = 'LingShu Test Sect', playerName = 'Master' } = {}) {
  const surface = World.createSurfaceWorld(seed);
  const cavern = World.createCavernWorld(seed);
  const events = createEventBus({ name: `TestBus_${seed}`, silentErrors: true });
  const player = {
    name: playerName,
    x: surface.spawnX * Config.TILE_SIZE + 16,
    y: surface.spawnY * Config.TILE_SIZE + 16,
    hp: 160,
    maxHp: 160,
    qi: 100,
    maxQi: 100,
    cult: 0,
    realm: 2,
    weapon: 'wood_sword',
    armor: 'cloth_robe',
    relic: null,
    facing: 0,
    hunger: 100,
    maxHunger: 100,
    sanity: 100,
    maxSanity: 100,
    activeBuffs: [],
    pastoralBuffs: [],
    daoSkills: [],
  };
  const game = {
    events,
    ITEMS: Config.ITEMS,
    RECIPES: Config.RECIPES,
    sectName,
    year: 1,
    day: 3,
    seasonIdx: 0,
    timeOfDay: 10,
    era: 2,
    activeLayer: 'surface',
    running: true,
    paused: false,
    speed: 1,
    isHost: true,
    _coopSaveIsolated: false,
    _isCoopIsolatedWorld: false,
    _inCoopIsolatedWorld: false,
    weather: { ...Config.WEATHERS[0] },
    worlds: { surface, cavern },
    world: surface,
    player,
    disciples: [],
    beasts: [],
    enemies: { surface: [], cavern: [], siege: [] },
    projectiles: [],
    effects: [],
    particles: [],
    floats: [],
    lootDrops: [],
    inv: {
      credits: 1000,
      science: 200,
      spirit_stone: 50,
      iron: 30,
      wood: 30,
      stone: 30,
    },
    ownedEquip: ['wood_sword', 'cloth_robe'],
    unlockedTechs: ['metallurgy', 'steam_runes'],
    stats: { kills: 0, achievements: {} },
    cosmos: { pendingRelicChoices: null, relics: [], nodes: [] },
    getCurrentWorld() {
      return this.worlds[this.activeLayer] || this.worlds.surface;
    },
    addItem(itemId, qty = 1) {
      const n = Math.floor(Number(qty) || 0);
      if (!itemId || n <= 0) return false;
      this.inv[itemId] = (this.inv[itemId] || 0) + n;
      return true;
    },
    syncBackpack() {},
    toast() {},
    addLog() {},
    clearBuildSelection() {},
    notifyTileMutation() {},
    spawnFloat() {},
    spawnParticles() {},
    unlockAchievement(id) {
      this.stats.achievements[id] = true;
    },
    ui: {
      updateHud() {},
      closeModal() {},
    },
    audio: {
      play() {},
      setMood() {},
      setBossPhase() {},
    },
  };
  FarmEconomy.ensureEconomyState(game);
  Farming.ensureFarmState(game);
  Ranching.ensureRanchState(game);
  SandboxFusion.ensureSandboxFusionState(game);
  NetAuthority.initNetAuthority(game);
  return game;
}

function grantLedgerItem(game, itemId, qty, { source = 'farm', quality = 'normal' } = {}) {
  const res = FarmEconomy.recordProduction(game, { itemId, quantity: qty, source, quality });
  if (!res.ok) {
    game.inv[itemId] = (game.inv[itemId] || 0) + qty;
  }
}

function placeBuildingOnSurface(game, tx, ty, buildingId) {
  const world = game.worlds.surface;
  const tile = World.getTile(world, tx, ty, true);
  World.clearMountainRock(tile);
  tile.ground = 'grass';
  tile.resource = null;
  tile.crop = null;
  tile.tilled = false;
  tile.building = {
    id: buildingId,
    hp: 100,
    maxHp: 100,
    dir: 0,
    blueprint: false,
    completed: true,
    hostile: false,
  };
  World.markTileDirty(world, tile);
  World.rebuildBuildingIndex(world);
  return tile;
}

// =========================================================================
// Mock WebSocketPair & Durable Object ctx for Group 2
// =========================================================================
function createDoMockHarness() {
  const sockets = [];
  const storageMap = new Map();
  let alarmAt = null;

  class MockSocket {
    constructor(peerRef) {
      this._peer = peerRef;
      this._attachment = null;
      this.sent = [];
      this.closed = false;
      this.closeCode = null;
      this.closeReason = null;
    }
    send(raw) {
      if (this.closed) throw new Error('socket closed');
      let parsed = raw;
      if (typeof raw === 'string' && (raw.startsWith('{') || raw.startsWith('['))) {
        try { parsed = JSON.parse(raw); } catch (_) {}
      }
      this._peer.inbox.push(parsed);
      this.sent.push(parsed);
    }
    close(code = 1000, reason = '') {
      this.closed = true;
      this.closeCode = code;
      this.closeReason = reason;
      const idx = sockets.indexOf(this);
      if (idx >= 0) sockets.splice(idx, 1);
    }
    serializeAttachment(att) {
      this._attachment = JSON.parse(JSON.stringify(att));
    }
    deserializeAttachment() {
      return this._attachment ? JSON.parse(JSON.stringify(this._attachment)) : null;
    }
  }

  class MockClientEndpoint {
    constructor() {
      this.inbox = [];
      this.server = null;
    }
  }

  class MockWebSocketPair {
    constructor() {
      const client = new MockClientEndpoint();
      const server = new MockSocket(client);
      client.server = server;
      this[0] = client;
      this[1] = server;
    }
  }

  const ctx = {
    storage: {
      async get(key) {
        await Promise.resolve();
        const val = storageMap.get(key);
        return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
      },
      async put(key, val) {
        await Promise.resolve();
        storageMap.set(key, JSON.parse(JSON.stringify(val)));
      },
      async delete(key) {
        await Promise.resolve();
        storageMap.delete(key);
      },
      async deleteAll() {
        await Promise.resolve();
        storageMap.clear();
      },
      async setAlarm(ts) {
        alarmAt = ts;
      },
      async deleteAlarm() {
        alarmAt = null;
      },
    },
    acceptWebSocket(ws, tags = []) {
      ws._tags = tags;
      if (!sockets.includes(ws)) sockets.push(ws);
    },
    getWebSockets(tag) {
      if (tag) return sockets.filter((s) => Array.isArray(s._tags) && s._tags.includes(tag));
      return sockets.slice();
    },
    setWebSocketAutoResponse() {},
  };

  return { ctx, MockWebSocketPair, storageMap, getAlarm: () => alarmAt };
}

// =========================================================================
// Live RFC 6455 WebSocket Client Helper (Node v26 globalThis.WebSocket)
// =========================================================================
function connectLiveWs(url, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const inbox = [];
    const listeners = [];
    const handlers = [];
    let opened = false;

    const timer = setTimeout(() => {
      if (!opened) {
        try { ws.close(); } catch (_) {}
        reject(new Error(`WebSocket connect timeout: ${url}`));
      }
    }, timeoutMs);

    const client = {
      ws,
      inbox,
      onMessage(fn) {
        handlers.push(fn);
      },
      sendJson(obj) {
        ws.send(JSON.stringify(obj));
      },
      waitFor(predicate, waitMs = 5000, consume = true) {
        for (let i = 0; i < inbox.length; i++) {
          if (predicate(inbox[i])) {
            const found = inbox[i];
            if (consume) inbox.splice(i, 1);
            return Promise.resolve(found);
          }
        }
        return new Promise((res, rej) => {
          const entry = {
            predicate,
            consume,
            resolve: (msg) => { clearTimeout(t); res(msg); },
          };
          const t = setTimeout(() => {
            const idx = listeners.indexOf(entry);
            if (idx >= 0) listeners.splice(idx, 1);
            rej(new Error('Timed out waiting for matching WebSocket message'));
          }, waitMs);
          listeners.push(entry);
        });
      },
      close() {
        return new Promise((res) => {
          if (ws.readyState === WebSocket.CLOSED) return res();
          const done = () => res();
          ws.addEventListener('close', done, { once: true });
          try { ws.close(1000, 'test_done'); } catch (_) { res(); }
          setTimeout(res, 600);
        });
      },
    };

    ws.addEventListener('open', () => {
      opened = true;
      clearTimeout(timer);
      resolve(client);
    });
    ws.addEventListener('error', (err) => {
      if (!opened) {
        clearTimeout(timer);
        reject(err?.error || new Error(`WebSocket error: ${url}`));
      }
    });
    ws.addEventListener('message', (ev) => {
      const raw = typeof ev.data === 'string' ? ev.data : '';
      let parsed = raw;
      if (raw.startsWith('{') || raw.startsWith('[')) {
        try { parsed = JSON.parse(raw); } catch (_) {}
      }
      for (const h of handlers) {
        try { h(parsed); } catch (_) {}
      }
      for (let i = 0; i < listeners.length; i++) {
        const entry = listeners[i];
        if (entry.predicate(parsed)) {
          listeners.splice(i, 1);
          if (!entry.consume) inbox.push(parsed);
          entry.resolve(parsed);
          return;
        }
      }
      inbox.push(parsed);
    });
  });
}

function wireLiveGame(game, client, welcome, { roomCode = 'TEST88' } = {}) {
  const mp = {
    connected: true,
    roomCode,
    playerId: welcome.playerId,
    nickname: welcome.nickname,
    color: welcome.color,
    isHost: welcome.isHost === true,
    hostId: welcome.hostId,
    worldSeed: welcome.worldMeta?.worldSeed ?? 2026,
    worldId: welcome.worldMeta?.worldId || `${roomCode}:2026`,
    worldMeta: welcome.worldMeta || {},
    remotePlayers: [],
    remotePlayersById: {},
    pendingRealmInvite: null,
    pendingSpaceInvite: null,
    _ws: client.ws,
    sendAuthorityAction(kind, payload = {}, opts = {}) {
      if (client.ws.readyState !== WebSocket.OPEN) return false;
      const out = { ...payload };
      if (mp.worldId && out.worldId === undefined) out.worldId = mp.worldId;
      if (Number.isFinite(Number(mp.worldSeed)) && out.worldSeed === undefined) out.worldSeed = Number(mp.worldSeed);
      client.sendJson({
        type: 'action',
        kind,
        payload: out,
        layer: opts?.layer || out.layer || game.activeLayer || 'surface',
      });
      return true;
    },
    broadcastAction(_g, kind, payload = {}) {
      return mp.sendAuthorityAction(kind, payload);
    },
  };
  game.multiplayer = mp;
  if (!welcome.isHost) {
    game._coopSaveIsolated = true;
    game._isCoopIsolatedWorld = true;
    game._inCoopIsolatedWorld = true;
  }
  NetAuthority.ensureNetAuthorityState(game);

  const actionEvents = [];
  client.onMessage((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'player_joined' && msg.player?.playerId) {
      mp.remotePlayersById[msg.player.playerId] = msg.player;
      mp.remotePlayers = Object.values(mp.remotePlayersById);
      return;
    }
    if (msg.type === 'player_left' && msg.playerId) {
      delete mp.remotePlayersById[msg.playerId];
      mp.remotePlayers = Object.values(mp.remotePlayersById);
      if (msg.hostId) mp.hostId = msg.hostId;
      return;
    }
    if (msg.type === 'action') {
      actionEvents.push(msg);
      const kind = msg.kind;
      if (kind === 'coop_rpc_req') {
        NetAuthority.handleIncomingRpcReq(game, msg);
      } else if (kind === 'coop_rpc_ack') {
        NetAuthority.handleIncomingRpcAck(game, msg);
      } else if (kind === 'coop_state_sync') {
        NetAuthority.handleIncomingStateSync(game, msg);
      } else if (kind === 'enemy_sync') {
        NetAuthority.handleIncomingEnemySync(game, msg);
      } else if (kind === 'host_snapshot') {
        NetAuthority.handleIncomingHostSnapshot(game, msg);
      } else if (kind === 'coop_drop_spawn') {
        NetAuthority.handleCoopDropSpawn(game, msg);
      } else if (kind === 'coop_drop_claim_ack') {
        NetAuthority.handleCoopDropClaimAck(game, msg);
      } else if (kind && kind.startsWith('realm_')) {
        RealmMod.handleCoopRealmMessage(game, kind, msg);
      } else if (kind && kind.startsWith('space_')) {
        SpaceBattleMod.handleCoopSpaceMessage(game, kind, msg);
      }
    }
  });

  return { mp, actionEvents };
}

function dispatchRpcAsync(game, cmdId, payload) {
  return new Promise((resolve) => {
    const immediate = CoreRegistry.dispatchNetCommand(game, cmdId, payload, {
      onAck: (res) => resolve(res),
    });
    if (!immediate?.pending) {
      resolve(immediate);
    }
  });
}

async function waitForServerHealth(baseUrl, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/coop/health`);
      if (res.ok) return await res.json();
    } catch (err) {
      lastErr = err;
    }
    await sleep(120);
  }
  throw new Error(`server.py health check timed out: ${lastErr?.message || 'no response'}`);
}

async function main() {
  await runGroup('Shipyard opportunity cost, launch capacity, visible quotes and dock payment', () => {
    const restore = installHeadlessDomShim();
    try {
      // Make selectors within this dock stable so the test clicks the actual wired buttons.
      const make = document.createElement;
      document.createElement = tag => {
        const el = make(tag);
        if (tag === 'div') {
          const selectors = new Map();
          el.querySelector = key => {
            if (!selectors.has(key)) selectors.set(key, make('span'));
            return selectors.get(key);
          };
        }
        return el;
      };
      const g = makeTestGame();
      g.player.realm = 0;
      const ships = Object.values(Starport.STARSHIP_BLUEPRINTS);
      const first = Starport.STARSHIP_BLUEPRINTS.swift_corvette;
      const firstPrice = first.buyCredits;
      const estimate = cost => Object.entries(cost).reduce((sum, [id, n]) => sum + Config.ITEMS[id].price * n, 0);
      for (const scenario of Object.values(OPENING_SCENARIOS)) {
        const start = { inv: scenario.inv };
        const ore = Starport.getStarportOreQuote(start, 24);
        assert.ok(scenario.inv.credits + ore.earned < firstPrice, scenario.id + ' must earn the first ship');
      }
      const portWorld = g.worlds.surface;
      placeBuildingOnSurface(g, portWorld.spawnX + 5, portWorld.spawnY + 6, 'surface_shipyard');
      placeBuildingOnSurface(g, portWorld.spawnX - 5, portWorld.spawnY + 6, 'orbital_elevator_base');
      const fac = Starport.scanSurfaceAerospaceFacilities(g);
      assert.equal(fac.shipyards, 1);
      assert.equal(fac.elevators, 1);
      const upgrade = Starport.getOrbitalStarportUpgradeCost(0, fac);
      assert.equal(upgrade.credits, Math.round(Starport.getOrbitalStarportUpgradeCost(0).credits * 0.75));
      g.inv = { ...upgrade };
      assert.equal(Starport.orderStarship(g, 'upgrade').level, 1);
      assert.ok(Object.values(g.inv).every(v => v === 0), 'Actual cost must match the discounted quote');
      const carrier = Starport.STARSHIP_BLUEPRINTS.aegis_carrier;
      g.inv = { ...carrier.orbitalCost };
      assert.match(Starport.getShipQuote(g, carrier.id, fac).orbitalHint, /Lv\.2/);
      assert.equal(Starport.orderStarship(g, 'orbital', carrier.id).reason, 'starport_level_low');
      assert.deepEqual(g.inv, carrier.orbitalCost);
      g.inv = { ...Starport.getOrbitalStarportUpgradeCost(1, fac) };
      assert.equal(Starport.orderStarship(g, 'upgrade').level, 2);
      let previousPrice = 0;
      for (const bp of ships) {
        const q = Starport.getShipQuote(g, bp.id, fac);
        assert.ok(q.price > previousPrice);
        previousPrice = q.price;
        assert.equal(q.surfaceValue, estimate(bp.surfaceCost));
        assert.equal(q.orbitalValue, estimate(bp.orbitalCost));
        assert.ok(q.orbitalValue < q.surfaceValue && q.surfaceValue < q.price);
        assert.ok(q.surfaceHint.includes(String(q.price - q.surfaceValue)));
        assert.ok(q.orbitalHint.includes(String(q.price - q.orbitalValue)));
        for (const [action, cost] of [['surface', bp.surfaceCost], ['orbital', bp.orbitalCost]]) {
          g.inv = { ...cost, credits: 1 };
          g.inv.iron--;
          const before = { ...g.inv };
          const failed = Starport.orderStarship(g, action, bp.id);
          assert.equal(failed.reason, 'insufficient_materials');
          assert.deepEqual(g.inv, before);
          assert.match(Starport.getShipQuote(g, bp.id, fac)[action + 'Hint'], /还缺 精铁锭×1/);
          g.inv.iron++;
          const prior = Starport.getFleetSummary(g);
          const res = Starport.orderStarship(g, action, bp.id);
          assert.equal(res.ship.origin, action);
          assert.equal(g.inv.credits, 1);
          for (const k of Object.keys(cost)) assert.equal(g.inv[k], 0);
          const now = Starport.getFleetSummary(g);
          assert.equal(now.totalHullBonus - prior.totalHullBonus, Math.round(bp.hull * 0.25));
          assert.equal(now.totalShieldBonus - prior.totalShieldBonus, Math.round(bp.shield * 0.3));
          assert.equal(now.cargoCapacity - prior.cargoCapacity, bp.cargoBonus);
          assert.equal(now.totalDps - prior.totalDps, bp.dps);
          assert.equal(now.miningMult, Math.max(prior.miningMult, bp.miningMult));
        }
      }
      assert.equal(g.starportIndustry.totalManufactured, ships.length * 2);

      const trader = makeTestGame();
      trader.inv = { credits: OPENING_SCENARIOS.rich_explorer.inv.credits, iron_ore: 72 };
      trader.player.realm = 0;
      assert.equal(Starport.hasSpaceTransport(trader, 'asteroid_belt'), false);
      assert.equal(Starport.hasSpaceTransport(trader, 'trade_starport'), true);
      const opening = trader.inv.credits;
      const refused = Starport.orderStarship(trader, 'buy', first.id);
      assert.equal(refused.reason, 'insufficient_credits');
      assert.equal(refused.shortfall, firstPrice - opening);
      assert.equal(trader.inv.credits, opening);
      const root = make('div');
      Starport.renderGroundedAerospaceHubPanel({ game: trader, _esc: s => s }, root, () => {});
      const grid = root.children[0].querySelector('#v6ShipyardBlueprintsGrid');
      const firstCard = grid.children[0].innerHTML;
      assert.ok(firstCard.includes('商港买 ' + firstPrice + '币'));
      assert.ok(firstCard.includes('还差 ' + refused.shortfall + ' 币'));
      assert.ok(firstCard.includes('需建造地表干船坞'));

      for (let trip = 1; trip <= 3; trip++) {
        const offer = Starport.getStarportOreQuote(trader);
        const departure = trader.inv.credits;
        const sb = Starport.launchSpaceZone(trader, 'trade_starport', SpaceBattleMod.startSpaceBattle);
        assert.equal(trader.inv.credits, departure, 'No passenger ticket charge');
        assert.equal(offer.units, 24);
        assert.equal(offer.earned, Math.round(24 * 12 * 1.45));
        sb.flagship.x = sb.tradeStation.x;
        Starport.updateSpaceZoneObjects(trader, sb, 0.1);
        const dock = document.getElementById('v6InSpaceStarportDock');
        assert.ok(dock.innerHTML.includes('+' + offer.earned + ' 币'));
        const cards = dock.querySelector('#v6StarportShipCards');
        const initial = cards.children[0];
        assert.equal(initial.querySelector('button').disabled, true);
        assert.ok(initial.title.includes('直购 ' + firstPrice + ' 币'));
        if (trip === 3) assert.ok(initial.innerHTML.includes('卖矿后可购'));
        dock.querySelector('#v6StarportSellOreBtn').onclick();
        assert.equal(trader.inv.credits, departure + offer.earned);
        assert.equal(trader.inv.iron_ore, 72 - 24 * trip);
        assert.equal(dock.querySelector('#v6StarportSellOreBtn').disabled, true);
        const buy = cards.children.at(-ships.length).querySelector('button');
        assert.equal(buy.disabled, trip < 3);
        if (trip === 3) {
          buy.onclick();
          assert.equal(trader.inv.credits, departure + offer.earned - firstPrice);
          assert.equal(trader.starportIndustry.totalPurchased, 1);
          assert.equal(sb.allies.filter(a => a.blueprintId === first.id).length, 1);
        }
        SpaceBattleMod.endSpaceBattle(trader);
      }
      assert.equal(Starport.hasSpaceTransport(trader, 'asteroid_belt'), true);
    } finally {
      restore();
    }
  });

  await runGroup('Flight deck, personal fleet, cargo and single-owner salvage', () => {
    const restore = installHeadlessDomShim();
    const g = makeTestGame();
    const embark = (zone, mode) => Starport.launchSpaceZone(g, zone, SpaceBattleMod.startSpaceBattle, mode);
    try {
      g.player.realm = 0;
      const list = Object.values(Starport.STARSHIP_BLUEPRINTS);
      g.inv.credits = list.reduce((sum, bp) => sum + bp.buyCredits, 0);
      g.inv.iron_ore = 72;
      assert.equal(embark('asteroid_belt'), null);
      assert.equal(embark('derelict_graveyard', 'body_transcend'), null);
      const port = embark('trade_starport');
      assert.equal(port.allies.length, 0);
      assert.equal(Starport.orderStarship(g, 'buy', 'swift_corvette').reason, 'not_docked');
      assert.equal(Starport.orderStarship(g, 'sell').reason, 'not_docked');
      port.flagship.x = port.tradeStation.x;
      Starport.updateSpaceZoneObjects(g, port, 0.1);
      const sale = Starport.orderStarship(g, 'sell');
      assert.equal(sale.earned, Math.round(24 * 12 * 1.45));
      assert.equal(g.inv.iron_ore, 48);
      assert.equal(Starport.orderStarship(g, 'sell').earned, 0);
      assert.equal(SpaceBattleMod.handleSpaceBattleKeyDown(g, 'KeyH'), true);
      assert.equal(g.spaceBattle, null);
      g.player.realm = 6;
      const body = embark('asteroid_belt', 'body_transcend');
      assert.equal(body.bodyFlight, true);
      assert.equal(body.flagship.radius, 12);
      body.reinforceCd = 0;
      SpaceBattleMod.updateSpaceBattle(g, 0.02);
      assert.equal(body.allies.length, 0);
      SpaceBattleMod.endSpaceBattle(g);
      g.player.realm = 0;
      for (const bp of list) {
        const before = g.inv.credits;
        const purchase = Starport.orderStarship(g, 'buy', bp.id);
        assert.equal(purchase.ok, true);
        assert.equal(purchase.spent, bp.buyCredits);
        assert.equal(g.inv.credits, before - bp.buyCredits);
      }
      const battle = embark('derelict_graveyard');
      const escorts = battle.allies.filter(a => a.isPlayerBuiltShip);
      assert.equal(escorts.length, 6);
      assert.equal(new Set(escorts.map(a => a.payload)).size, 6);
      battle.pirateWaveCd = 0.01;
      SpaceBattleMod.updateSpaceBattle(g, 0.04);
      assert.equal(battle.enemies.length, 3);
      const fired = new Set();
      for (const raider of battle.enemies) {
        raider.x = battle.flagship.x + 125;
        raider.y = battle.flagship.y + 85;
        raider.hp = raider.maxHp = 100000;
      }
      for (let i = 0; i < 140; i++) {
        SpaceBattleMod.updateSpaceBattle(g, 0.018);
        for (const p of battle.projectiles) if (p.sourceShip) fired.add(p.sourceShip);
        for (const ship of [...battle.allies, ...battle.enemies]) {
          for (const field of ['x', 'y', 'angle', 'fireCd', 'baseFireCd', 'range', 'turn', 'orbitDir']) {
            assert.ok(Number.isFinite(ship[field]), ship.kind + ' invalid ' + field);
          }
        }
      }
      assert.equal(fired.size, 6);
      const wreck = battle.derelicts.find(w => w.grantsShip);
      battle.flagship.x = wreck.x;
      battle.flagship.y = wreck.y;
      Starport.updateSpaceZoneObjects(g, battle, 2);
      SpaceBattleMod.endSpaceBattle(g);
      const ext = Saves.serializeExtensions(g);
      const other = makeTestGame();
      Saves.hydrateExtensions(other, ext);
      assert.equal(other.starportIndustry.fleet.length, 7);
      assert.equal(other.starportIndustry.totalPurchased, 6);
      assert.equal(other.starportIndustry.recoveredCorvette, true);
      other.inv.credits = Starport.STARSHIP_BLUEPRINTS.swift_corvette.buyCredits;
      assert.equal(Starport.orderStarship(other, 'buy', 'swift_corvette').ship.uid, 'ship_8');
      assert.equal(other.inv.credits, 0);
      Saves.hydrateExtensions(other, null);
      assert.equal(other.starportIndustry.fleet.length, 0, 'Previous slots must not leak into new games');
      const again = embark('derelict_graveyard');
      assert.equal(again.derelicts.some(w => w.grantsShip), false);
      SpaceBattleMod.endSpaceBattle(g);
    } finally {
      restore();
    }
  });

  // =========================================================================
  // Group 1: Solo Zero-Overhead Parity & Legacy `host_only` Preservation
  // =========================================================================
  await runGroup('Solo Zero-Overhead Parity & Legacy host_only Preservation', async () => {
    // Tier-0 acyclic leaf DAG verification
    const coreSrc = fs.readFileSync(path.join(ROOT, 'js', 'coreRegistry.js'), 'utf8');
    const netAuthSrc = fs.readFileSync(path.join(ROOT, 'js', 'netAuthority.js'), 'utf8');
    assert.equal(/multiplayer\.js|netAuthority\.js/.test(coreSrc.split('\n').filter((l) => l.trim().startsWith('import ')).join('\n')), false, 'coreRegistry.js must stay a pure Tier-0 leaf');
    assert.equal(/multiplayer\.js/.test(netAuthSrc.split('\n').filter((l) => l.trim().startsWith('import ')).join('\n')), false, 'netAuthority.js must never statically import multiplayer.js');

    const soloGame = makeTestGame({ seed: 1001, sectName: 'Solo Parity Sect' });
    const tx = soloGame.worlds.surface.spawnX + 2;
    const ty = soloGame.worlds.surface.spawnY;
    const kegTile = placeBuildingOnSurface(soloGame, tx, ty, 'artisan_keg');
    grantLedgerItem(soloGame, 'spring_berry', 2, { source: 'farm', quality: 'silver' });

    const loadRes = CoreRegistry.dispatchNetCommand(soloGame, 'artisan:load', {
      tx,
      ty,
      inputItemId: 'spring_berry',
    });
    assert.equal(loadRes.ok, true, 'Solo artisan:load must succeed synchronously');
    assert.equal(loadRes._mode, 'solo');
    assert.equal(kegTile.building.artisan?.inputId, 'spring_berry');
    assert.equal(soloGame.inv.spring_berry, 1);

    const depRes = CoreRegistry.dispatchNetCommand(soloGame, 'treasury:deposit', {
      itemId: 'spirit_stone',
      qty: 12,
    });
    assert.equal(depRes.ok, true, 'Solo treasury:deposit must succeed synchronously');
    assert.equal(depRes._mode, 'solo');
    assert.equal(soloGame.coopTreasury.items.spirit_stone, 12);
    assert.equal(soloGame.inv.spirit_stone, 38);

    const firstRecipeId = Config.RECIPES[0].id;
    const billRes = CoreRegistry.dispatchNetCommand(soloGame, 'fusion:add_bill', {
      recipeId: firstRecipeId,
      mode: 'until',
      target: 6,
    });
    assert.equal(billRes.ok, true, 'Solo fusion:add_bill must succeed synchronously');
    assert.equal(billRes._mode, 'solo');
    assert.equal(soloGame.sandboxFusion.bills.length, 1);

    // Direct raw calls with { isHost: false } MUST preserve legacy `host_only`
    const rawArtisan = Artisan.loadArtisanMachine({ isHost: false }, tx, ty, 'spring_berry');
    assert.equal(rawArtisan.ok, false);
    assert.equal(rawArtisan.reason, 'host_only');

    const rawRanch = Ranching.damageWildBeast({ isHost: false }, { id: 'wild_1', hp: 50, maxHp: 50, tamed: false }, 12);
    assert.equal(rawRanch.ok, false);
    assert.equal(rawRanch.reason, 'host_only');
  });

  // =========================================================================
  // Group 2: Cloudflare Durable Object `CoopRoom` v3.5 Unit & Anti-Spoof Audit
  // =========================================================================
  await runGroup('Cloudflare Durable Object CoopRoom v3.5 Unit & Anti-Spoof Audit', async () => {
    const OrigResponse = globalThis.Response;
    const OrigWsPair = globalThis.WebSocketPair;
    const { ctx, MockWebSocketPair } = createDoMockHarness();

    globalThis.WebSocketPair = MockWebSocketPair;
    globalThis.Response = class MockWorkerResponse extends OrigResponse {
      constructor(body, init = {}) {
        if (init && init.status === 101) {
          super(null, { status: 200 });
          this._status101 = true;
          this.webSocket = init.webSocket;
          return;
        }
        super(body, init);
      }
      get status() {
        return this._status101 ? 101 : super.status;
      }
    };

    try {
      const room = new CoopRoom(ctx, {});
      const apA = { s: 9912, g: 'F', l: 2, b: 3, f: 1, sk: 2, h: 4, hc: 5, br: 1, e: 2, ec: 3, ft: 1, o: 6 };
      const apB = { s: 4410, g: 'M', l: 1, b: 2, f: 2, sk: 1, h: 3, hc: 2, br: 0, e: 1, ec: 2, ft: 0, o: 3 };

      const reqA = new Request(
        `https://coop.test/connect?room=DO88&nick=HostAlpha&seed=777&ap=${encodeURIComponent(JSON.stringify(apA))}`,
        { headers: { Upgrade: 'websocket' } }
      );
      const reqB = new Request(
        `https://coop.test/connect?room=DO88&nick=GuestBeta&seed=777&ap=${encodeURIComponent(JSON.stringify(apB))}`,
        { headers: { Upgrade: 'websocket' } }
      );

      // Concurrent dual-join: strictly ONE isHost: true (zero split-brain)
      const [resA, resB] = await Promise.all([room.fetch(reqA), room.fetch(reqB)]);
      assert.equal(resA.status, 101);
      assert.equal(resB.status, 101);

      const clientA = resA.webSocket;
      const clientB = resB.webSocket;
      const welcomeA = clientA.inbox.find((m) => m.type === 'welcome');
      const welcomeB = clientB.inbox.find((m) => m.type === 'welcome');
      assert.ok(welcomeA && welcomeB, 'Both concurrent joiners must receive welcome');
      assert.equal(Number(welcomeA.isHost) + Number(welcomeB.isHost), 1, 'Strictly one host allowed on concurrent join');
      assert.equal(welcomeA.hostId, welcomeB.hostId, 'Both peers must agree on the same hostId');

      const hostClient = welcomeA.isHost ? clientA : clientB;
      const guestClient = welcomeA.isHost ? clientB : clientA;
      const hostWelcome = welcomeA.isHost ? welcomeA : welcomeB;
      const guestWelcome = welcomeA.isHost ? welcomeB : welcomeA;
      const hostAp = welcomeA.isHost ? apA : apB;
      const guestAp = welcomeA.isHost ? apB : apA;

      // Compact 12-field `ap` persistence across welcome.players & player_joined
      const hostInGuestWelcome = guestWelcome.players.find((p) => p.playerId === hostWelcome.playerId);
      assert.deepEqual(hostInGuestWelcome?.ap, hostAp, 'Host compact ap must persist in guest welcome.players');
      const joinedOnHost = hostClient.inbox.find((m) => m.type === 'player_joined' && m.player?.playerId === guestWelcome.playerId);
      assert.deepEqual(joinedOnHost?.player?.ap, guestAp, 'Guest compact ap must persist in player_joined');

      // Anti-spoof: Guest-sent host-only messages MUST be dropped
      hostClient.inbox.length = 0;
      guestClient.inbox.length = 0;
      for (const [realm, swordFlight, downed, expected] of [
        [4,true,false,true], [3,true,false,false], [6,1,false,false], [6,true,true,false], [6,false,false,false],
      ]) {
        room._lastStateAt.delete(guestWelcome.playerId);
        await room.webSocketMessage(guestClient.server, JSON.stringify({
          type: 'state', x: 127, y: 128, realm, swordFlight, downed,
        }));
        const state = hostClient.inbox.pop();
        assert.equal(state?.type, 'state');
        assert.equal(state.swordFlight, expected);
        const peer = guestClient.server.deserializeAttachment();
        assert.equal(room._publicPlayer(peer).swordFlight, expected);
        await room.webSocketMessage(guestClient.server,JSON.stringify(spellFrame(146,128,2)));
        const fire=hostClient.inbox.pop();
        assert.equal(fire.kind,'enemy_hit');
        assert.equal(fire.payload.scrollFire,realm>=4 && !downed?2:undefined);
      }
      for (const [kind,extra,want] of extraSpellCases) {
        await room.webSocketMessage(guestClient.server,JSON.stringify(spellFrame(146,128,kind,extra)));
        const hit=hostClient.inbox.pop();
        assert.equal(hit.payload.dmg,31);
        assert.equal(hit.payload.scrollFire,want);
      }
      const spoofFrames = [
        { type: 'action', kind: 'host_snapshot', payload: { rev: 99, tilesSurface: [] } },
        { type: 'action', kind: 'coop_drop_spawn', payload: { itemId: 'wood', qty: 1, x: 96, y: 96, layer:'surface' } },
        { type: 'action', kind: 'coop_rpc_ack', payload: { reqId: 'fake_1', toPlayerId: hostWelcome.playerId, ok: true } },
        { type: 'action', kind: 'enemy_sync', payload: { rev: 1, layers: { surface: [] } } },
        { type: 'action', kind: 'coop_state_sync', payload: { rev: 1, coopTreasury: { items: { spirit_stone: 9999 }, logs: [], rev: 9 } } },
      ];
      for (const frame of spoofFrames) {
        await room.webSocketMessage(guestClient.server, JSON.stringify(frame));
      }
      assert.equal(hostClient.inbox.length, 0, 'Guest-sent host-only frames must be dropped by server');
      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action', kind: 'enemy_sync', payload: { rev: 2, layers: {
          surface: [['mark1','zombie',140,160,0,0,25,65,1,0,'',[0,1,140,160,37,0,0,960,39,44,0],6],['release',[5]]],
          cavern_z2: [['fungus1', 'cavern_spider', 140, 160, 0, 0, 25, 100, 1, 0, '']],
          cavern_z3: [['magma1', 'magma_crab', 140, 160, 0, 0, 25, 100, 1, 0, '']],
        } },
      }));
      const deep = guestClient.inbox.find(m => m.kind === 'enemy_sync')?.payload?.layers;
      assert.equal(deep?.cavern_z2?.[0]?.[0], 'fungus1');
      assert.equal(deep?.cavern_z3?.[0]?.[0], 'magma1');
      assert.equal(deep.surface[0][12],6);
      assert.deepEqual(deep.surface[1],['release',[5]]);

      // Anti-spoof: coop_rpc_req always overwrites spoofed fromPlayerId & strips isHost/authoritative
      await room.webSocketMessage(guestClient.server, JSON.stringify({
        type: 'action',
        kind: 'coop_rpc_req',
        payload: {
          reqId: 'spoof_rpc_1',
          cmdId: 'treasury:withdraw',
          fromPlayerId: hostWelcome.playerId,
          fromNickname: 'FAKE_HOST',
          args: { itemId: 'spirit_stone', qty: 1, isHost: true, authoritative: true },
        },
      }));
      const forwardedReq = hostClient.inbox.find((m) => m.type === 'action' && m.kind === 'coop_rpc_req');
      assert.ok(forwardedReq, 'Host must receive forwarded coop_rpc_req');
      assert.equal(forwardedReq.payload.fromPlayerId, guestWelcome.playerId, 'Server must overwrite spoofed fromPlayerId');
      assert.equal(forwardedReq.payload.fromNickname, guestWelcome.nickname, 'Server must overwrite spoofed fromNickname');
      assert.equal(forwardedReq.payload.args.isHost, undefined, 'Server must strip client-supplied isHost');
      assert.equal(forwardedReq.payload.args.authoritative, undefined, 'Server must strip client-supplied authoritative');

      // Atomic single-winner coop_drop_claim (ignoring spoofed qty/itemId)
      hostClient.inbox.length = 0;
      guestClient.inbox.length = 0;
      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action',
        kind: 'coop_drop_spawn',
        payload: { itemId: 'spirit_stone', qty: 5, x: 120, y: 140, layer: 'surface' },
      }));
      const spawnMsg = hostClient.inbox.find((m) => m.type === 'action' && m.kind === 'coop_drop_spawn');
      assert.ok(spawnMsg?.payload?.dropId, 'Host and peers must receive coop_drop_spawn with dropId');
      const dropId = spawnMsg.payload.dropId;

      hostClient.inbox.length = 0;
      guestClient.inbox.length = 0;
      await Promise.all([
        room.webSocketMessage(guestClient.server, JSON.stringify({
          type: 'action',
          kind: 'coop_drop_claim',
          payload: { dropId, itemId: 'dragon_pill', qty: 9999, layer: 'surface' },
        })),
        room.webSocketMessage(hostClient.server, JSON.stringify({
          type: 'action',
          kind: 'coop_drop_claim',
          payload: { dropId, itemId: 'dragon_pill', qty: 8888, layer: 'surface' },
        })),
      ]);
      const allAcks = [
        ...hostClient.inbox.filter((m) => m.kind === 'coop_drop_claim_ack'),
        ...guestClient.inbox.filter((m) => m.kind === 'coop_drop_claim_ack'),
      ];
      const acceptedAcks = allAcks.filter((m) => m.payload.accepted === true);
      const rejectedAcks = allAcks.filter((m) => m.payload.accepted === false);
      assert.equal(acceptedAcks.length, 2, 'Winning drop ack must broadcast to all 2 peers (including winner)');
      assert.equal(rejectedAcks.length, 1, 'Losing racer must receive exactly one accepted: false ack');
      const winnerId = acceptedAcks[0].payload.winnerPlayerId;
      assert.equal(acceptedAcks[1].payload.winnerPlayerId, winnerId, 'All peers must agree on single winner');
      assert.equal(acceptedAcks[0].payload.drop.itemId, 'spirit_stone', 'Server must stamp authoritative itemId');
      assert.equal(acceptedAcks[0].payload.drop.qty, 5, 'Server must ignore spoofed client qty');

      // Participant-only once-only settlement for realmRuns & spaceBattles (0 bystander leakage)
      const reqC = new Request('https://coop.test/connect?room=DO88&nick=Bystander&seed=777', {
        headers: { Upgrade: 'websocket' },
      });
      const resC = await room.fetch(reqC);
      const bystanderClient = resC.webSocket;
      hostClient.inbox.length = 0;
      guestClient.inbox.length = 0;
      bystanderClient.inbox.length = 0;

      // Realm run: Host invites, Guest joins, Bystander stays out
      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action',
        kind: 'realm_invite',
        payload: { runId: 'realm_do_01', themeId: 'sword_ruin', seed: 1234, nodeId: 'n0', floor: 1, maxFloors: 6 },
      }));
      await room.webSocketMessage(guestClient.server, JSON.stringify({
        type: 'action',
        kind: 'realm_join',
        payload: { runId: 'realm_do_01' },
      }));
      guestClient.inbox.length = 0;
      bystanderClient.inbox.length = 0;

      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action',
        kind: 'realm_loot',
        payload: { runId: 'realm_do_01', stepId: 'final_boss', floor: 6, isFinal: true, isBossClear: true },
      }));
      assert.equal(guestClient.inbox.filter((m) => m.kind === 'realm_loot').length, 1, 'Participant Guest must receive realm_loot once');
      assert.equal(bystanderClient.inbox.filter((m) => m.kind === 'realm_loot').length, 0, 'Bystander must receive 0 realm_loot packets');

      // Second realm_loot claim must be rejected
      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action',
        kind: 'realm_loot',
        payload: { runId: 'realm_do_01', stepId: 'final_boss', floor: 6, isFinal: true, isBossClear: true },
      }));
      assert.equal(guestClient.inbox.filter((m) => m.kind === 'realm_loot').length, 1, 'Duplicate realm_loot must be rejected');

      // Space battle: Host invites, Guest joins, Bystander stays out
      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action',
        kind: 'space_invite',
        payload: { battleId: 'space_do_01', scaleIndex: 2, targetName: 'Star Sector', seed: 5555 },
      }));
      await room.webSocketMessage(guestClient.server, JSON.stringify({
        type: 'action',
        kind: 'space_join',
        payload: { battleId: 'space_do_01', role: 'wingman' },
      }));
      guestClient.inbox.length = 0;
      bystanderClient.inbox.length = 0;

      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action',
        kind: 'space_victory',
        payload: { battleId: 'space_do_01', scaleIndex: 2, targetName: 'Star Sector' },
      }));
      assert.equal(guestClient.inbox.filter((m) => m.kind === 'space_victory').length, 1, 'Participant Guest must receive space_victory once');
      assert.equal(bystanderClient.inbox.filter((m) => m.kind === 'space_victory').length, 0, 'Bystander must receive 0 space_victory packets');

      // Second space_victory claim must be rejected
      await room.webSocketMessage(hostClient.server, JSON.stringify({
        type: 'action',
        kind: 'space_victory',
        payload: { battleId: 'space_do_01', scaleIndex: 2, targetName: 'Star Sector' },
      }));
      assert.equal(guestClient.inbox.filter((m) => m.kind === 'space_victory').length, 1, 'Duplicate space_victory must be rejected');
    } finally {
      globalThis.Response = OrigResponse;
      globalThis.WebSocketPair = OrigWsPair;
    }
  });

  // =========================================================================
  // Live `server.py` Ephemeral-Port Process for Groups 3..8
  // =========================================================================
  const port = await getFreePort();
  assert.ok(port > 0 && port !== 8765, `Allocated port must be ephemeral and never 8765 (got ${port})`);

  const serverProc = spawn(
    PYTHON_BIN,
    [path.join(ROOT, 'server.py'), '--host', '127.0.0.1', '--port', String(port)],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let serverStderr = '';
  serverProc.stderr?.on('data', (chunk) => { serverStderr += chunk.toString(); });

  const openClients = [];
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}`;

  try {
    const health = await waitForServerHealth(baseHttp, 10000);
    assert.equal(health.ok, true);
    assert.equal(health.version, '3.5.0', 'server.py /api/coop/health must report version 3.5.0');

    let hostClient, guestClient, lateClient;
    let hostWelcome, guestWelcome, lateWelcome;
    let hostGame, guestGame, lateGame;
    let hostWire, guestWire, lateWire;

    const customHostAp = { s: 12345, g: 'M', l: 1, b: 2, f: 3, sk: 1, h: 5, hc: 4, br: 2, e: 1, ec: 3, ft: 1, o: 4 };
    const customGuestAp = { s: 67890, g: 'F', l: 3, b: 1, f: 2, sk: 2, h: 6, hc: 2, br: 1, e: 4, ec: 2, ft: 2, o: 5 };

    // =======================================================================
    // Group 3: Live server.py HTTP & RFC 6455 Handshake, `ap` & `facingDir`
    // =======================================================================
    await runGroup('Live server.py RFC 6455 Handshake, Appearance ap & facingDir Sync', async () => {
      const healthRes = await fetch(`${baseHttp}/api/coop/health`);
      assert.equal(healthRes.status, 200);
      const healthJson = await healthRes.json();
      assert.equal(healthJson.version, '3.5.0');

      const infoBeforeRes = await fetch(`${baseHttp}/room/TEST88/info`);
      assert.equal(infoBeforeRes.status, 200);
      const infoBefore = await infoBeforeRes.json();
      assert.equal(infoBefore.roomCode, 'TEST88');
      assert.equal(infoBefore.playerCount, 0);

      hostClient = await connectLiveWs(
        `${baseWs}/room/TEST88?nick=LiveHost&seed=5150&ap=${encodeURIComponent(JSON.stringify(customHostAp))}`
      );
      openClients.push(hostClient);
      hostWelcome = await hostClient.waitFor((m) => m.type === 'welcome');
      assert.equal(hostWelcome.isHost, true);
      assert.equal(hostWelcome.roomCode, 'TEST88');

      guestClient = await connectLiveWs(
        `${baseWs}/room/TEST88?nick=LiveGuest&seed=5150&ap=${encodeURIComponent(JSON.stringify(customGuestAp))}`
      );
      openClients.push(guestClient);
      guestWelcome = await guestClient.waitFor((m) => m.type === 'welcome');
      assert.equal(guestWelcome.isHost, false);
      assert.equal(guestWelcome.hostId, hostWelcome.playerId);

      const hostPeerEntry = guestWelcome.players.find((p) => p.playerId === hostWelcome.playerId);
      assert.deepEqual(hostPeerEntry?.ap, customHostAp, 'Guest welcome must carry Host 12-field ap');

      const joinedMsg = await hostClient.waitFor((m) => m.type === 'player_joined' && m.player?.playerId === guestWelcome.playerId);
      assert.deepEqual(joinedMsg.player.ap, customGuestAp, 'Host player_joined must carry Guest 12-field ap');

      // Propagate updated 12-field ap and facingDir over 20Hz state
      const updatedGuestAp = { ...customGuestAp, h: 7, o: 8 };
      guestClient.sendJson({
        type: 'state',
        x: 1440,
        y: 1420,
        vx: -90,
        vy: 0,
        facing: Math.PI,
        facingDir: 'west',
        anim: 'walk',
        layer: 'surface',
        hp: 150,
        maxHp: 160,
        ap: updatedGuestAp,
        realm: 4, swordFlight: true,
      });
      const stateMsg = await hostClient.waitFor((m) => m.type === 'state' && m.playerId === guestWelcome.playerId);
      assert.equal(stateMsg.facingDir, 'west', 'facingDir must propagate via live server.py');
      assert.deepEqual(stateMsg.ap, updatedGuestAp, 'Updated 12-field ap must propagate via state');

      assert.equal(stateMsg.swordFlight, true);
      for (const [realm, swordFlight, downed, expected] of [
        [3,true,false,false], [5,'true',false,false], [6,true,true,false], [6,true,false,true], [6,false,false,false],
      ]) {
        await sleep(70);
        guestClient.sendJson({type:'state', x:1440, y:1420, realm, swordFlight, downed, facingDir:'west'});
        const state = await hostClient.waitFor(m => m.type === 'state' && m.playerId === guestWelcome.playerId);
        assert.equal(state.swordFlight, expected);
        guestClient.sendJson(spellFrame(1460,1420,2));
        const hit=await hostClient.waitFor(m=>m.kind==='enemy_hit' && m.playerId===guestWelcome.playerId);
        assert.equal(hit.payload.scrollFire,realm>=4 && !downed?2:undefined);
      }
      for (const [kind,extra,want] of extraSpellCases) {
        guestClient.sendJson(spellFrame(1460,1420,kind,extra));
        const hit=await hostClient.waitFor(m=>m.kind==='enemy_hit' && m.playerId===guestWelcome.playerId);
        assert.equal(hit.payload.dmg,31);
        assert.equal(hit.payload.scrollFire,want);
      }

      const infoAfterRes = await fetch(`${baseHttp}/room/TEST88/info`);
      const infoAfter = await infoAfterRes.json();
      assert.equal(infoAfter.playerCount, 2);
      assert.equal(infoAfter.hostId, hostWelcome.playerId);
    });

    // =======================================================================
    // Group 4: Live WebSocket Guest RPC Round-Trips & Split-Wallet Conservation
    // =======================================================================
    await runGroup('Live WebSocket Guest RPC Round-Trips & Split-Wallet Conservation', async () => {
      hostGame = makeTestGame({ seed: 5150, sectName: 'Live Coop Sect', playerName: 'LiveHost' });
      guestGame = makeTestGame({ seed: 5150, sectName: 'Live Coop Sect', playerName: 'LiveGuest' });
      hostWire = wireLiveGame(hostGame, hostClient, hostWelcome, { roomCode: 'TEST88' });
      guestWire = wireLiveGame(guestGame, guestClient, guestWelcome, { roomCode: 'TEST88' });

      // 4a. artisan:load + artisan:collect (zero item duplication across split wallets!)
      const tx = hostGame.worlds.surface.spawnX + 3;
      const ty = hostGame.worlds.surface.spawnY;
      const hostKegTile = placeBuildingOnSurface(hostGame, tx, ty, 'artisan_keg');
      placeBuildingOnSurface(guestGame, tx, ty, 'artisan_keg');

      grantLedgerItem(hostGame, 'spring_berry', 5, { source: 'farm', quality: 'normal' });
      grantLedgerItem(guestGame, 'spring_berry', 3, { source: 'farm', quality: 'silver' });

      const loadAck = await dispatchRpcAsync(guestGame, 'artisan:load', {
        tx,
        ty,
        inputItemId: 'spring_berry',
      });
      assert.equal(loadAck.ok, true, `Guest artisan:load RPC must succeed (got ${JSON.stringify(loadAck)})`);
      assert.equal(hostGame.inv.spring_berry, 5, 'Host private inventory must remain untouched on Guest artisan:load');
      assert.equal(guestGame.inv.spring_berry, 2, 'Guest private inventory must decrease by exactly 1');
      assert.equal(guestGame._netAuthority.escrow.size, 0, 'Guest escrow must commit on ok: true');
      assert.equal(hostKegTile.building.artisan?.inputId, 'spring_berry');

      const outputId = hostKegTile.building.artisan.outputId;
      const outputCount = hostKegTile.building.artisan.outputCount;
      Artisan.updateArtisanMachines(hostGame, 9999);
      assert.equal(hostKegTile.building.artisan.ready, true, 'Host artisan machine must reach ready state');

      const hostOutBefore = hostGame.inv[outputId] || 0;
      const guestOutBefore = guestGame.inv[outputId] || 0;

      const collectAck = await dispatchRpcAsync(guestGame, 'artisan:collect', { tx, ty });
      assert.equal(collectAck.ok, true, `Guest artisan:collect RPC must succeed (got ${JSON.stringify(collectAck)})`);
      assert.equal(hostGame.inv[outputId] || 0, hostOutBefore, 'Host must gain 0 items on Guest artisan:collect');
      assert.equal(guestGame.inv[outputId] || 0, guestOutBefore + outputCount, 'Guest must gain exact minted batch once');
      assert.equal(hostKegTile.building.artisan, null, 'Machine must be emptied after collection');

      // 4b. farming:set_sluice
      const sluiceAck = await dispatchRpcAsync(guestGame, 'farming:set_sluice', { rowId: 42, autoDrain: true });
      assert.equal(sluiceAck.ok, true, 'Guest farming:set_sluice RPC must succeed');
      assert.equal(hostGame.farm.sluiceTarget, 42);
      assert.equal(hostGame.farm.autoDrain, true);
      await guestClient.waitFor(
        (m) => m.type === 'action'
          && m.kind === 'coop_state_sync'
          && m.payload?.channels?.pastoral_artisan?.farm?.sluiceTarget === 42
      );
      assert.equal(guestGame.farm.sluiceTarget, 42, 'Guest pastoral_artisan sync must mirror sluiceTarget');

      // 4c. fusion:brew_alchemy (Guest pays ingredients & gets output; Host untouched)
      hostGame.inv.peach_fruit = 4;
      hostGame.inv.rice = 4;
      guestGame.inv.peach_fruit = 2;
      guestGame.inv.rice = 6;
      const hostCakeBefore = hostGame.inv.star_cake || 0;
      const guestCakeBefore = guestGame.inv.star_cake || 0;

      const brewAck = await dispatchRpcAsync(guestGame, 'fusion:brew_alchemy', {
        slotItemIds: ['peach_fruit', 'rice', 'rice', 'rice'],
      });
      assert.equal(brewAck.ok, true, `Guest fusion:brew_alchemy RPC must succeed (got ${JSON.stringify(brewAck)})`);
      assert.equal(brewAck.outItem, 'star_cake');
      assert.equal(hostGame.inv.peach_fruit, 4, 'Host peach_fruit must remain untouched');
      assert.equal(hostGame.inv.rice, 4, 'Host rice must remain untouched');
      assert.equal(hostGame.inv.star_cake || 0, hostCakeBefore, 'Host must gain 0 star_cake');
      assert.equal(guestGame.inv.peach_fruit, 1, 'Guest peach_fruit must decrease by 1');
      assert.equal(guestGame.inv.rice, 3, 'Guest rice must decrease by 3');
      assert.ok((guestGame.inv.star_cake || 0) >= guestCakeBefore + 2, 'Guest must receive brewed star_cake');

      // 4d. treasury:deposit + treasury:withdraw + overdraft rejection
      hostGame.inv.spirit_stone = 10;
      guestGame.inv.spirit_stone = 25;

      const depAck = await dispatchRpcAsync(guestGame, 'treasury:deposit', { itemId: 'spirit_stone', qty: 15 });
      assert.equal(depAck.ok, true, 'Guest treasury:deposit must succeed');
      assert.equal(hostGame.coopTreasury.items.spirit_stone, 15);
      assert.equal(guestGame.inv.spirit_stone, 10);
      assert.equal(hostGame.inv.spirit_stone, 10);

      const withAck = await dispatchRpcAsync(guestGame, 'treasury:withdraw', { itemId: 'spirit_stone', qty: 6 });
      assert.equal(withAck.ok, true, 'Guest treasury:withdraw must succeed');
      assert.equal(hostGame.coopTreasury.items.spirit_stone, 9);
      assert.equal(guestGame.inv.spirit_stone, 16);
      assert.equal(hostGame.inv.spirit_stone, 10);

      const overAck = await dispatchRpcAsync(guestGame, 'treasury:withdraw', { itemId: 'spirit_stone', qty: 50 });
      assert.equal(overAck.ok, false, 'Overdraft treasury:withdraw must be rejected');
      assert.equal(overAck.reason, 'insufficient_treasury');
      assert.equal(hostGame.coopTreasury.items.spirit_stone, 9, 'Treasury balance must stay unchanged on overdraft');
      assert.equal(guestGame.inv.spirit_stone, 16, 'Guest balance must stay unchanged on overdraft');
    });

    await runGroup('Live guest wonder, teleport and research state', async () => {
      Object.assign(guestGame.inv, { iron: 30, copper: 20 });
      const hostInv = structuredClone(hostGame.inv);
      const hostX = hostGame.player.x;
      const upgrade = await dispatchRpcAsync(guestGame, 'wonder:upgrade_sanctuary', { landmarkId: 'sword_tomb' });
      assert.equal(upgrade.ok, true, JSON.stringify(upgrade));
      await guestClient.waitFor(m => m.kind === 'coop_state_sync' && m.payload?.channels?.world_depth?.tiers?.sword_tomb === 1);
      assert.equal(guestGame.worldDepth.tiers.sword_tomb, 1);
      assert.equal(guestGame.inv.iron, 14);
      assert.equal(guestGame.inv.spirit_stone, 8);
      guestGame.player.x = 777;
      const tp = await dispatchRpcAsync(guestGame, 'wonder:teleport', { landmarkId: 'sect_home' });
      assert.equal(tp.ok, true, JSON.stringify(tp));
      assert.equal(guestGame.player.x, tp.x);
      assert.equal(hostGame.player.x, hostX);
      assert.deepEqual(hostGame.inv, hostInv);
      const pick = await dispatchRpcAsync(guestGame, 'research:select', { techId: 'agriculture' });
      assert.equal(pick.ok, true, JSON.stringify(pick));
      await guestClient.waitFor(m => m.kind === 'coop_state_sync' && m.payload?.channels?.research?.active === 'agriculture');
      assert.equal(guestGame.research.activeTechId, 'agriculture');
      Research.contributeResearchWork(hostGame, 'research_bench', 7);
      NetAuthority.flushDirtySyncChannels(hostGame, { force: true });
      await guestClient.waitFor(m => m.kind === 'coop_state_sync' && m.payload?.channels?.research?.progress?.agriculture > 0);
      assert.ok(guestGame.research.progress.agriculture > 0);

      // 招募只在房主名册落一次。客机通过房间收到住处变化，剧情和钱袋仍归各人。
      startGateStory(hostGame);
      startGateStory(guestGame);
      hostGame.lanternStory={sent:true};
      hostGame.inv.credits=HIRE_COST;
      const guestCredits=guestGame.inv.credits;
      for (const [step,action] of ['begin','join','grow'].entries()) {
        const result=CoreRegistry.dispatchNetCommand(hostGame,step===2?'gate:enlist':'gate:turn',{step,action});
        assert.equal(result.ok,true,result.reason);
      }
      NetAuthority.flushDirtySyncChannels(hostGame,{force:true});
      await guestClient.waitFor(m=>m.kind==='coop_state_sync' && m.payload?.channels?.gate_lodging?.here);
      assert.equal(lodging(guestGame).here,true);
      assert.equal(hostGame.inv.credits,0);
      assert.equal(guestGame.inv.credits,guestCredits);
      assert.equal(guestGame.gateStory.step,0);
      assert.equal(guestGame.disciples.length,0);
    });

    // =======================================================================
    // Group 5: Live WebSocket >300-Tile `host_snapshot` (320 Tiles) & LateJoiner
    // =======================================================================
    await runGroup('Live WebSocket >300-Tile host_snapshot (320 Tiles) & LateJoiner Convergence', async () => {
      const surface = hostGame.worlds.surface;
      const baseX = surface.spawnX - 10;
      const baseY = surface.spawnY + 6;
      const modifiedCoords = [];
      for (let dy = 0; dy < 16; dy++) {
        for (let dx = 0; dx < 20; dx++) {
          const tx = baseX + dx;
          const ty = baseY + dy;
          const tile = World.getTile(surface, tx, ty, true);
          World.clearMountainRock(tile);
          tile.ground = 'grass';
          tile.tilled = true;
          tile.moisture = 0.85;
          tile.watered = true;
          tile.crop = {
            id: 'rice',
            growth: 12,
            maxGrowth: 24,
            stage: 'growing',
            cycleId: 1,
            quality: 'silver',
          };
          World.markTileDirty(surface, tile);
          modifiedCoords.push([tx, ty]);
        }
      }
      assert.equal(modifiedCoords.length, 320, 'Prepared exactly 320 modified tiles (> old 256 limit)');

      const snap = NetAuthority.buildHostFullSnapshot(hostGame);
      const snapBytes = Buffer.byteLength(JSON.stringify(snap), 'utf8');
      assert.ok(snap.tilesSurface.length >= 320, `Compact snapshot must pack all 320 tiles (packed ${snap.tilesSurface.length})`);
      assert.ok(snapBytes < 131072, `host_snapshot must stay under 128KB cap (got ${snapBytes}B)`);

      const pushed = NetAuthority.broadcastHostSnapshot(hostGame);
      assert.equal(pushed, true, 'Host must broadcast host_snapshot over live WS');

      // Wait for server to relay host_snapshot to Guest (confirming server persisted latestSnapshot)
      const guestSnapMsg = await guestClient.waitFor((m) => m.type === 'action' && m.kind === 'host_snapshot');
      assert.ok(guestSnapMsg.payload.tilesSurface.length >= 320, 'Guest must receive >=320 tiles via host_snapshot');

      // Connect 3rd live client: LateJoiner
      lateClient = await connectLiveWs(`${baseWs}/room/TEST88?nick=LateJoiner&seed=5150`);
      openClients.push(lateClient);
      lateWelcome = await lateClient.waitFor((m) => m.type === 'welcome');
      assert.equal(lateWelcome.isHost, false);
      assert.ok(lateWelcome.worldMeta?.latestSnapshot, 'LateJoiner welcome must include persisted latestSnapshot');
      assert.ok(lateWelcome.worldMeta.latestSnapshot.tilesSurface.length >= 320, 'Persisted latestSnapshot must keep all 320 tiles');

      lateGame = makeTestGame({ seed: 5150, sectName: 'LateJoiner Temp', playerName: 'LateJoiner' });
      lateGame._applySaveData = () => {
        throw new Error('FORBIDDEN: applyGuestFullSnapshot must NEVER invoke _applySaveData');
      };
      lateWire = wireLiveGame(lateGame, lateClient, lateWelcome, { roomCode: 'TEST88' });

      const hydrateRes = NetAuthority.applyGuestFullSnapshot(lateGame, lateWelcome.worldMeta.latestSnapshot);
      assert.equal(hydrateRes.ok, true);
      assert.ok(hydrateRes.surfaceTiles >= 320, `LateJoiner must hydrate all 320 tiles (got ${hydrateRes.surfaceTiles})`);

      for (const [tx, ty] of modifiedCoords) {
        const t = World.getTile(lateGame.worlds.surface, tx, ty, false);
        assert.ok(t?.tilled && t?.crop?.id === 'rice' && t?.crop?.quality === 'silver', `Tile (${tx},${ty}) must converge cleanly`);
      }
      assert.equal(lateGame.coopTreasury.items.spirit_stone, 9, 'LateJoiner Shared Treasury must converge cleanly');
      assert.equal(lateGame.worldDepth.tiers.sword_tomb, 1);
      assert.equal(lateGame.research.activeTechId, 'agriculture');
      assert.equal(lateGame.research.progress.agriculture, guestGame.research.progress.agriculture);
      assert.equal(lodging(lateGame).here,true);
      assert.equal(lateGame.disciples.length,0);
    });

    // =======================================================================
    // Group 6: Live WebSocket Host Disconnect & Automatic Host Migration
    // =======================================================================
    await runGroup('Live WebSocket Host Disconnect & Automatic Host Migration', async () => {
      assert.equal(guestGame._coopSaveIsolated, true);
      assert.equal(NetAuthority.isAuthoritativeHost(guestGame), false, 'Guest must not be authoritative before migration');

      // Plant a stale in-flight escrow targeted at original Host to verify auto-refund on migration
      guestGame.inv.wood = 20;
      const escRes = NetAuthority.escrowGuestItems(guestGame, 'stale_pre_mig_req', { wood: 5 });
      assert.equal(escRes.ok, true);
      assert.equal(guestGame.inv.wood, 15);

      const prevHostId = hostWelcome.playerId;
      await hostClient.close();

      const guestHostChanged = await guestClient.waitFor((m) => m.type === 'host_changed');
      const lateHostChanged = await lateClient.waitFor((m) => m.type === 'host_changed');
      assert.equal(guestHostChanged.hostId, guestWelcome.playerId, 'Guest must be elected new Host');
      assert.equal(lateHostChanged.hostId, guestWelcome.playerId, 'LateJoiner must observe Guest as new Host');

      // Apply Host Migration transition preserving _coopSaveIsolated while unlocking Host authority
      const wasHost = guestGame.multiplayer.isHost;
      guestGame.multiplayer.hostId = guestHostChanged.hostId;
      guestGame.multiplayer.isHost = guestHostChanged.hostId === guestGame.multiplayer.playerId;
      guestGame._isCoopIsolatedWorld = false;
      guestGame._inCoopIsolatedWorld = false;
      // _coopSaveIsolated stays TRUE to protect promoted Guest's solo save slot!
      const migRes = NetAuthority.onHostMigrated(guestGame, {
        wasHost,
        isNowHost: true,
        prevHostId,
      });
      assert.equal(migRes.ok, true);
      assert.equal(guestGame._coopSaveIsolated, true, '_coopSaveIsolated MUST stay true after promotion');
      assert.equal(NetAuthority.isAuthoritativeHost(guestGame), true, 'Promoted Guest must unlock isAuthoritativeHost === true');
      assert.equal(guestGame.inv.wood, 20, 'Stale escrow targeted at disconnected Host must auto-refund');
      assert.equal(guestGame.gateStory.step,0);
      assert.equal(guestGame.gateKeeperId,hostGame.gateKeeperId);
      const inherited=guestGame.disciples.filter(d=>d.lifeId===hostGame.gateKeeperId);
      assert.equal(inherited.length,1);
      assert.equal(inherited[0].colonyWorkPriorities.grow,1);
      assert.equal(guestGame.worldDepth.tiers.sword_tomb, 1);
      assert.ok(guestGame.research.progress.agriculture > 0);

      // Sync LateJoiner's hostId pointer and ensure promoted Guest executes LateJoiner's subsequent RPC!
      lateGame.multiplayer.hostId = lateHostChanged.hostId;
      lateGame.inv.spirit_stone = 30;

      const postMigAck = await dispatchRpcAsync(lateGame, 'treasury:deposit', {
        itemId: 'spirit_stone',
        qty: 4,
      });
      assert.equal(postMigAck.ok, true, `Promoted Host must execute LateJoiner RPC (got ${JSON.stringify(postMigAck)})`);
      assert.equal(guestGame.coopTreasury.items.spirit_stone, 13, 'Promoted Host treasury must advance 9 -> 13');
      assert.equal(lateGame.inv.spirit_stone, 26, 'LateJoiner private inventory must debit 4');
    });

    // =======================================================================
    // Group 7: Live 5Hz `enemy_sync` + 60FPS Interp + Atomic `coop_drop_claim`
    // =======================================================================
    await runGroup('Live 5Hz enemy_sync, 60FPS Guest Interpolation & Atomic coop_drop_claim', async () => {
      const bossEn = Entities.createEnemy('boss_crystal_dragon', 1500, 1400, 1.0, { id: 'boss_sync_1', netId: 'boss_sync_1' });
      bossEn.isBoss = true;
      bossEn.hp = 800;
      bossEn.maxHp = 1000;
      const mobEn = Entities.createEnemy('zombie', 1560, 1440, 1.0, { id: 'mob_sync_1', netId: 'mob_sync_1' });
      mobEn.hp = 90;
      mobEn.maxHp = 120;
      const {makeFieldTell,fieldMove,releaseField}=await import('../js/duelField.js');
      mobEn.aggro=true;
      makeFieldTell(mobEn,fieldMove(mobEn),0,24,'surface');
      guestGame.enemies.surface = [bossEn, mobEn];
      guestGame.enemies.cavern_z2 = [Entities.createEnemy('cavern_spider', 250, 150, 1, { netId: 'deep_spider' })];
      guestGame.enemies.cavern_z3 = [Entities.createEnemy('magma_crab', 250, 150, 1, { netId: 'deep_crab' })];

      const sent1 = NetAuthority.broadcastEnemySync(guestGame, { layers: ['surface', 'cavern_z2', 'cavern_z3'] });
      assert.equal(sent1, true);
      const onset=await lateClient.waitFor(
        (m) => m.type === 'action'
          && m.kind === 'enemy_sync'
          && Array.isArray(m.payload?.layers?.surface)
          && m.payload.layers.surface.length === 2
      );
      assert.equal(lateGame.enemies.surface.length, 2, 'LateJoiner must receive both synced enemies');
      assert.equal(lateGame.enemies.cavern_z2[0].netId, 'deep_spider');
      assert.equal(lateGame.enemies.cavern_z3[0].netId, 'deep_crab');
      const syncedBoss = lateGame.enemies.surface.find((e) => e.netId === 'boss_sync_1');
      assert.ok(syncedBoss && syncedBoss.isBoss === true && syncedBoss.hp === 800);

      // Move enemy +120px on Host and verify smooth 60FPS Guest interpolation
      const serial=onset.payload.layers.surface.find(row=>row[0]==='mob_sync_1')[12];
      assert(Number.isSafeInteger(serial) && serial>0);
      releaseField(guestGame,mobEn._tell);
      mobEn._tell=null;
      mobEn.x += 120;
      mobEn.vx = 120;
      NetAuthority.broadcastEnemySync(guestGame);
      const completion=await lateClient.waitFor(
        (m) => m.type === 'action'
          && m.kind === 'enemy_sync'
          && Array.isArray(m.payload?.layers?.surface)
          && m.payload.layers.surface.some((row) => row[0] === 'mob_sync_1' && row[2] === 1680)
      );

      assert.deepEqual(completion.payload.layers.surface.at(-1),['release',[serial]]);
      const lateMob = lateGame.enemies.surface.find((e) => e.netId === 'mob_sync_1');
      const xBeforeInterp = lateMob.x;
      NetAuthority.tickGuestEnemyInterpolation(lateGame, 0.05);
      assert.ok(lateMob.x > xBeforeInterp && lateMob.x < 1680, '60FPS Guest interpolation must smoothly advance toward target');

      // Live server.py atomic single-winner coop:drop_gift -> coop_drop_claim race
      guestGame.inv.iron = 12;
      lateGame.inv.iron = 10;
      const dropRes = NetAuthority.dropCoopGift(guestGame, 'iron', 3, { x: 1440, y: 1440, layer: 'surface' });
      assert.equal(dropRes.ok, true);
      assert.equal(guestGame.inv.iron, 9);

      const spawnOnLate = await lateClient.waitFor((m) => m.type === 'action' && m.kind === 'coop_drop_spawn');
      const liveDropId = spawnOnLate.payload.dropId;
      assert.equal(spawnOnLate.payload.qty, 3);

      // Both promoted Host & LateJoiner race to claim the same dropId over live server.py
      NetAuthority.requestClaimCoopDrop(guestGame, liveDropId);
      NetAuthority.requestClaimCoopDrop(lateGame, liveDropId);

      const ackHost = await guestClient.waitFor(
        (m) => m.type === 'action' && m.kind === 'coop_drop_claim_ack' && m.payload?.dropId === liveDropId && m.payload?.accepted === true
      );
      const ackLate = await lateClient.waitFor(
        (m) => m.type === 'action' && m.kind === 'coop_drop_claim_ack' && m.payload?.dropId === liveDropId && m.payload?.accepted === true
      );
      await sleep(80);

      const totalIron = guestGame.inv.iron + lateGame.inv.iron;
      assert.equal(totalIron, 22, 'Total iron across both wallets must stay strictly conserved at 12 + 10 = 22');
      assert.equal(ackHost.payload.winnerPlayerId, ackLate.payload.winnerPlayerId, 'Both peers must agree on single atomic drop winner');
    });

    // =======================================================================
    // Group 8: Live Co-op 6-Floor Secret Realm & Co-op 360-Deg Space Battle
    // =======================================================================
    await runGroup('Live Co-op 6-Floor Secret Realm & 360-Deg Space Battle Dual-Role Settlement', async () => {
      // 8a. Co-op 6-Floor Secret Realm (realm_invite -> realm_join -> realm_puzzle -> realm_loot once-only)
      const hostRun = RealmMod.startSecretRealm(guestGame, 'sword_ruin', { seed: 424242, force: true });
      assert.ok(hostRun && hostRun.active, 'Host must start Co-op Secret Realm');
      assert.equal(hostRun.totalLayers, 6, 'Co-op Secret Realm must lock 6-floor preset');

      const inviteMsg = await lateClient.waitFor((m) => m.type === 'action' && m.kind === 'realm_invite');
      assert.equal(inviteMsg.payload.runId, hostRun.runId);
      assert.equal(lateGame.multiplayer.pendingRealmInvite?.runId, hostRun.runId);

      const joinRes = RealmMod.joinCoopSecretRealm(lateGame, lateGame.multiplayer.pendingRealmInvite);
      assert.equal(joinRes.ok, true);
      assert.equal(lateGame.secretRealm.totalLayers, 6);
      assert.equal(lateGame.secretRealm.runId, hostRun.runId);
      await guestClient.waitFor((m) => m.type === 'action' && m.kind === 'realm_join');

      // Set up a Wuxing puzzle pillar state on both peers and advance step via live realm_puzzle
      const pillars = [
        { order: 0, key: 'metal', name: 'Metal', x: 200, y: 200, color: '#fde047', lit: false, pulse: 0 },
        { order: 1, key: 'water', name: 'Water', x: 300, y: 200, color: '#38bdf8', lit: false, pulse: 0 },
      ];
      hostRun.puzzlePillars = pillars.map((p) => ({ ...p }));
      hostRun.puzzleStep = 0;
      lateGame.secretRealm.puzzlePillars = pillars.map((p) => ({ ...p }));
      lateGame.secretRealm.puzzleStep = 0;

      lateGame.multiplayer.sendAuthorityAction('realm_puzzle', {
        runId: hostRun.runId,
        nodeId: hostRun.currentNodeId,
        pillarOrder: 0,
        pillarKey: 'metal',
      });
      await guestClient.waitFor((m) => m.type === 'action' && m.kind === 'realm_puzzle');
      await lateClient.waitFor((m) => m.type === 'action' && m.kind === 'realm_puzzle' && m.payload?.puzzleStep === 1);
      assert.equal(hostRun.puzzleStep, 1, 'Host must advance Wuxing puzzleStep on Guest realm_puzzle');
      assert.equal(lateGame.secretRealm.puzzleStep, 1, 'Guest must converge puzzleStep from Host broadcast');

      // Once-only realm_loot settlement
      const lootSum = (bag) => Object.values(bag || {}).reduce((a, b) => a + Number(b || 0), 0);
      const lateLootBefore = lootSum(lateGame.secretRealm.lootBag);
      guestGame.multiplayer.sendAuthorityAction('realm_loot', {
        runId: hostRun.runId,
        stepId: 'boss_floor6',
        roomType: 'boss',
        nodeId: hostRun.currentNodeId,
        floor: 6,
        isFinal: true,
        isBossClear: true,
      });
      await lateClient.waitFor((m) => m.type === 'action' && m.kind === 'realm_loot');
      const lateLootAfter = lootSum(lateGame.secretRealm.lootBag);
      assert.ok(lateLootAfter > lateLootBefore, 'Participant LateJoiner must receive realm_loot once');

      // Attempt duplicate realm_loot over live server.py -> must be dropped
      const realmLootCountBefore = lateWire.actionEvents.filter((m) => m.kind === 'realm_loot').length;
      guestGame.multiplayer.sendAuthorityAction('realm_loot', {
        runId: hostRun.runId,
        stepId: 'boss_floor6',
        roomType: 'boss',
        nodeId: hostRun.currentNodeId,
        floor: 6,
        isFinal: true,
        isBossClear: true,
      });
      await sleep(120);
      assert.equal(
        lateWire.actionEvents.filter((m) => m.kind === 'realm_loot').length,
        realmLootCountBefore,
        'Duplicate realm_loot must be rejected by server.py'
      );

      RealmMod.extractSecretRealm(guestGame, true);
      RealmMod.extractSecretRealm(lateGame, true);

      // 8b. Co-op 360-Deg Space Battle (space_invite -> space_join -> toggleCoopSpaceRole -> space_fire -> space_victory once-only)
      const restoreDom = installHeadlessDomShim();
      try {
        const targetNode = {
          id: 'sector_live_01',
          name: 'Cyan Star Fortress',
          faction: 'enemy',
          cosmicScale: 2,
          scaleIndex: 2,
          garrison: 220,
          tax: 240,
          sciTax: 80,
          spiritTax: 40,
        };
        // 舰主须持有一艘真舰。受邀僚机可随编队出航，无需再买一艘。
        const balanceBeforeShip = guestGame.inv.credits || 0;
        guestGame.inv.credits = balanceBeforeShip + Starport.STARSHIP_BLUEPRINTS.swift_corvette.buyCredits;
        assert.ok(CoreRegistry.dispatchNetCommand(guestGame, 'starport:order', {
          action: 'buy', blueprintId: 'swift_corvette',
        }).ok);
        assert.equal(guestGame.inv.credits, balanceBeforeShip);
        const hostSb = SpaceBattleMod.startSpaceBattle(guestGame, targetNode, 2, { seed: 9090 });
        assert.ok(hostSb && hostSb.coop?.battleId, 'Host must start Co-op Space Battle');
        const battleId = hostSb.coop.battleId;

        const spInvite = await lateClient.waitFor((m) => m.type === 'action' && m.kind === 'space_invite');
        assert.equal(spInvite.payload.battleId, battleId);
        assert.equal(lateGame.multiplayer.pendingSpaceInvite?.battleId, battleId);

        const spJoinRes = SpaceBattleMod.joinCoopSpaceBattle(lateGame, lateGame.multiplayer.pendingSpaceInvite);
        assert.equal(spJoinRes.ok, true);
        assert.equal(lateGame.spaceBattle.coop.role, 'wingman', 'Guest must spawn in wingman role');
        await guestClient.waitFor((m) => m.type === 'action' && m.kind === 'space_join');

        // Toggle role: wingman -> flagship_gunner -> wingman -> flagship_gunner
        const t1 = SpaceBattleMod.toggleCoopSpaceRole(lateGame);
        assert.equal(t1.ok, true);
        assert.equal(t1.role, 'flagship_gunner');
        await guestClient.waitFor((m) => m.type === 'action' && m.kind === 'space_join' && m.payload?.role === 'flagship_gunner');
        assert.equal(hostSb.coop.remoteShips.get(lateWelcome.playerId)?.role, 'flagship_gunner');

        const t2 = SpaceBattleMod.toggleCoopSpaceRole(lateGame);
        assert.equal(t2.role, 'wingman');
        const t3 = SpaceBattleMod.toggleCoopSpaceRole(lateGame);
        assert.equal(t3.role, 'flagship_gunner');

        // Live space_fire: turret damage + Shield Overdrive (+18%)
        const priorHostWallet = structuredClone(guestGame.inv);
        Object.assign(lateGame.inv, { mech_core: 2, battery: 2 });
        for (const sb of [hostSb, lateGame.spaceBattle]) {
          if (sb.apex) sb.apex.freeReinforceCharges = 0;
          if (sb.cosmicLaws?.effects) sb.cosmicLaws.effects.reinforceDiscount = 1;
          sb.flagship.gCd = 0;
        }
        const stale = await dispatchRpcAsync(lateGame, 'space:reinforce', { battleId: 'stale' });
        assert.equal(stale.ok, false);
        assert.equal(lateGame.inv.battery, 2);
        const support = await dispatchRpcAsync(lateGame, 'space:reinforce', { battleId });
        assert.equal(support.ok, true, JSON.stringify(support));
        assert.deepEqual(guestGame.inv, priorHostWallet);
        assert.equal(lateGame.inv.mech_core, 1);
        assert.equal(lateGame.inv.battery || 0, 0);
        assert.ok(hostSb.flagship.gCd > 0);

        const bossHpBefore = hostSb.boss.hp + hostSb.boss.shield;
        hostSb.flagship.shield = Math.max(0, hostSb.flagship.maxShield - 200);
        const flagShieldBefore = hostSb.flagship.shield;

        lateGame.multiplayer.sendAuthorityAction('space_fire', {
          battleId,
          fireKind: 'gunner_turret',
          role: 'flagship_gunner',
          x: hostSb.flagship.x,
          y: hostSb.flagship.y,
          tx: hostSb.boss.x,
          ty: hostSb.boss.y,
          angle: 0,
          dmg: 140,
          targetKind: 'boss',
        });
        lateGame.multiplayer.sendAuthorityAction('space_fire', {
          battleId,
          fireKind: 'shield_overdrive',
          role: 'flagship_gunner',
          x: hostSb.flagship.x,
          y: hostSb.flagship.y,
          pct: 0.18,
        });
        await guestClient.waitFor((m) => m.type === 'action' && m.kind === 'space_fire' && m.payload?.fireKind === 'gunner_turret');
        await guestClient.waitFor((m) => m.type === 'action' && m.kind === 'space_fire' && m.payload?.fireKind === 'shield_overdrive');

        assert.ok((hostSb.boss.hp + hostSb.boss.shield) < bossHpBefore, 'Host must apply authoritative turret damage from space_fire');
        assert.ok(hostSb.flagship.shield > flagShieldBefore, 'Host must apply Flagship Shield Overdrive from space_fire');

        // Once-only space_victory settlement
        const lateCreditsBefore = lateGame.inv.credits || 0;
        const lateTargetNodeRef = lateGame.spaceBattle.targetNode;
        SpaceBattleMod.endSpaceBattle(guestGame, true);
        await lateClient.waitFor((m) => m.type === 'action' && m.kind === 'space_victory');

        assert.equal(targetNode.faction, 'player', 'Host must capture galactic sector node on victory');
        assert.equal(lateTargetNodeRef.faction, 'enemy', 'Guest must NOT mutate galactic node ownership');
        assert.ok((lateGame.inv.credits || 0) > lateCreditsBefore, 'Participant LateJoiner must receive space_victory credits');

        // Duplicate space_victory must be dropped by server.py
        const spVictoryCountBefore = lateWire.actionEvents.filter((m) => m.kind === 'space_victory').length;
        guestGame.multiplayer.sendAuthorityAction('space_victory', {
          battleId,
          scaleIndex: 2,
          targetName: targetNode.name,
        });
        await sleep(120);
        assert.equal(
          lateWire.actionEvents.filter((m) => m.kind === 'space_victory').length,
          spVictoryCountBefore,
          'Duplicate space_victory must be rejected by server.py'
        );
      } finally {
        restoreDom();
      }
    });

    console.log(`\nALL ${passedGroups}/11 MULTIPLAYER AUTHORITY & SECURITY TEST GROUPS PASSED!`);
  } catch (err) {
    if (serverStderr) {
      console.error('[server.py stderr]\n', serverStderr);
    }
    throw err;
  } finally {
    await Promise.all(openClients.map((c) => c.close().catch(() => {})));
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
      await sleep(150);
      if (serverProc.exitCode === null) {
        try { serverProc.kill('SIGKILL'); } catch (_) {}
      }
    }
  }
}

main().catch((err) => {
  console.error('[FAIL] verify_multiplayer_authority:', err);
  process.exit(1);
});
