// 灵枢纪元：万象宗门 — 统一声明式注册表底座 (Core Registry Layer)
// 职责：
//   1. 零 DOM 强耦合、带严格字段校验与重复 ID 告警（支持 Steam 创意工坊 Mod 显式覆盖溯源）
//   2. 统一收口五大上层扩展域，彻底告别往 game.js / entities.js / renderer.js / colonyHud.js 硬塞长串 if-else：
//      - 建筑与机器行为钩子 (registerBuildingBehavior: onPlaced / onRemoved / onTick / getInteractPrompt / onInteract / renderOverlay / getInspectorInfo)
//      - 物品消耗效果与状态 Buff 钩子 (registerItemEffect / registerBuff + 实体 Buff 叠加、计时与属性修饰器聚合)
//      - 天道叙事者动态事件与奇遇钩子 (registerIncident)
//      - 战斗打击/受击动作表现桥接 (registerCombatAnim -> 衔接 arsenalCatalog.js 并兼容外部 combatAnim 扩展模块)
//      - 人物模块化外形与灵裔特征 Schema 桥接 (registerAppearanceOption / registerXenotype -> 衔接 characterAppearance.js & portraits.js)

import { emitGameEvent, STANDARD_GAME_EVENTS } from './eventBus.js';

const SAFE_ID_RE = /^[a-zA-Z0-9_.:-]{1,64}$/;
const FORBIDDEN_IDS = new Set(['__proto__', 'prototype', 'constructor', 'toString', 'valueOf', 'toJSON']);
const MAX_WARNINGS = 80;

const APPEARANCE_LAYERS = new Set([
  'bodyType',
  'faceShape',
  'skinTone',
  'hairStyle',
  'hairColor',
  'eyebrow',
  'eyeShape',
  'eyeColor',
  'facialMark',
  'outfit',
  'portrait',
]);

const registries = {
  buildingBehavior: new Map(),
  itemEffect: new Map(),
  buff: new Map(),
  incident: new Map(),
  combatAnim: new Map(),
  xenotype: new Map(),
  appearance: new Map(Array.from(APPEARANCE_LAYERS, (k) => [k, new Map()])),
  netCommand: new Map(),
  syncChannel: new Map(),
  devPreset: new Map(),
  devAction: new Map(),
  devOverlay: new Map(),
};

const warnings = [];
let customWarnHandler = null;
let incidentOrderSeq = 0;
let devPresetSeq = 0;
let devActionSeq = 0;
let devOverlaySeq = 0;
let netTransportAdapter = null;

export function setNetTransportAdapter(adapter) {
  if (adapter !== null && adapter !== undefined && (typeof adapter !== 'object' || Array.isArray(adapter))) {
    throw new TypeError('[CoreRegistry:netTransport] Transport adapter must be a plain object or null');
  }
  netTransportAdapter = adapter || null;
  return netTransportAdapter;
}

export function getNetTransportAdapter() {
  return netTransportAdapter;
}

function emitWarning(domain, id, message) {
  const entry = {
    domain,
    id: String(id ?? ''),
    message,
    timestampMs: Date.now(),
  };
  warnings.push(entry);
  if (warnings.length > MAX_WARNINGS) warnings.shift();
  if (customWarnHandler) {
    try {
      customWarnHandler(entry);
    } catch (_) {}
  } else {
    console.warn(`[CoreRegistry:${domain}] ${message}`);
  }
}

export function setRegistryWarningHandler(fn) {
  customWarnHandler = typeof fn === 'function' ? fn : null;
}

export function getRegistryWarnings() {
  return warnings.slice();
}

export function clearRegistryWarnings() {
  warnings.length = 0;
}

function assertValidId(domain, id) {
  if (typeof id !== 'string' || !SAFE_ID_RE.test(id) || FORBIDDEN_IDS.has(id)) {
    throw new TypeError(`[CoreRegistry:${domain}] Invalid registry ID "${String(id)}"`);
  }
  return id;
}

function assertPlainSpec(domain, id, spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new TypeError(`[CoreRegistry:${domain}] Spec for "${id}" must be a plain object`);
  }
}

function assertOptionalFn(domain, id, fieldName, val) {
  if (val !== undefined && val !== null && typeof val !== 'function') {
    throw new TypeError(`[CoreRegistry:${domain}] Field "${fieldName}" on "${id}" must be a function`);
  }
}

function parseOrder(val, fallback = 1000) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function commitRegistration(map, domain, id, normalized, opts = {}) {
  const source = typeof opts?.source === 'string' && opts.source ? opts.source : (normalized.source || 'core');
  const existing = map.get(id);
  if (existing) {
    if (!opts?.allowOverride) {
      emitWarning(
        domain,
        id,
        `Duplicate ID "${id}" from "${source}" ignored (already registered by "${existing.source}"). Pass { allowOverride: true } for Mod overrides.`
      );
      return { ok: false, duplicate: true, id, existing };
    }
    emitWarning(
      domain,
      id,
      `ID "${id}" overridden by "${source}" (previously "${existing.source}").`
    );
  }
  const record = Object.freeze({
    ...normalized,
    id,
    source,
    overrodeSource: existing ? existing.source : null,
  });
  map.set(id, record);
  return { ok: true, duplicate: Boolean(existing), overridden: Boolean(existing), id, record };
}

export function unregisterEntry(domain, id) {
  if (domain === 'appearance') return false;
  const map = registries[domain];
  if (!map) return false;
  return map.delete(id);
}

// =========================================================================
// 1. 建筑 / 机器行为钩子 (Building Behavior Registry)
// =========================================================================
const BUILDING_HOOK_FIELDS = [
  'onPlaced',
  'onRemoved',
  'onTick',
  'getInteractPrompt',
  'onInteract',
  'renderOverlay',
  'getInspectorInfo',
];

export function registerBuildingBehavior(id, spec, opts = {}) {
  assertValidId('buildingBehavior', id);
  assertPlainSpec('buildingBehavior', id, spec);
  let hasAnyHook = false;
  for (const field of BUILDING_HOOK_FIELDS) {
    assertOptionalFn('buildingBehavior', id, field, spec[field]);
    if (typeof spec[field] === 'function') hasAnyHook = true;
  }
  if (!hasAnyHook) {
    throw new TypeError(
      `[CoreRegistry:buildingBehavior] "${id}" must provide at least one hook (${BUILDING_HOOK_FIELDS.join(', ')})`
    );
  }
  return commitRegistration(
    registries.buildingBehavior,
    'buildingBehavior',
    id,
    {
      onPlaced: spec.onPlaced || null,
      onRemoved: spec.onRemoved || null,
      onTick: spec.onTick || null,
      getInteractPrompt: spec.getInteractPrompt || null,
      onInteract: spec.onInteract || null,
      renderOverlay: spec.renderOverlay || null,
      getInspectorInfo: spec.getInspectorInfo || null,
      interactPriority: Number.isFinite(Number(spec.interactPriority)) ? Number(spec.interactPriority) : 1.9,
      interactVariant: typeof spec.interactVariant === 'string' ? spec.interactVariant : null,
      source: spec.source || null,
    },
    opts
  );
}

export function getBuildingBehavior(id) {
  return registries.buildingBehavior.get(id) || null;
}

export function hasBuildingBehavior(id) {
  return registries.buildingBehavior.has(id);
}

export function listBuildingBehaviors() {
  return Array.from(registries.buildingBehavior.values());
}

export function notifyBuildingPlaced(game, ctx) {
  const beh = registries.buildingBehavior.get(ctx?.buildingId);
  if (!beh?.onPlaced) return;
  try {
    beh.onPlaced(game, ctx);
  } catch (err) {
    console.error(`[CoreRegistry:buildingBehavior] onPlaced error for "${ctx.buildingId}":`, err);
  }
}

export function notifyBuildingRemoved(game, ctx) {
  const beh = registries.buildingBehavior.get(ctx?.buildingId);
  if (!beh?.onRemoved) return;
  try {
    beh.onRemoved(game, ctx);
  } catch (err) {
    console.error(`[CoreRegistry:buildingBehavior] onRemoved error for "${ctx.buildingId}":`, err);
  }
}

export function tickBuildingBehavior(game, world, tile, building, dt, power = null) {
  if (!building || building.blueprint || building.hostile) return false;
  const beh = registries.buildingBehavior.get(building.id);
  if (!beh?.onTick) return false;
  try {
    beh.onTick(game, {
      world,
      tile,
      building,
      tx: tile?.x ?? 0,
      ty: tile?.y ?? 0,
      dt,
      power: power || game?.power || null,
    });
    return true;
  } catch (err) {
    console.error(`[CoreRegistry:buildingBehavior] onTick error for "${building.id}":`, err);
    return false;
  }
}

export function getRegisteredBuildingInteractPrompt(game, tile, tx, ty, world) {
  const b = tile?.building;
  if (!b || b.blueprint || b.hostile) return null;
  const beh = registries.buildingBehavior.get(b.id);
  if (!beh || (!beh.onInteract && !beh.getInteractPrompt)) return null;
  try {
    const ctx = { world, tile, building: b, tx, ty };
    const custom = beh.getInteractPrompt ? beh.getInteractPrompt(game, ctx) : null;
    if (custom === false) return null;
    if (typeof custom === 'string' && custom.trim()) {
      return {
        kind: 'registered_building',
        buildingId: b.id,
        key: 'F',
        label: custom.trim(),
        target: tile,
        tx,
        ty,
        prio: beh.interactPriority,
        ...(beh.interactVariant ? { variant: beh.interactVariant } : {}),
      };
    }
    if (custom && typeof custom === 'object' && typeof custom.label === 'string' && custom.label.trim()) {
      return {
        kind: 'registered_building',
        buildingId: b.id,
        key: custom.key || 'F',
        label: custom.label.trim(),
        target: tile,
        tx,
        ty,
        prio: Number.isFinite(Number(custom.prio)) ? Number(custom.prio) : beh.interactPriority,
        ...(custom.variant || beh.interactVariant ? { variant: custom.variant || beh.interactVariant } : {}),
      };
    }
  } catch (err) {
    console.error(`[CoreRegistry:buildingBehavior] getInteractPrompt error for "${b.id}":`, err);
  }
  return null;
}

export function triggerRegisteredBuildingInteract(game, tile, tx, ty, world) {
  const b = tile?.building;
  if (!b || b.blueprint || b.hostile) return false;
  const beh = registries.buildingBehavior.get(b.id);
  if (!beh?.onInteract) return false;
  try {
    const res = beh.onInteract(game, { world, tile, building: b, tx, ty });
    return res !== false;
  } catch (err) {
    console.error(`[CoreRegistry:buildingBehavior] onInteract error for "${b.id}":`, err);
    return false;
  }
}

export function renderRegisteredBuildingOverlay(ctx2d, game, renderCtx) {
  const b = renderCtx?.building;
  if (!ctx2d || !b || b.blueprint) return false;
  const beh = registries.buildingBehavior.get(b.id);
  if (!beh?.renderOverlay) return false;
  ctx2d.save();
  try {
    beh.renderOverlay(ctx2d, game, renderCtx);
    return true;
  } catch (err) {
    console.error(`[CoreRegistry:buildingBehavior] renderOverlay error for "${b.id}":`, err);
    return false;
  } finally {
    ctx2d.restore();
  }
}

export function getRegisteredBuildingInspectorInfo(game, building, sel) {
  if (!building) return null;
  const beh = registries.buildingBehavior.get(building.id);
  if (!beh?.getInspectorInfo) return null;
  try {
    const info = beh.getInspectorInfo(game, building, sel);
    return info && typeof info === 'object' ? info : null;
  } catch (err) {
    console.error(`[CoreRegistry:buildingBehavior] getInspectorInfo error for "${building.id}":`, err);
    return null;
  }
}

// =========================================================================
// 2. 物品效果与状态 Buff 钩子 (Item Effect & Buff Registry)
// =========================================================================
export function registerItemEffect(id, spec, opts = {}) {
  assertValidId('itemEffect', id);
  assertPlainSpec('itemEffect', id, spec);
  if (typeof spec.onUse !== 'function') {
    throw new TypeError(`[CoreRegistry:itemEffect] "${id}" must provide an onUse(game, ctx) function`);
  }
  assertOptionalFn('itemEffect', id, 'canUse', spec.canUse);
  assertOptionalFn('itemEffect', id, 'getTooltip', spec.getTooltip);
  return commitRegistration(
    registries.itemEffect,
    'itemEffect',
    id,
    {
      usable: spec.usable !== false,
      consumeOnUse: spec.consumeOnUse !== false,
      canUse: spec.canUse || null,
      onUse: spec.onUse,
      getTooltip: spec.getTooltip || null,
      source: spec.source || null,
    },
    opts
  );
}

export function getItemEffect(id) {
  return registries.itemEffect.get(id) || null;
}

export function isRegisteredUsableItem(id) {
  const eff = registries.itemEffect.get(id);
  return Boolean(eff && eff.usable);
}

export function triggerRegisteredItemUse(game, id, ctx = {}) {
  const eff = registries.itemEffect.get(id);
  if (!eff || !eff.usable) return { handled: false, ok: false };
  const stock = Math.floor(Number(game?.inv?.[id]) || 0);
  if (eff.consumeOnUse && stock < 1) {
    return { handled: true, ok: false, reason: 'insufficient_stock' };
  }
  if (eff.canUse) {
    try {
      const check = eff.canUse(game, { itemId: id, ...ctx });
      if (check === false || (check && typeof check === 'object' && check.ok === false)) {
        return {
          handled: true,
          ok: false,
          reason: (check && check.reason) || 'cannot_use',
          message: (check && check.message) || null,
        };
      }
    } catch (err) {
      console.error(`[CoreRegistry:itemEffect] canUse error for "${id}":`, err);
      return { handled: true, ok: false, reason: 'hook_error' };
    }
  }
  if (eff.consumeOnUse && game?.inv) {
    game.inv[id] = Math.max(0, stock - 1);
  }
  try {
    const res = eff.onUse(game, { itemId: id, ...ctx });
    if (res === false || (res && typeof res === 'object' && res.ok === false)) {
      if (eff.consumeOnUse && game?.inv) game.inv[id] = (game.inv[id] || 0) + 1;
      return { handled: true, ok: false, reason: (res && res.reason) || 'aborted' };
    }
    emitGameEvent(game, STANDARD_GAME_EVENTS.ITEM_USED, {
      itemId: id,
      consumed: eff.consumeOnUse,
      result: res || { ok: true },
    });
    return { handled: true, ok: true, result: res };
  } catch (err) {
    if (eff.consumeOnUse && game?.inv) game.inv[id] = (game.inv[id] || 0) + 1;
    console.error(`[CoreRegistry:itemEffect] onUse error for "${id}":`, err);
    return { handled: true, ok: false, reason: 'hook_error' };
  }
}

export function registerBuff(id, spec, opts = {}) {
  assertValidId('buff', id);
  assertPlainSpec('buff', id, spec);
  if (typeof spec.name !== 'string' || !spec.name.trim()) {
    throw new TypeError(`[CoreRegistry:buff] "${id}" requires a non-empty string "name"`);
  }
  assertOptionalFn('buff', id, 'onApply', spec.onApply);
  assertOptionalFn('buff', id, 'onTick', spec.onTick);
  assertOptionalFn('buff', id, 'onExpire', spec.onExpire);
  assertOptionalFn('buff', id, 'getStatModifiers', spec.getStatModifiers);

  const staticMods = spec.modifiers && typeof spec.modifiers === 'object' && !Array.isArray(spec.modifiers)
    ? Object.freeze({ ...spec.modifiers })
    : null;

  return commitRegistration(
    registries.buff,
    'buff',
    id,
    {
      name: spec.name.trim(),
      category: typeof spec.category === 'string' ? spec.category : 'buff',
      maxStacks: Math.max(1, Math.min(99, Math.floor(Number(spec.maxStacks) || 1))),
      defaultDuration: Math.max(0.1, Number.isFinite(Number(spec.defaultDuration)) ? Number(spec.defaultDuration) : 15),
      refreshDuration: spec.refreshDuration !== false,
      staticMods,
      onApply: spec.onApply || null,
      onTick: spec.onTick || null,
      onExpire: spec.onExpire || null,
      getStatModifiers: spec.getStatModifiers || null,
      source: spec.source || null,
    },
    opts
  );
}

export function getBuff(id) {
  return registries.buff.get(id) || null;
}

export function listBuffs() {
  return Array.from(registries.buff.values());
}

export function applyEntityBuff(game, entity, buffId, opts = {}) {
  if (!entity || typeof entity !== 'object') return { ok: false, reason: 'invalid_entity' };
  const def = registries.buff.get(buffId);
  if (!def) return { ok: false, reason: 'unknown_buff' };
  if (!Array.isArray(entity.activeBuffs)) entity.activeBuffs = [];

  const dur = Number.isFinite(Number(opts.duration)) && Number(opts.duration) > 0
    ? Number(opts.duration)
    : def.defaultDuration;
  const addStacks = Math.max(1, Math.floor(Number(opts.stacks) || 1));

  let inst = entity.activeBuffs.find((b) => b && b.id === buffId);
  if (inst) {
    inst.stacks = Math.min(def.maxStacks, (inst.stacks || 1) + addStacks);
    if (def.refreshDuration || opts.refresh !== false) {
      inst.remaining = Math.max(inst.remaining || 0, dur);
      inst.duration = Math.max(inst.duration || dur, dur);
    }
    if (opts.data && typeof opts.data === 'object') {
      inst.data = { ...(inst.data || {}), ...opts.data };
    }
  } else {
    inst = {
      id: buffId,
      stacks: Math.min(def.maxStacks, addStacks),
      remaining: dur,
      duration: dur,
      data: (opts.data && typeof opts.data === 'object' && !Array.isArray(opts.data)) ? { ...opts.data } : {},
    };
    entity.activeBuffs.push(inst);
  }

  if (def.onApply) {
    try {
      def.onApply(game, entity, inst, def);
    } catch (err) {
      console.error(`[CoreRegistry:buff] onApply error for "${buffId}":`, err);
    }
  }
  emitGameEvent(game, STANDARD_GAME_EVENTS.BUFF_APPLIED, {
    entity,
    buffId,
    name: def.name,
    stacks: inst.stacks,
    remaining: inst.remaining,
  });
  return { ok: true, instance: inst, def };
}

export function removeEntityBuff(game, entity, buffId, reason = 'removed') {
  if (!entity || !Array.isArray(entity.activeBuffs)) return false;
  const idx = entity.activeBuffs.findIndex((b) => b && b.id === buffId);
  if (idx === -1) return false;
  const [inst] = entity.activeBuffs.splice(idx, 1);
  const def = registries.buff.get(buffId);
  if (def?.onExpire) {
    try {
      def.onExpire(game, entity, inst, def);
    } catch (err) {
      console.error(`[CoreRegistry:buff] onExpire error for "${buffId}":`, err);
    }
  }
  emitGameEvent(game, STANDARD_GAME_EVENTS.BUFF_EXPIRED, {
    entity,
    buffId,
    reason,
  });
  return true;
}

export function hasEntityBuff(entity, buffId) {
  return Boolean(entity && Array.isArray(entity.activeBuffs) && entity.activeBuffs.some((b) => b && b.id === buffId && b.remaining > 0));
}

export function tickEntityBuffs(game, entity, dt) {
  if (!entity || !Array.isArray(entity.activeBuffs) || entity.activeBuffs.length === 0) return;
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  if (step <= 0) return;
  for (let i = entity.activeBuffs.length - 1; i >= 0; i--) {
    const inst = entity.activeBuffs[i];
    if (!inst || typeof inst.id !== 'string') {
      entity.activeBuffs.splice(i, 1);
      continue;
    }
    const def = registries.buff.get(inst.id);
    inst.remaining = (Number(inst.remaining) || 0) - step;
    if (def?.onTick && inst.remaining > 0) {
      try {
        def.onTick(game, entity, inst, step, def);
      } catch (err) {
        console.error(`[CoreRegistry:buff] onTick error for "${inst.id}":`, err);
      }
    }
    if (inst.remaining <= 0) {
      entity.activeBuffs.splice(i, 1);
      if (def?.onExpire) {
        try {
          def.onExpire(game, entity, inst, def);
        } catch (err) {
          console.error(`[CoreRegistry:buff] onExpire error for "${inst.id}":`, err);
        }
      }
      emitGameEvent(game, STANDARD_GAME_EVENTS.BUFF_EXPIRED, {
        entity,
        buffId: inst.id,
        reason: 'expired',
      });
    }
  }
}

const NEUTRAL_BUFF_MODS = Object.freeze({
  dmgMult: 1,
  dmgBonus: 0,
  defMult: 1,
  defBonus: 0,
  speedMult: 1,
  atkSpeedMult: 1,
  critBonus: 0,
  critMultBonus: 0,
  maxHpBonus: 0,
  maxQiBonus: 0,
  qiRegenBonus: 0,
  workSpeedMult: 1,
});

export function getEntityBuffModifiers(game, entity) {
  if (!entity || !Array.isArray(entity.activeBuffs) || entity.activeBuffs.length === 0) {
    return NEUTRAL_BUFF_MODS;
  }
  const acc = { ...NEUTRAL_BUFF_MODS };
  for (const inst of entity.activeBuffs) {
    if (!inst || !(inst.remaining > 0)) continue;
    const def = registries.buff.get(inst.id);
    if (!def) continue;
    const stacks = Math.max(1, Math.floor(Number(inst.stacks) || 1));
    let m = def.staticMods;
    if (def.getStatModifiers) {
      try {
        m = def.getStatModifiers(game, entity, inst, def) || m;
      } catch (err) {
        console.error(`[CoreRegistry:buff] getStatModifiers error for "${inst.id}":`, err);
      }
    }
    if (!m || typeof m !== 'object') continue;
    const scaleMult = (val) => {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0) return 1;
      return Math.max(0.1, 1 + (n - 1) * stacks);
    };
    const scaleAdd = (val) => {
      const n = Number(val);
      return Number.isFinite(n) ? n * stacks : 0;
    };
    if (m.dmgMult !== undefined) acc.dmgMult *= scaleMult(m.dmgMult);
    if (m.defMult !== undefined) acc.defMult *= scaleMult(m.defMult);
    if (m.speedMult !== undefined) acc.speedMult *= scaleMult(m.speedMult);
    if (m.atkSpeedMult !== undefined) acc.atkSpeedMult *= scaleMult(m.atkSpeedMult);
    if (m.workSpeedMult !== undefined) acc.workSpeedMult *= scaleMult(m.workSpeedMult);
    if (m.dmgBonus !== undefined) acc.dmgBonus += scaleAdd(m.dmgBonus);
    if (m.defBonus !== undefined) acc.defBonus += scaleAdd(m.defBonus);
    if (m.critBonus !== undefined) acc.critBonus += scaleAdd(m.critBonus);
    if (m.critMultBonus !== undefined) acc.critMultBonus += scaleAdd(m.critMultBonus);
    if (m.maxHpBonus !== undefined) acc.maxHpBonus += Math.round(scaleAdd(m.maxHpBonus));
    if (m.maxQiBonus !== undefined) acc.maxQiBonus += Math.round(scaleAdd(m.maxQiBonus));
    if (m.qiRegenBonus !== undefined) acc.qiRegenBonus += scaleAdd(m.qiRegenBonus);
  }
  return acc;
}

// =========================================================================
// 3. 天道叙事者动态事件与奇遇钩子 (Storyteller Incident Registry)
// =========================================================================
export function registerIncident(id, spec, opts = {}) {
  assertValidId('incident', id);
  assertPlainSpec('incident', id, spec);
  if (typeof spec.name !== 'string' || !spec.name.trim()) {
    throw new TypeError(`[CoreRegistry:incident] "${id}" requires a non-empty string "name"`);
  }
  if (typeof spec.execute !== 'function') {
    throw new TypeError(`[CoreRegistry:incident] "${id}" requires an execute(game, ctx) function`);
  }
  assertOptionalFn('incident', id, 'canFire', spec.canFire);
  return commitRegistration(
    registries.incident,
    'incident',
    id,
    {
      name: spec.name.trim(),
      category: typeof spec.category === 'string' ? spec.category : 'general',
      tone: spec.tone === 'warn' || spec.tone === 'danger' || spec.tone === 'info' ? spec.tone : 'good',
      baseWeight: Math.max(0, Number.isFinite(Number(spec.baseWeight)) ? Number(spec.baseWeight) : 1),
      minDay: Math.max(1, Math.floor(Number(spec.minDay) || 1)),
      minWealth: Math.max(0, Number(spec.minWealth) || 0),
      canFire: spec.canFire || null,
      execute: spec.execute,
      order: Number.isFinite(Number(spec.order)) ? Number(spec.order) : ++incidentOrderSeq,
      source: spec.source || null,
    },
    opts
  );
}

export function getIncident(id) {
  return registries.incident.get(id) || null;
}

export function listIncidents(filter = null) {
  const all = Array.from(registries.incident.values()).sort((a, b) => a.order - b.order);
  if (!filter || typeof filter !== 'object') return all;
  return all.filter((inc) => {
    if (filter.category && inc.category !== filter.category) return false;
    if (filter.source && inc.source !== filter.source) return false;
    return true;
  });
}

export function executeRegisteredIncident(game, forcedId = null, ctx = {}) {
  const day = Math.max(1, Math.floor(Number(game?.day) || 1));
  const wealthTotal = Number(ctx.wealthTotal ?? game?.stats?.colonySim?.wealth?.total ?? 100) || 0;

  let target = null;
  if (forcedId) {
    target = registries.incident.get(forcedId) || null;
    if (!target) {
      return { ok: false, reason: 'unknown_incident', id: forcedId };
    }
  } else {
    const eligible = listIncidents().filter((inc) => {
      if (inc.baseWeight <= 0) return false;
      if (day < inc.minDay || wealthTotal < inc.minWealth) return false;
      if (inc.canFire) {
        try {
          if (!inc.canFire(game, { day, wealthTotal, ...ctx })) return false;
        } catch (err) {
          console.error(`[CoreRegistry:incident] canFire error for "${inc.id}":`, err);
          return false;
        }
      }
      return true;
    });
    if (eligible.length === 0) return { ok: false, reason: 'no_eligible_incidents' };
    if (typeof ctx.selector === 'function') {
      target = ctx.selector(eligible, { day, wealthTotal }) || eligible[0];
    } else {
      const idx = Math.floor((day * 7 + Math.max(0, Math.floor(wealthTotal))) % eligible.length);
      target = eligible[idx];
    }
  }

  try {
    const out = target.execute(game, { day, wealthTotal, incident: target, ...ctx }) || {};
    const text = typeof out.text === 'string' && out.text ? out.text : `天道奇遇【${target.name}】降临！`;
    const tone = out.tone || target.tone || 'good';
    const result = { ...out, ok: out.ok !== false, id: target.id, name: target.name, text, tone };
    if (result.ok) {
      emitGameEvent(game, STANDARD_GAME_EVENTS.INCIDENT_TRIGGERED, {
        id: target.id,
        name: target.name,
        category: target.category,
        tone,
        text,
        day,
      });
    }
    return result;
  } catch (err) {
    console.error(`[CoreRegistry:incident] execute error for "${target.id}":`, err);
    return { ok: false, reason: 'execute_error', id: target.id };
  }
}

// =========================================================================
// 4. 战斗动作/受击表现注册表桥接 (Combat Animation Bridge)
//    同时衔接现有 arsenalCatalog.js 武器招式模式，并支持未来/并行分支 combatAnim 模块接入
// =========================================================================
export function registerCombatAnim(id, spec, opts = {}) {
  assertValidId('combatAnim', id);
  assertPlainSpec('combatAnim', id, spec);
  assertOptionalFn('combatAnim', id, 'onTrigger', spec.onTrigger);
  assertOptionalFn('combatAnim', id, 'render', spec.render);
  return commitRegistration(
    registries.combatAnim,
    'combatAnim',
    id,
    {
      kind: typeof spec.kind === 'string' ? spec.kind : 'strike',
      pattern: typeof spec.pattern === 'string' ? spec.pattern : id,
      duration: Math.max(0.04, Number(spec.duration) || 0.24),
      hitstop: Math.max(0, Number(spec.hitstop) || 0),
      shake: Math.max(0, Number(spec.shake) || 0),
      color: typeof spec.color === 'string' ? spec.color : '#fde047',
      sound: typeof spec.sound === 'string' ? spec.sound : null,
      weaponId: typeof spec.weaponId === 'string' ? spec.weaponId : null,
      onTrigger: spec.onTrigger || null,
      render: spec.render || null,
      source: spec.source || null,
    },
    opts
  );
}

export function getCombatAnim(id) {
  return registries.combatAnim.get(id) || null;
}

export function listCombatAnims() {
  return Array.from(registries.combatAnim.values());
}

export function bindArsenalCombatAnims(arsenalWeapons, opts = {}) {
  if (!arsenalWeapons || typeof arsenalWeapons !== 'object') return 0;
  let count = 0;
  for (const [wid, w] of Object.entries(arsenalWeapons)) {
    if (!w || typeof w !== 'object') continue;
    const animId = `weapon:${wid}`;
    if (registries.combatAnim.has(animId) && !opts.allowOverride) continue;
    registerCombatAnim(
      animId,
      {
        kind: w.type === 'melee' ? 'melee_strike' : (w.type === 'magic' ? 'spell_cast' : 'ranged_fire'),
        pattern: w.pattern || 'standard',
        duration: Math.min(0.65, Math.max(0.12, Number(w.cd) * 0.65 || 0.22)),
        shake: w.splash ? 4.5 : (w.type === 'melee' ? 2.0 : 1.2),
        weaponId: wid,
        source: 'arsenalCatalog',
      },
      { allowOverride: Boolean(opts.allowOverride), source: 'arsenalCatalog' }
    );
    count += 1;
  }
  return count;
}

export function bindCombatAnimModule(combatAnimMod, opts = {}) {
  if (!combatAnimMod || typeof combatAnimMod !== 'object') return 0;
  const defs = combatAnimMod.COMBAT_ANIMS || combatAnimMod.combatAnims || combatAnimMod.default || null;
  let count = 0;
  if (defs && typeof defs === 'object' && !Array.isArray(defs)) {
    for (const [id, spec] of Object.entries(defs)) {
      if (spec && typeof spec === 'object') {
        const res = registerCombatAnim(id, spec, { allowOverride: true, source: opts.source || 'combatAnim' });
        if (res.ok) count += 1;
      }
    }
  }
  if (typeof combatAnimMod.registerIntoCoreRegistry === 'function') {
    combatAnimMod.registerIntoCoreRegistry({ registerCombatAnim, getCombatAnim });
  }
  return count;
}

// =========================================================================
// 5. 模块化人物外形 Schema 与灵裔谱系注册桥接 (Appearance & Xenotype Bridge)
//    衔接 characterAppearance.js (千人千面纸娃娃) 与 portraits.js (高清立绘)
// =========================================================================
export function registerAppearanceOption(layer, entry, opts = {}) {
  if (!APPEARANCE_LAYERS.has(layer)) {
    throw new TypeError(
      `[CoreRegistry:appearance] Unknown appearance layer "${String(layer)}" (valid: ${Array.from(APPEARANCE_LAYERS).join(', ')})`
    );
  }
  assertPlainSpec(`appearance:${layer}`, entry?.id, entry);
  assertValidId(`appearance:${layer}`, entry.id);
  const bucket = registries.appearance.get(layer);
  return commitRegistration(
    bucket,
    `appearance:${layer}`,
    entry.id,
    { ...entry, layer },
    opts
  );
}

export function getAppearanceOptions(layer) {
  const bucket = registries.appearance.get(layer);
  return bucket ? Array.from(bucket.values()) : [];
}

export function registerXenotype(id, spec, opts = {}) {
  assertValidId('xenotype', id);
  assertPlainSpec('xenotype', id, spec);
  if (typeof spec.name !== 'string' || !spec.name.trim()) {
    throw new TypeError(`[CoreRegistry:xenotype] "${id}" requires a non-empty string "name"`);
  }
  return commitRegistration(
    registries.xenotype,
    'xenotype',
    id,
    {
      name: spec.name.trim(),
      desc: typeof spec.desc === 'string' ? spec.desc : '',
      appearanceLocks: (spec.appearanceLocks && typeof spec.appearanceLocks === 'object')
        ? Object.freeze({ ...spec.appearanceLocks })
        : Object.freeze({}),
      statModifiers: (spec.statModifiers && typeof spec.statModifiers === 'object')
        ? Object.freeze({ ...spec.statModifiers })
        : Object.freeze({}),
      innateTraits: Array.isArray(spec.innateTraits) ? Object.freeze([...spec.innateTraits]) : Object.freeze([]),
      source: spec.source || null,
    },
    opts
  );
}

export function getXenotype(id) {
  return registries.xenotype.get(id) || null;
}

export function listXenotypes() {
  return Array.from(registries.xenotype.values());
}

export function bindAppearanceCatalog(charAppearanceMod = null, portraitsMod = null) {
  let imported = 0;
  const layerMap = [
    ['bodyType', charAppearanceMod?.BODY_TYPES],
    ['faceShape', charAppearanceMod?.FACE_SHAPES],
    ['skinTone', charAppearanceMod?.SKIN_TONES],
    ['hairStyle', charAppearanceMod?.HAIR_STYLES],
    ['hairColor', charAppearanceMod?.HAIR_COLORS],
    ['eyebrow', charAppearanceMod?.EYEBROW_STYLES || charAppearanceMod?.EYEBROWS],
    ['eyeShape', charAppearanceMod?.EYE_STYLES || charAppearanceMod?.EYE_SHAPES],
    ['eyeColor', charAppearanceMod?.EYE_COLORS],
    ['facialMark', charAppearanceMod?.FACIAL_FEATURES || charAppearanceMod?.FACIAL_MARKS],
    ['outfit', charAppearanceMod?.OUTFIT_STYLES || charAppearanceMod?.OUTFIT_THEMES],
  ];
  for (const [layer, arr] of layerMap) {
    if (!Array.isArray(arr)) continue;
    const bucket = registries.appearance.get(layer);
    for (const item of arr) {
      if (!item?.id || bucket.has(item.id)) continue;
      registerAppearanceOption(layer, item, { source: 'characterAppearance' });
      imported += 1;
    }
  }
  const portraitProfiles = portraitsMod?.PORTRAIT_ARCHETYPES || portraitsMod?.PORTRAIT_PROFILES || null;
  if (portraitProfiles && typeof portraitProfiles === 'object') {
    const bucket = registries.appearance.get('portrait');
    for (const [pid, pSpec] of Object.entries(portraitProfiles)) {
      if (!pid || bucket.has(pid)) continue;
      registerAppearanceOption(
        'portrait',
        { id: pid, ...(typeof pSpec === 'object' ? pSpec : { label: String(pSpec) }) },
        { source: 'portraits' }
      );
      imported += 1;
    }
  }
  if (!registries.xenotype.has('terran_cultivator')) {
    registerXenotype(
      'terran_cultivator',
      {
        name: '九州凡裔灵修',
        desc: '标准九州人族修士血脉，五行均衡、百艺皆通。',
        statModifiers: { workSpeedMult: 1.0, cultMult: 1.0 },
      },
      { source: 'core' }
    );
  }
  return imported;
}

export function getAppearanceSchemaSummary() {
  const counts = {};
  let combinations = 1;
  for (const [layer, bucket] of registries.appearance.entries()) {
    counts[layer] = bucket.size;
    if (layer !== 'portrait' && bucket.size > 0) {
      combinations *= bucket.size;
    }
  }
  return {
    layers: counts,
    xenotypes: registries.xenotype.size,
    estimatedCombinations: combinations,
  };
}

// =========================================================================
// 6. 单联统一权威命令与状态同步通道注册表 (Tier-0 Pure Leaf Net Registry)
//    严格单向依赖：本模块仅依赖 ./eventBus.js，绝不静态导入 netAuthority.js 或 multiplayer.js
// =========================================================================
export function registerNetCommand(id, spec, opts = {}) {
  assertValidId('netCommand', id);
  assertPlainSpec('netCommand', id, spec);
  if (typeof spec.executeHost !== 'function') {
    throw new TypeError(`[CoreRegistry:netCommand] "${id}" requires an executeHost(game, payload, ctx) function`);
  }
  assertOptionalFn('netCommand', id, 'validate', spec.validate);
  assertOptionalFn('netCommand', id, 'validateGuest', spec.validateGuest);
  assertOptionalFn('netCommand', id, 'applyAck', spec.applyAck);
  assertOptionalFn('netCommand', id, 'prepareGuestEscrow', spec.prepareGuestEscrow);

  const fallbackDomain = id.includes(':') ? id.split(':')[0] : 'general';
  const rateLimitMs = Number.isFinite(Number(spec.rateLimitMs)) && Number(spec.rateLimitMs) >= 0
    ? Math.floor(Number(spec.rateLimitMs))
    : 80;

  return commitRegistration(
    registries.netCommand,
    'netCommand',
    id,
    {
      executeHost: spec.executeHost,
      validate: spec.validate || null,
      validateGuest: spec.validateGuest || null,
      applyAck: spec.applyAck || null,
      prepareGuestEscrow: spec.prepareGuestEscrow || null,
      domain: typeof spec.domain === 'string' && spec.domain.trim() ? spec.domain.trim() : fallbackDomain,
      // Actor-local commands never cross the transport or accept remote execution.
      actorLocal: spec.actorLocal === true,
      allowGuest: !spec.actorLocal && spec.allowGuest !== false,
      rateLimitMs,
      syncChannel: typeof spec.syncChannel === 'string' && spec.syncChannel.trim() ? spec.syncChannel.trim() : null,
      allowWhilePaused: Boolean(spec.allowWhilePaused),
      requiresParticipant: Boolean(spec.requiresParticipant),
      source: spec.source || null,
    },
    opts
  );
}

export function getNetCommand(id) {
  return registries.netCommand.get(id) || null;
}

export function listNetCommands(filter = null) {
  const all = Array.from(registries.netCommand.values());
  if (!filter || typeof filter !== 'object') return all;
  return all.filter((cmd) => {
    if (filter.domain && cmd.domain !== filter.domain) return false;
    if (filter.source && cmd.source !== filter.source) return false;
    return true;
  });
}

// Save isolation is independent of simulation authority after a host transfer.
export function hasSimulationAuthority(game) {
  if (!game || typeof game !== 'object' || game.isHost === false) return false;
  if (game.multiplayer?.connected) return game.multiplayer.isHost === true;
  return !game._isCoopIsolatedWorld && !game._inCoopIsolatedWorld;
}

// Check the exact item totals, including split ledger lots, against a host-derived cost.
export function matchesGuestEscrow(payload, cost) {
  const remaining = new Map(Object.entries(cost));
  const lots = payload?._escrowSummary ?? [];
  if (!Array.isArray(lots)) return false;
  for (const lot of lots) {
    const n = remaining.get(lot?.itemId);
    if (!n || !Number.isSafeInteger(lot.quantity) || lot.quantity <= 0 || lot.quantity > n) return false;
    if (lot.quantity === n) remaining.delete(lot.itemId);
    else remaining.set(lot.itemId, n - lot.quantity);
  }
  return remaining.size === 0;
}

export function dispatchNetCommand(game, id, payload = {}, opts = {}) {
  const def = registries.netCommand.get(id);
  if (!def) {
    return { ok: false, reason: 'unknown_command', commandId: id };
  }

  const mp = game?.multiplayer || null;
  const isCoop = Boolean(mp?.connected);
  if (isCoop && mp._awaitingGuestWorld) return { ok: false, reason: 'world_not_ready' };
  const isHost = hasSimulationAuthority(game);
  if (!isHost && !isCoop) return { ok: false, reason: 'host_only' };
  const ctx = {
    commandId: id,
    actorId: (isCoop && mp.playerId) ? String(mp.playerId) : 'local',
    actorName: (isCoop && mp.nickname) ? String(mp.nickname) : String(game?.player?.name || '掌门'),
    isCoop,
    isHost,
    isLocalSolo: !isCoop,
    isRemoteGuest: false,
  };

  if (def.validate) {
    try {
      const check = def.validate(game, payload, ctx);
      if (check === false) {
        return { ok: false, reason: 'validation_failed' };
      }
      if (check && typeof check === 'object' && check.ok === false) {
        return check;
      }
    } catch (err) {
      console.error(`[CoreRegistry:netCommand] validate error for "${id}":`, err);
      return { ok: false, reason: 'validate_error' };
    }
  }

  if (def.actorLocal || !ctx.isCoop || (ctx.isHost && !opts?.forceRpc)) {
    let rawRes;
    try {
      rawRes = def.executeHost(game, payload, ctx);
    } catch (err) {
      console.error(`[CoreRegistry:netCommand] executeHost error for "${id}":`, err);
      return { ok: false, reason: 'execute_error', _mode: ctx.isCoop ? 'host' : 'solo' };
    }
    const mode = !ctx.isCoop ? 'solo' : (ctx.isHost ? 'host' : 'actor');
    const out = (rawRes && typeof rawRes === 'object' && !Array.isArray(rawRes))
      ? { ok: rawRes.ok !== false, ...rawRes, _mode: mode }
      : { ok: rawRes !== false, value: rawRes, _mode: mode };

    emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_COMMAND, {
      commandId: id,
      domain: def.domain,
      actorId: ctx.actorId,
      mode,
      ok: out.ok,
      payload,
      result: out,
    });

    if (netTransportAdapter && typeof netTransportAdapter.onHostCommandExecuted === 'function') {
      try {
        netTransportAdapter.onHostCommandExecuted(game, def, payload, out, ctx);
      } catch (err) {
        console.error(`[CoreRegistry:netCommand] onHostCommandExecuted error for "${id}":`, err);
      }
    }
    return out;
  }

  // Connected Guest (or explicit forceRpc)
  if (!def.allowGuest) {
    return { ok: false, reason: 'host_only' };
  }
  if (def.validateGuest) {
    try {
      const gCheck = def.validateGuest(game, payload, ctx);
      if (gCheck === false) {
        return { ok: false, reason: 'guest_validation_failed' };
      }
      if (gCheck && typeof gCheck === 'object' && gCheck.ok === false) {
        return gCheck;
      }
    } catch (err) {
      console.error(`[CoreRegistry:netCommand] validateGuest error for "${id}":`, err);
      return { ok: false, reason: 'validate_guest_error' };
    }
  }
  if (!netTransportAdapter || typeof netTransportAdapter.sendRpc !== 'function') {
    return { ok: false, reason: 'no_transport' };
  }
  try {
    return netTransportAdapter.sendRpc(game, def, payload, { ...opts, ctx });
  } catch (err) {
    console.error(`[CoreRegistry:netCommand] sendRpc error for "${id}":`, err);
    return { ok: false, reason: 'transport_error' };
  }
}

export function registerSyncChannel(id, spec, opts = {}) {
  assertValidId('syncChannel', id);
  assertPlainSpec('syncChannel', id, spec);
  if (typeof spec.serializeHost !== 'function') {
    throw new TypeError(`[CoreRegistry:syncChannel] "${id}" requires a serializeHost(game) function`);
  }
  const hydrateFn = typeof spec.hydrateGuest === 'function'
    ? spec.hydrateGuest
    : (typeof spec.applyGuest === 'function' ? spec.applyGuest : null);
  if (!hydrateFn) {
    throw new TypeError(`[CoreRegistry:syncChannel] "${id}" requires a hydrateGuest(game, data, meta) function`);
  }
  assertOptionalFn('syncChannel', id, 'dirtySig', spec.dirtySig);
  assertOptionalFn('syncChannel', id, 'onHostMigrate', spec.onHostMigrate);

  let intervalSec = 1.5;
  if (Number.isFinite(Number(spec.intervalSec)) && Number(spec.intervalSec) > 0) {
    intervalSec = Math.max(0.1, Number(spec.intervalSec));
  } else if (Number.isFinite(Number(spec.hz)) && Number(spec.hz) > 0) {
    intervalSec = Math.max(0.1, 1 / Number(spec.hz));
  }

  return commitRegistration(
    registries.syncChannel,
    'syncChannel',
    id,
    {
      intervalSec,
      scope: typeof spec.scope === 'string' && spec.scope.trim() ? spec.scope.trim() : 'world',
      dirtySig: spec.dirtySig || null,
      serializeHost: spec.serializeHost,
      hydrateGuest: hydrateFn,
      applyGuest: hydrateFn,
      onHostMigrate: spec.onHostMigrate || null,
      source: spec.source || null,
    },
    opts
  );
}

export function getSyncChannel(id) {
  return registries.syncChannel.get(id) || null;
}

export function listSyncChannels(filter = null) {
  const all = Array.from(registries.syncChannel.values());
  if (!filter || typeof filter !== 'object') return all;
  return all.filter((ch) => {
    if (filter.scope && ch.scope !== filter.scope) return false;
    if (filter.source && ch.source !== filter.source) return false;
    return true;
  });
}

// =========================================================================
// 7. 可扩展开发者工作台注册表 (Extensible Developer Workbench Registry)
//    纯 Tier-0 声明式扩展点：预设场景 (devPreset) / 调试指令 (devAction) / 诊断覆层 (devOverlay)
// =========================================================================
export function registerDevPreset(id, spec, opts = {}) {
  assertValidId('devPreset', id);
  assertPlainSpec('devPreset', id, spec);
  if (typeof spec.apply !== 'function') {
    throw new TypeError(`[CoreRegistry:devPreset] "${id}" requires an apply(game, ctx) function`);
  }
  const tags = Array.isArray(spec.tags)
    ? Object.freeze(spec.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim()))
    : Object.freeze([]);
  return commitRegistration(
    registries.devPreset,
    'devPreset',
    id,
    {
      title: typeof spec.title === 'string' && spec.title.trim() ? spec.title.trim() : id,
      stageCode: typeof spec.stageCode === 'string' ? spec.stageCode.trim() : '',
      category: typeof spec.category === 'string' && spec.category.trim() ? spec.category.trim() : 'general',
      summary: typeof spec.summary === 'string' ? spec.summary.trim() : '',
      tags,
      order: parseOrder(spec.order, 1000),
      seq: ++devPresetSeq,
      allowFromTitle: spec.allowFromTitle !== false,
      apply: spec.apply,
      source: spec.source || null,
    },
    opts
  );
}

export function getDevPreset(id) {
  return registries.devPreset.get(id) || null;
}

export function listDevPresets(filter = null) {
  const all = Array.from(registries.devPreset.values())
    .sort((a, b) => (a.order - b.order) || (a.seq - b.seq));
  if (!filter || typeof filter !== 'object') return all;
  return all.filter((entry) => {
    if (filter.category && entry.category !== filter.category) return false;
    if (filter.stageCode && entry.stageCode !== filter.stageCode) return false;
    if (filter.tag && !entry.tags.includes(filter.tag)) return false;
    if (filter.source && entry.source !== filter.source) return false;
    if (typeof filter.allowFromTitle === 'boolean' && entry.allowFromTitle !== filter.allowFromTitle) return false;
    return true;
  });
}

export function registerDevAction(id, spec, opts = {}) {
  assertValidId('devAction', id);
  assertPlainSpec('devAction', id, spec);
  if (typeof spec.run !== 'function') {
    throw new TypeError(`[CoreRegistry:devAction] "${id}" requires a run(game, params, ctx) function`);
  }
  return commitRegistration(
    registries.devAction,
    'devAction',
    id,
    {
      tab: typeof spec.tab === 'string' && spec.tab.trim() ? spec.tab.trim() : 'general',
      group: typeof spec.group === 'string' && spec.group.trim() ? spec.group.trim() : 'default',
      label: typeof spec.label === 'string' && spec.label.trim() ? spec.label.trim() : id,
      tone: typeof spec.tone === 'string' ? spec.tone.trim() : '',
      desc: typeof spec.desc === 'string' ? spec.desc.trim() : '',
      order: parseOrder(spec.order, 1000),
      seq: ++devActionSeq,
      allowFromTitle: Boolean(spec.allowFromTitle),
      coopHostSync: Boolean(spec.coopHostSync),
      params: Array.isArray(spec.params) ? Object.freeze(spec.params.slice()) : Object.freeze([]),
      run: spec.run,
      source: spec.source || null,
    },
    opts
  );
}

export function getDevAction(id) {
  return registries.devAction.get(id) || null;
}

export function listDevActions(filter = null) {
  const all = Array.from(registries.devAction.values())
    .sort((a, b) => (a.order - b.order) || (a.seq - b.seq));
  if (!filter || typeof filter !== 'object') return all;
  return all.filter((entry) => {
    if (filter.tab && entry.tab !== filter.tab) return false;
    if (filter.group && entry.group !== filter.group) return false;
    if (filter.source && entry.source !== filter.source) return false;
    if (typeof filter.allowFromTitle === 'boolean' && entry.allowFromTitle !== filter.allowFromTitle) return false;
    return true;
  });
}

export function registerDevOverlay(id, spec, opts = {}) {
  assertValidId('devOverlay', id);
  assertPlainSpec('devOverlay', id, spec);
  assertOptionalFn('devOverlay', id, 'renderWorld', spec.renderWorld);
  assertOptionalFn('devOverlay', id, 'renderScreen', spec.renderScreen);
  if (typeof spec.renderWorld !== 'function' && typeof spec.renderScreen !== 'function') {
    throw new TypeError(`[CoreRegistry:devOverlay] "${id}" must provide at least one of renderWorld or renderScreen`);
  }
  return commitRegistration(
    registries.devOverlay,
    'devOverlay',
    id,
    {
      label: typeof spec.label === 'string' && spec.label.trim() ? spec.label.trim() : id,
      desc: typeof spec.desc === 'string' ? spec.desc.trim() : '',
      defaultOn: Boolean(spec.defaultOn),
      order: parseOrder(spec.order, 1000),
      seq: ++devOverlaySeq,
      renderWorld: spec.renderWorld || null,
      renderScreen: spec.renderScreen || null,
      source: spec.source || null,
    },
    opts
  );
}

export function getDevOverlay(id) {
  return registries.devOverlay.get(id) || null;
}

export function listDevOverlays(filter = null) {
  const all = Array.from(registries.devOverlay.values())
    .sort((a, b) => (a.order - b.order) || (a.seq - b.seq));
  if (!filter || typeof filter !== 'object') return all;
  return all.filter((entry) => {
    if (filter.source && entry.source !== filter.source) return false;
    if (typeof filter.defaultOn === 'boolean' && entry.defaultOn !== filter.defaultOn) return false;
    return true;
  });
}

export function getRegistrySnapshot() {
  return {
    buildingBehaviors: registries.buildingBehavior.size,
    itemEffects: registries.itemEffect.size,
    buffs: registries.buff.size,
    incidents: registries.incident.size,
    combatAnims: registries.combatAnim.size,
    xenotypes: registries.xenotype.size,
    appearance: getAppearanceSchemaSummary(),
    netCommands: registries.netCommand.size,
    syncChannels: registries.syncChannel.size,
    devPresets: registries.devPreset.size,
    devActions: registries.devAction.size,
    devOverlays: registries.devOverlay.size,
    warningsCount: warnings.length,
  };
}
