// 灵枢纪元：万象宗门 — 轻量同步事件总线 (Instance-Scoped Synchronous Event Bus)
// 特性：
//   1. 零 DOM 耦合、零外部依赖，挂载于 game.events
//   2. 严格异常隔离：任一订阅者抛错仅记录隔离日志，绝不阻断 60 FPS 主循环或后续订阅者
//   3. 重入安全：emit 时基于优先级快照遍历，支持回调内安全执行 once / off / on

export const STANDARD_GAME_EVENTS = Object.freeze({
  COMBAT_DAMAGED: 'combat:damaged',
  COMBAT_KILLED: 'combat:killed',
  BUILDING_PLACED: 'building:placed',
  BUILDING_REMOVED: 'building:removed',
  DAY_STARTED: 'day:started',
  SAVE_SERIALIZE: 'save:serialize',
  SAVE_HYDRATE: 'save:hydrate',
  ITEM_USED: 'item:used',
  BUFF_APPLIED: 'buff:applied',
  BUFF_EXPIRED: 'buff:expired',
  INCIDENT_TRIGGERED: 'incident:triggered',
  AUTHORITY_COMMAND: 'authority:command',
  AUTHORITY_SYNC: 'authority:sync',
  DEV_PRESET_APPLIED: 'dev:preset_applied',
  DEV_ACTION_EXECUTED: 'dev:action_executed',
});

const MAX_ERROR_LOG = 48;

export function createEventBus(options = {}) {
  const buckets = new Map();
  const errorLog = [];
  const busName = typeof options.name === 'string' && options.name ? options.name : 'LingShuEventBus';
  const onError = typeof options.onError === 'function' ? options.onError : null;
  let seqCounter = 0;

  function recordError(eventName, entry, err) {
    const record = {
      event: eventName,
      tag: entry?.tag || null,
      message: err?.message || String(err),
      timestampMs: Date.now(),
    };
    errorLog.push(record);
    if (errorLog.length > MAX_ERROR_LOG) errorLog.shift();
    if (onError) {
      try {
        onError(err, record);
      } catch (_) {}
    } else if (!options.silentErrors) {
      console.error(`[${busName}] Listener error on "${eventName}":`, err);
    }
  }

  function on(eventName, handler, opts = {}) {
    if (typeof eventName !== 'string' || !eventName.trim()) {
      throw new TypeError(`[${busName}] eventName must be a non-empty string`);
    }
    if (typeof handler !== 'function') {
      throw new TypeError(`[${busName}] handler for "${eventName}" must be a function`);
    }
    const key = eventName.trim();
    const priority = Number.isFinite(Number(opts?.priority)) ? Number(opts.priority) : 0;
    const entry = {
      fn: handler,
      once: Boolean(opts?.once),
      priority,
      tag: typeof opts?.tag === 'string' && opts.tag ? opts.tag : null,
      seq: ++seqCounter,
      active: true,
    };
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(entry);
    list.sort((a, b) => (b.priority - a.priority) || (a.seq - b.seq));
    return () => off(key, handler);
  }

  function once(eventName, handler, opts = {}) {
    return on(eventName, handler, { ...opts, once: true });
  }

  function off(eventName, handler) {
    if (typeof eventName !== 'string' || !eventName.trim()) return 0;
    const key = eventName.trim();
    const list = buckets.get(key);
    if (!list || list.length === 0) return 0;
    if (handler === undefined || handler === null) {
      const count = list.length;
      for (const e of list) e.active = false;
      buckets.delete(key);
      return count;
    }
    let removed = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].fn === handler) {
        list[i].active = false;
        list.splice(i, 1);
        removed += 1;
      }
    }
    if (list.length === 0) buckets.delete(key);
    return removed;
  }

  function offByTag(tag) {
    if (typeof tag !== 'string' || !tag) return 0;
    let removed = 0;
    for (const [key, list] of buckets.entries()) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].tag === tag) {
          list[i].active = false;
          list.splice(i, 1);
          removed += 1;
        }
      }
      if (list.length === 0) buckets.delete(key);
    }
    return removed;
  }

  function emit(eventName, payload = {}) {
    if (typeof eventName !== 'string' || !eventName.trim()) {
      return { event: '', delivered: 0, errors: 0 };
    }
    const key = eventName.trim();
    const direct = buckets.get(key);
    const wildcard = key !== '*' ? buckets.get('*') : null;
    if ((!direct || direct.length === 0) && (!wildcard || wildcard.length === 0)) {
      return { event: key, delivered: 0, errors: 0 };
    }

    let delivered = 0;
    let errors = 0;
    const meta = Object.freeze({ event: key, timestampMs: Date.now() });

    const invokeSnapshot = (list, bucketKey) => {
      if (!list || list.length === 0) return;
      const snapshot = list.slice();
      for (const entry of snapshot) {
        if (!entry.active) continue;
        if (entry.once) {
          entry.active = false;
          const live = buckets.get(bucketKey);
          if (live) {
            const idx = live.indexOf(entry);
            if (idx !== -1) live.splice(idx, 1);
            if (live.length === 0) buckets.delete(bucketKey);
          }
        }
        try {
          entry.fn(payload, meta);
          delivered += 1;
        } catch (err) {
          errors += 1;
          recordError(key, entry, err);
        }
      }
    };

    invokeSnapshot(direct, key);
    invokeSnapshot(wildcard, '*');
    return { event: key, delivered, errors };
  }

  function listenerCount(eventName) {
    if (eventName === undefined || eventName === null) {
      let total = 0;
      for (const list of buckets.values()) total += list.length;
      return total;
    }
    return buckets.get(String(eventName).trim())?.length || 0;
  }

  function eventNames() {
    return Array.from(buckets.keys());
  }

  function clear(eventName) {
    if (typeof eventName === 'string' && eventName.trim()) {
      return off(eventName.trim());
    }
    let total = 0;
    for (const list of buckets.values()) {
      total += list.length;
      for (const e of list) e.active = false;
    }
    buckets.clear();
    return total;
  }

  function getErrors() {
    return errorLog.slice();
  }

  function clearErrors() {
    errorLog.length = 0;
  }

  return Object.freeze({
    on,
    once,
    off,
    offByTag,
    emit,
    listenerCount,
    eventNames,
    clear,
    getErrors,
    clearErrors,
  });
}

export function ensureGameEventBus(game, options = {}) {
  if (!game || typeof game !== 'object') return null;
  if (!game.events || typeof game.events.emit !== 'function') {
    game.events = createEventBus(options);
  }
  return game.events;
}

export function emitGameEvent(game, eventName, payload = {}) {
  if (!game || typeof game !== 'object') return { event: eventName, delivered: 0, errors: 0 };
  const bus = game.events;
  if (!bus || typeof bus.emit !== 'function') {
    return { event: eventName, delivered: 0, errors: 0 };
  }
  return bus.emit(eventName, payload);
}
