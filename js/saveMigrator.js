// 灵枢纪元：万象宗门 — 存档前向迁移管道、受控扩展命名空间与创意工坊 Mod 数据包加载骨架
// 核心契约：
//   1. 100% 保持当前磁盘存档 Schema v5 (schemaVersion: 5) 与 server.py / desktop/main.js 强校验零破坏兼容
//   2. 提供 v1 -> v2 -> v3 -> v4 -> v5 增量前向迁移器与未来 EA v5 -> v6+ 无损升级注册接口
//   3. 提供受控 save.ext 命名空间协议 (registerModuleState)：新并行分支模块与创意工坊 Mod 持久化自身状态无需再改 server.py / desktop/main.js / game.js
//   4. 提供零 eval 的声明式 JSON Mod 数据包与脚本式 Mod 包加载入口 (loadDeclarativeModPack / registerModPack)

import * as CoreRegistry from './coreRegistry.js';

export const CURRENT_SAVE_SCHEMA = 5;
export const MIN_SUPPORTED_SAVE_SCHEMA = 1;
export const MAX_EXT_NAMESPACES = 64;
export const MAX_EXT_DEPTH = 12;
export const MAX_EXT_JSON_BYTES = 512 * 1024;

const NAMESPACE_RE = /^[a-z0-9_]+(?:\.[a-z0-9_]+)*$/;
const MOD_ID_RE = /^[a-z0-9_][a-z0-9_.-]{0,47}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor', 'toString', 'valueOf', 'toJSON']);

const migrations = new Map();
const moduleStates = new Map();
const loadedMods = new Map();

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

export function isValidNamespaceId(ns) {
  if (typeof ns !== 'string' || ns.length < 1 || ns.length > 48) return false;
  if (!NAMESPACE_RE.test(ns)) return false;
  for (const part of ns.split('.')) {
    if (FORBIDDEN_KEYS.has(part)) return false;
  }
  return true;
}

export function sanitizeJsonValue(value, depth = 0) {
  if (depth > MAX_EXT_DEPTH) {
    throw new RangeError('[SaveMigrator] Extension state exceeded max nesting depth (12)');
  }
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
        out.push(null);
      } else {
        out.push(sanitizeJsonValue(item, depth + 1));
      }
    }
    return out;
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new TypeError(`[SaveMigrator] Forbidden prototype key "${key}" in extension state`);
      }
      const v = value[key];
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      out[key] = sanitizeJsonValue(v, depth + 1);
    }
    return out;
  }
  return null;
}

export function validateExtSection(rawExt) {
  if (rawExt === undefined || rawExt === null) return { ok: true };
  if (!isPlainObject(rawExt)) return { ok: false, reason: 'ext_not_plain_object' };
  const rawKeys = Object.getOwnPropertyNames(rawExt);
  if (rawKeys.length > MAX_EXT_NAMESPACES) {
    return { ok: false, reason: 'ext_too_many_namespaces' };
  }
  const inspectTree = (node, depth) => {
    if (depth > MAX_EXT_DEPTH) return false;
    if (node === null || typeof node === 'boolean' || typeof node === 'string') return true;
    if (typeof node === 'number') return Number.isFinite(node);
    if (Array.isArray(node)) {
      for (const el of node) {
        if (!inspectTree(el, depth + 1)) return false;
      }
      return true;
    }
    if (isPlainObject(node)) {
      for (const k of Object.getOwnPropertyNames(node)) {
        if (FORBIDDEN_KEYS.has(k)) return false;
        if (!inspectTree(node[k], depth + 1)) return false;
      }
      return true;
    }
    return false;
  };
  for (const ns of rawKeys) {
    if (FORBIDDEN_KEYS.has(ns) || !isValidNamespaceId(ns)) {
      return { ok: false, reason: `invalid_ext_namespace:${ns}` };
    }
    if (!inspectTree(rawExt[ns], 1)) {
      return { ok: false, reason: `invalid_ext_payload:${ns}` };
    }
  }
  const encoded = JSON.stringify(rawExt);
  if (encoded.length > MAX_EXT_JSON_BYTES) {
    return { ok: false, reason: 'ext_payload_too_large' };
  }
  return { ok: true };
}

// =========================================================================
// 1. 增量前向存档迁移管道 (Incremental Forward Save Migrator)
// =========================================================================
export function registerSaveMigration(fromVersion, migrateFn, meta = {}) {
  if (!Number.isInteger(fromVersion) || fromVersion < 1) {
    throw new TypeError(`[SaveMigrator] fromVersion must be a positive integer (got ${String(fromVersion)})`);
  }
  if (typeof migrateFn !== 'function') {
    throw new TypeError(`[SaveMigrator] migrateFn for v${fromVersion} -> v${fromVersion + 1} must be a function`);
  }
  migrations.set(fromVersion, {
    fromVersion,
    toVersion: fromVersion + 1,
    migrate: migrateFn,
    description: typeof meta.description === 'string' ? meta.description : `Schema v${fromVersion} -> v${fromVersion + 1}`,
  });
}

// 内置 v1 -> v2 -> v3 -> v4 -> v5 标准前向归一化步骤（确保历史老档平稳升至 v5）
registerSaveMigration(1, (draft) => {
  draft.year = Number.isFinite(Number(draft.year)) && Number(draft.year) >= 1 ? Math.floor(Number(draft.year)) : 1;
  draft.day = Number.isFinite(Number(draft.day)) && Number(draft.day) >= 1 ? Math.floor(Number(draft.day)) : 1;
  draft.seasonIdx = Number.isInteger(draft.seasonIdx) && draft.seasonIdx >= 0 ? draft.seasonIdx % 4 : 0;
  if (!isPlainObject(draft.inv)) draft.inv = {};
  if (!Array.isArray(draft.ownedEquip)) draft.ownedEquip = ['wood_sword', 'cloth_robe'];
  if (!isPlainObject(draft.player)) draft.player = { name: '林玄机', hp: 100, maxHp: 100, qi: 50, maxQi: 50, realm: 0 };
  draft.schemaVersion = 2;
  return draft;
}, { description: 'Normalize v1 core calendar, inventory, and player container' });

registerSaveMigration(2, (draft) => {
  if (!isPlainObject(draft.stats)) draft.stats = {};
  if (!Array.isArray(draft.unlockedTechs)) draft.unlockedTechs = [];
  if (!Array.isArray(draft.activePolicies)) draft.activePolicies = [];
  if (!Array.isArray(draft.completedQuests)) draft.completedQuests = [];
  if (draft.backpackSlots !== undefined && draft.backpackSlots !== null && !Array.isArray(draft.backpackSlots)) {
    draft.backpackSlots = [];
  }
  draft.schemaVersion = 3;
  return draft;
}, { description: 'Normalize v2 progression arrays and backpack slots' });

registerSaveMigration(3, (draft) => {
  if (!Array.isArray(draft.disciples)) draft.disciples = [];
  if (!Array.isArray(draft.beasts)) draft.beasts = [];
  if (!Array.isArray(draft.sectChronicle)) draft.sectChronicle = [];
  if (!isPlainObject(draft.enemies)) {
    draft.enemies = { surface: [], cavern: [] };
  } else {
    if (!Array.isArray(draft.enemies.surface)) draft.enemies.surface = [];
    if (!Array.isArray(draft.enemies.cavern)) draft.enemies.cavern = [];
  }
  draft.schemaVersion = 4;
  return draft;
}, { description: 'Normalize v3 entities, chronicle, and layered enemy lists' });

registerSaveMigration(4, (draft) => {
  if (!isPlainObject(draft.meta)) {
    draft.meta = {};
  }
  draft.meta.schemaVersion = 5;
  if (draft.ext !== undefined && draft.ext !== null && !isPlainObject(draft.ext)) {
    draft.ext = {};
  }
  draft.schemaVersion = 5;
  return draft;
}, { description: 'Upgrade v4 to Schema v5 metadata and controlled ext container' });

export function migrateSavePayload(rawSave, opts = {}) {
  if (!isPlainObject(rawSave)) {
    throw new TypeError('[SaveMigrator] Save payload must be a plain object');
  }
  const targetVersion = Number.isInteger(opts.targetVersion) ? opts.targetVersion : CURRENT_SAVE_SCHEMA;
  let detectedVersion = CURRENT_SAVE_SCHEMA;
  if (rawSave.schemaVersion !== undefined && rawSave.schemaVersion !== null) {
    if (!Number.isInteger(rawSave.schemaVersion) || rawSave.schemaVersion < MIN_SUPPORTED_SAVE_SCHEMA) {
      throw new RangeError(`[SaveMigrator] Invalid schemaVersion: ${String(rawSave.schemaVersion)}`);
    }
    detectedVersion = rawSave.schemaVersion;
  } else if (isPlainObject(rawSave.meta) && Number.isInteger(rawSave.meta.schemaVersion)) {
    detectedVersion = rawSave.meta.schemaVersion;
  } else if (opts.assumeLegacyVersion) {
    detectedVersion = opts.assumeLegacyVersion;
  } else {
    // 兼容未显式带 schemaVersion 的最早期 v1 简档
    detectedVersion = rawSave.meta ? CURRENT_SAVE_SCHEMA : 1;
  }

  if (detectedVersion > targetVersion) {
    throw new RangeError(
      `[SaveMigrator] Save schemaVersion (${detectedVersion}) is newer than supported engine schema (${targetVersion})`
    );
  }

  if (rawSave.ext !== undefined && rawSave.ext !== null) {
    const extCheck = validateExtSection(rawSave.ext);
    if (!extCheck.ok) {
      throw new TypeError(`[SaveMigrator] Corrupt save.ext section (${extCheck.reason})`);
    }
  }

  if (detectedVersion === targetVersion && opts.clone === false) {
    return {
      ok: true,
      fromVersion: detectedVersion,
      toVersion: targetVersion,
      migrated: false,
      stepsApplied: [],
      data: rawSave,
    };
  }

  let draft = opts.clone === false ? rawSave : JSON.parse(JSON.stringify(rawSave));
  const stepsApplied = [];
  let cur = detectedVersion;
  while (cur < targetVersion) {
    const step = migrations.get(cur);
    if (!step) {
      throw new Error(`[SaveMigrator] Missing migration step from Schema v${cur} to v${cur + 1}`);
    }
    const next = step.migrate(draft);
    if (isPlainObject(next)) draft = next;
    draft.schemaVersion = cur + 1;
    if (isPlainObject(draft.meta)) draft.meta.schemaVersion = cur + 1;
    stepsApplied.push(`v${cur}->v${cur + 1}`);
    cur += 1;
  }

  return {
    ok: true,
    fromVersion: detectedVersion,
    toVersion: targetVersion,
    migrated: stepsApplied.length > 0,
    stepsApplied,
    data: draft,
  };
}

// =========================================================================
// 2. 受控模块与 Mod 存档扩展命名空间 (Controlled save.ext Protocol)
// =========================================================================
export function registerModuleState(namespace, spec, opts = {}) {
  if (!isValidNamespaceId(namespace)) {
    throw new TypeError(
      `[SaveMigrator] Invalid module state namespace "${String(namespace)}" (expected lowercase [a-z0-9_.] up to 48 chars)`
    );
  }
  if (!isPlainObject(spec)) {
    throw new TypeError(`[SaveMigrator] State spec for "${namespace}" must be an object`);
  }
  if (typeof spec.serialize !== 'function' || typeof spec.hydrate !== 'function') {
    throw new TypeError(`[SaveMigrator] "${namespace}" must define both serialize(game) and hydrate(game, state)`);
  }
  if (moduleStates.has(namespace) && !opts.allowOverride) {
    console.warn(`[SaveMigrator] Duplicate module state namespace "${namespace}" ignored.`);
    return { ok: false, duplicate: true, namespace };
  }
  const version = Number.isInteger(spec.version) && spec.version >= 1 ? spec.version : 1;
  moduleStates.set(namespace, {
    namespace,
    version,
    defaultState: typeof spec.defaultState === 'function' ? spec.defaultState : () => ({}),
    serialize: spec.serialize,
    hydrate: spec.hydrate,
    validate: typeof spec.validate === 'function' ? spec.validate : null,
    migrateNamespace: typeof spec.migrateNamespace === 'function' ? spec.migrateNamespace : null,
    source: typeof opts.source === 'string' && opts.source ? opts.source : 'core',
  });
  return { ok: true, namespace, version };
}

export function unregisterModuleState(namespace) {
  return moduleStates.delete(namespace);
}

export function listModuleStates() {
  return Array.from(moduleStates.keys());
}

export function serializeExtensions(game) {
  const ext = {};
  // 保留玩家曾启用过但当前会话未加载的第三方 Mod 命名空间存档，避免临时关 Mod 丢档
  if (isPlainObject(game?._unclaimedSaveExt)) {
    for (const [ns, rawVal] of Object.entries(game._unclaimedSaveExt)) {
      if (!moduleStates.has(ns) && isValidNamespaceId(ns)) {
        try {
          ext[ns] = sanitizeJsonValue(rawVal);
        } catch (_) {}
      }
    }
  }

  for (const [ns, spec] of moduleStates.entries()) {
    if (Object.keys(ext).length >= MAX_EXT_NAMESPACES) {
      console.warn(`[SaveMigrator] Reached MAX_EXT_NAMESPACES (${MAX_EXT_NAMESPACES}), skipping "${ns}"`);
      break;
    }
    try {
      const rawData = spec.serialize(game);
      if (rawData === undefined) continue;
      ext[ns] = {
        _v: spec.version,
        data: sanitizeJsonValue(rawData),
      };
    } catch (err) {
      console.error(`[SaveMigrator] Failed to serialize ext namespace "${ns}":`, err);
    }
  }

  const check = validateExtSection(ext);
  if (!check.ok) {
    console.error(`[SaveMigrator] Serialized ext failed validation (${check.reason}); returning safe empty ext.`);
    return {};
  }
  return ext;
}

export function hydrateExtensions(game, rawExt) {
  if (!game || typeof game !== 'object') return { ok: false, hydrated: [], unclaimed: [] };
  if (rawExt !== undefined && rawExt !== null) {
    const check = validateExtSection(rawExt);
    if (!check.ok) {
      throw new TypeError(`[SaveMigrator] Invalid save.ext section (${check.reason})`);
    }
  }
  const src = isPlainObject(rawExt) ? rawExt : {};
  const unclaimed = {};
  const hydrated = [];

  for (const [ns, val] of Object.entries(src)) {
    if (!moduleStates.has(ns) && isValidNamespaceId(ns)) {
      unclaimed[ns] = JSON.parse(JSON.stringify(val));
    }
  }
  game._unclaimedSaveExt = unclaimed;

  for (const [ns, spec] of moduleStates.entries()) {
    try {
      const envelope = src[ns];
      let stateData;
      let savedVer = spec.version;
      if (envelope === undefined || envelope === null) {
        stateData = spec.defaultState(game);
      } else if (isPlainObject(envelope) && Object.hasOwn(envelope, 'data') && Number.isInteger(envelope._v)) {
        savedVer = envelope._v;
        stateData = JSON.parse(JSON.stringify(envelope.data));
      } else {
        savedVer = 1;
        stateData = JSON.parse(JSON.stringify(envelope));
      }
      if (savedVer < spec.version && spec.migrateNamespace) {
        stateData = spec.migrateNamespace(stateData, savedVer, spec.version);
      }
      if (spec.validate && !spec.validate(stateData)) {
        console.warn(`[SaveMigrator] Validation failed for ext "${ns}", falling back to defaultState.`);
        stateData = spec.defaultState(game);
      }
      spec.hydrate(game, stateData, { version: savedVer });
      hydrated.push(ns);
    } catch (err) {
      console.error(`[SaveMigrator] Failed to hydrate ext namespace "${ns}", isolating fault:`, err);
      try {
        spec.hydrate(game, spec.defaultState(game), { version: spec.version, fallback: true });
      } catch (_) {}
    }
  }

  return {
    ok: true,
    hydrated,
    unclaimed: Object.keys(unclaimed),
  };
}

// =========================================================================
// 3. 创意工坊 Mod 包注册与纯 JSON 数据包加载骨架 (Mod Pack Loader)
// =========================================================================
function validateModManifest(manifest) {
  if (!isPlainObject(manifest)) {
    throw new TypeError('[ModLoader] Mod manifest must be a plain object');
  }
  const id = typeof manifest.id === 'string' ? manifest.id.trim() : '';
  if (!MOD_ID_RE.test(id) || FORBIDDEN_KEYS.has(id)) {
    throw new TypeError(`[ModLoader] Invalid mod id "${id}" (expected lowercase [a-z0-9_.-] up to 48 chars)`);
  }
  const name = typeof manifest.name === 'string' && manifest.name.trim() ? manifest.name.trim() : id;
  const version = typeof manifest.version === 'string' && manifest.version.trim() ? manifest.version.trim() : '1.0.0';
  return {
    id,
    name,
    version,
    author: typeof manifest.author === 'string' ? manifest.author.trim() : 'Community',
    description: typeof manifest.description === 'string' ? manifest.description.trim() : '',
  };
}

export function createScopedModApi(modManifest, opts = {}) {
  const source = `mod:${modManifest.id}`;
  const allowOverride = opts.allowOverride !== false;
  const modOpts = { source, allowOverride };
  const nsPrefix = `mod.${modManifest.id.replace(/[^a-z0-9_]/g, '_')}`;

  return Object.freeze({
    modId: modManifest.id,
    source,
    registerBuildingBehavior: (id, spec) => CoreRegistry.registerBuildingBehavior(id, spec, modOpts),
    registerItemEffect: (id, spec) => CoreRegistry.registerItemEffect(id, spec, modOpts),
    registerBuff: (id, spec) => CoreRegistry.registerBuff(id, spec, modOpts),
    registerIncident: (id, spec) => CoreRegistry.registerIncident(id, spec, modOpts),
    registerCombatAnim: (id, spec) => CoreRegistry.registerCombatAnim(id, spec, modOpts),
    registerAppearanceOption: (layer, entry) => CoreRegistry.registerAppearanceOption(layer, entry, modOpts),
    registerXenotype: (id, spec) => CoreRegistry.registerXenotype(id, spec, modOpts),
    registerModuleState: (subKey, spec) => {
      const cleanSub = String(subKey || 'state').replace(/[^a-z0-9_]/g, '_');
      const fullNs = `${nsPrefix}.${cleanSub}`.slice(0, 48);
      return registerModuleState(fullNs, spec, modOpts);
    },
  });
}

export function registerModPack(manifest, setupFn, opts = {}) {
  const normalized = validateModManifest(manifest);
  if (typeof setupFn !== 'function') {
    throw new TypeError(`[ModLoader] Mod "${normalized.id}" setupFn must be a function`);
  }
  const api = createScopedModApi(normalized, opts);
  setupFn(api);
  const record = Object.freeze({
    ...normalized,
    kind: 'script',
    loadedAtMs: Date.now(),
  });
  loadedMods.set(normalized.id, record);
  return { ok: true, mod: record };
}

/**
 * 零 eval 纯 JSON 声明式 Mod 数据包加载器（面向未来 Steam 创意工坊纯数据包 Mod）：
 * 支持声明 buffs、itemEffects(赋予 Buff / 回复气血灵力修为)、xenotypes、appearanceOptions 与简易物资奖励型 incidents
 */
export function loadDeclarativeModPack(packJson, opts = {}) {
  const pack = typeof packJson === 'string' ? JSON.parse(packJson) : packJson;
  const normalized = validateModManifest(pack);
  const api = createScopedModApi(normalized, opts);
  const counts = { buffs: 0, items: 0, xenotypes: 0, appearance: 0, incidents: 0 };

  if (Array.isArray(pack.buffs)) {
    for (const b of pack.buffs) {
      if (!isPlainObject(b) || typeof b.id !== 'string') continue;
      api.registerBuff(b.id, {
        name: b.name || b.id,
        category: b.category || 'buff',
        maxStacks: b.maxStacks ?? 1,
        defaultDuration: b.duration ?? b.defaultDuration ?? 20,
        modifiers: isPlainObject(b.modifiers) ? b.modifiers : {},
      });
      counts.buffs += 1;
    }
  }

  if (Array.isArray(pack.itemEffects)) {
    for (const it of pack.itemEffects) {
      if (!isPlainObject(it) || typeof it.id !== 'string') continue;
      const healHp = Number(it.healHp) || 0;
      const restoreQi = Number(it.restoreQi) || 0;
      const grantCult = Number(it.grantCult) || 0;
      const grantBuffId = typeof it.applyBuff === 'string' ? it.applyBuff : null;
      const grantBuffDur = Number(it.buffDuration) || undefined;
      const toastText = typeof it.toast === 'string' ? it.toast : null;
      api.registerItemEffect(it.id, {
        usable: true,
        consumeOnUse: it.consumeOnUse !== false,
        onUse: (game) => {
          const p = game?.player;
          if (p) {
            if (healHp > 0) p.hp = Math.min(p.maxHp || 100, (p.hp || 0) + healHp);
            if (restoreQi > 0) p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + restoreQi);
            if (grantCult > 0) p.cult = (p.cult || 0) + grantCult;
            if (grantBuffId) {
              CoreRegistry.applyEntityBuff(game, p, grantBuffId, { duration: grantBuffDur });
            }
          }
          if (toastText) game?.toast?.(toastText, 'good');
          return { ok: true };
        },
      });
      counts.items += 1;
    }
  }

  if (Array.isArray(pack.xenotypes)) {
    for (const x of pack.xenotypes) {
      if (!isPlainObject(x) || typeof x.id !== 'string') continue;
      api.registerXenotype(x.id, x);
      counts.xenotypes += 1;
    }
  }

  if (isPlainObject(pack.appearanceOptions)) {
    for (const [layer, entries] of Object.entries(pack.appearanceOptions)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!isPlainObject(entry) || typeof entry.id !== 'string') continue;
        api.registerAppearanceOption(layer, entry);
        counts.appearance += 1;
      }
    }
  }

  if (Array.isArray(pack.incidents)) {
    for (const inc of pack.incidents) {
      if (!isPlainObject(inc) || typeof inc.id !== 'string' || typeof inc.name !== 'string') continue;
      const rewards = isPlainObject(inc.grantItems) ? { ...inc.grantItems } : {};
      const msg = typeof inc.text === 'string' && inc.text ? inc.text : `奇遇【${inc.name}】降临！`;
      api.registerIncident(inc.id, {
        name: inc.name,
        category: inc.category || 'mod_encounter',
        tone: inc.tone || 'good',
        baseWeight: inc.baseWeight ?? 1,
        minDay: inc.minDay ?? 1,
        minWealth: inc.minWealth ?? 0,
        execute: (game) => {
          for (const [itemId, qty] of Object.entries(rewards)) {
            const n = Math.floor(Number(qty) || 0);
            if (n > 0) {
              if (typeof game?.addItem === 'function') game.addItem(itemId, n);
              else if (game?.inv) game.inv[itemId] = (game.inv[itemId] || 0) + n;
            }
          }
          return { ok: true, text: msg };
        },
      });
      counts.incidents += 1;
    }
  }

  const record = Object.freeze({
    ...normalized,
    kind: 'declarative_json',
    counts: Object.freeze(counts),
    loadedAtMs: Date.now(),
  });
  loadedMods.set(normalized.id, record);
  return { ok: true, mod: record };
}

export function listLoadedMods() {
  return Array.from(loadedMods.values());
}
