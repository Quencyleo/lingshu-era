// 本机运行日志。主循环只投递阶段名及低频数值快照；计时与文件请求留在独立线程。
// 不记录输入、玩家资料、对话、完整报错文本或存档。诊断故障不能影响游戏。
const endpoint = '/api/runtime-log';
const silenceMs = 5000;
let worker = null, gameRef = null, current = 'boot', frames = 0, lastSample = -Infinity;
let began = 0, slowest = 0, slowPhase = '', phaseStart = 0;
const recent = new Map();
// 同源隔离时仅覆盖一个整数，不为每个模拟子步骤排队发消息。
const stages = [
  'boot', 'idle', 'input', 'load', 'preview', 'space', 'realm',
  'player', 'ranch', 'fortress', 'livingWorld', 'colony', 'research', 'sanctuaries',
  'core', 'disciples', 'kinship', 'beasts', 'anatomy', 'scavenge', 'vehicles',
  'expeditions', 'power', 'combat', 'factory', 'defense', 'ecology', 'siege',
  'megastructures', 'orbital', 'raidDirector', 'sandbox', 'economy', 'quests', 'autosave',
  'effects', 'network', 'render', 'hud', 'audio'
];
const codes = new Map(stages.map((name,i) => [name,i]));
let marker = null;

function post(data) {
  try { worker?.postMessage(data); } catch { stop(); }
}
function stop() {
  worker?.terminate();
  worker = null;
}

function sample(g) {
  return {
    frame: frames, year: g?.year, day: g?.day, minute: Math.floor(g?.timeOfDay * 60),
    layer: g?.running ? g.activeLayer : 'title', speed: g?.speed, multiplier: g?._devTimeScale || 1,
    paused: !!g?.paused, modal: !!g?.ui?.currentModal, saving: !!g?._saving,
    story: !!g?.activeEvent, dialogue: !!g?.npcDialogueOpen, bloodMoon: !!g?.isBloodMoon,
    fps: Math.round(g?._perfTelemetry?.fps), renderMs: Math.round(g?._perfTelemetry?.renderMs),
    pawns: g?.disciples?.length, animals: g?.beasts?.length, drops: g?.lootDrops?.length,
    enemies: g?.enemies?.[g?.activeLayer]?.length, particles: g?.particles?.length
  };
}

export function record(kind, err) {
  if (!worker) return;
  try {
    const now = performance.now();
    const key = kind + ':' + current;
    if (now - (recent.get(key) ?? -Infinity) < 5000) return;
    recent.set(key, now);
    // 保留游戏内源文件与行列号，舍弃 URL、参数、消息正文和第三方栈。
    const sites = Array.from(String(err?.stack || '').matchAll(/\/js\/(\w+\.js)(?:\?[^:\s)]*)?:(\d+):(\d+)/g),
      m => m[1] + ':' + m[2] + ':' + m[3]).slice(0, 5);
    const error = err && /^(?:Error|TypeError|ReferenceError|RangeError|SyntaxError|DOMException)$/.test(err.name)
      ? err.name : err ? 'Other' : undefined;
    post({ kind, error, sites: sites.length ? sites : undefined, state: sample(gameRef()), phase: current });
  } catch { /* 允许坏对象和初始化阶段异常 */ }
}

export function phase(name) {
  if (!worker) return;
  const t = performance.now();
  if (current !== 'idle' && t - phaseStart > slowest) {
    slowest = t - phaseStart;
    slowPhase = current;
  }
  phaseStart = t;
  current = name;
  if (marker) Atomics.store(marker, 0, codes.get(name) ?? 0);
  else post(name);
}

export function frame(g) {
  if (!worker) return;
  began = performance.now();
  frames++;
  slowest = 0;
  slowPhase = '';
  current = 'idle';
  phase('input');
  if (began - lastSample >= 500) {
    lastSample = began;
    try { post({ kind: 'sample', state: sample(g) }); } catch { /* 不能阻止本帧 */ }
  }
}

export function finish() {
  if (!worker) return;
  phase('idle');
  const ms = phaseStart - began;
  if (ms >= 500 && phaseStart - (recent.get('slow') ?? -Infinity) >= 10000) {
    recent.set('slow', phaseStart);
    post({ kind: 'slow_frame', ms: Math.round(ms), phase: slowPhase, phaseMs: Math.round(slowest) });
  }
}

export function start(getGame, build) {
  if (worker || typeof window === 'undefined' || typeof Worker === 'undefined') return;
  try {
    if (location.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(location.hostname)) return;
    gameRef = getGame;
    worker = new Worker(import.meta.url, { type: 'module', name: 'lingshu-runtime' });
    worker.onerror = stop;
    worker.onmessage = e => { if (e.data === 'unsupported') stop(); };
    if (window.crossOriginIsolated && typeof SharedArrayBuffer === 'function') {
      marker = new Int32Array(new SharedArrayBuffer(4));
    }
    post({ kind: 'start', build, marker, visible: !document.hidden, run: Date.now().toString(36) });
    window.addEventListener('error', e => record('error', e.error));
    window.addEventListener('unhandledrejection', e => record('rejection', e.reason));
    const visibility = () => post({ kind: 'visibility', visible: !document.hidden });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', () => post({ kind: 'visibility', visible: false }));
    window.addEventListener('pageshow', visibility);
  } catch { stop(); }
}

// 与主线程无引用共享；即使某个模拟步骤永远不返回，也能独立记录最后到达的阶段。
export function createMonitor(write, clock) {
  let last = clock(), lastTick = last, lastReport = last, pending = false;
  let phase = 'boot', state = {}, visible = false, suspended = false, run, build;
  let shared;
  const history = [];
  function emit(kind, extra = {}) {
    const latest = shared ? stages[Atomics.load(shared, 0)] : phase;
    write({ run, build, phase: latest, state, kind, ...extra });
  }
  function receive(data) {
    if (typeof data === 'string') { phase = data; return; }
    const now = clock();
    if (data.kind === 'start') {
      ({ run, build, visible } = data);
      last = now;
      shared = data.marker;
      emit('start', { shared: !!shared });
    } else if (data.kind === 'visibility') {
      visible = data.visible;
      last = now;
      pending = false;
      history.length = 0;
    } else if (data.kind === 'sample') {
      suspended = false;
      state = data.state;
      if (pending) emit('resumed', { ms: Math.round(now - last) });
      last = now;
      pending = false;
      history.push(state);
      if (history.length > 8) history.shift();
      if (visible && now - lastReport >= 60000) {
        lastReport = now;
        emit('status');
      }
    } else {
      if (data.kind === 'suspended') suspended = true;
      emit(data.kind, data);
    }
  }
  function check() {
    const now = clock();
    // 线程自身也停摆（系统休眠、浏览器冻结），重新给页面一段唤醒时间。
    if (now - lastTick > 2500 && !pending) last = now;
    lastTick = now;
    if (visible && !suspended && !pending && now - last >= silenceMs) {
      pending = true;
      emit('frame_stall', { ms: Math.round(now - last), history: history.slice() });
    }
  }
  return { receive, check };
}

if (typeof DedicatedWorkerGlobalScope !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
  const monitor = createMonitor(async data => {
    try {
      const response = await fetch(endpoint, {
        method: 'POST', mode: 'same-origin', credentials: 'omit', redirect: 'error',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
        signal: AbortSignal.timeout?.(4000)
      });
      if ([403,404,405].includes(response.status)) self.postMessage('unsupported');
    } catch { /* 服务暂时离线不影响游戏 */ }
  }, () => performance.now());
  self.onmessage = e => monitor.receive(e.data);
  setInterval(monitor.check, 500);
}
