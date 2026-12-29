// Only presentation is paced. Input, the simulation, DOM panels and peer
// messages keep their own clocks. A local display preference never travels
// with a save or a host snapshot.
const cadence = new WeakMap();
const preference = 'lingshu_world_fps';

export function readWorldFps() {
  try {
    const stored = localStorage.getItem(preference);
    if (stored === '0' || stored === '30' || stored === '60') return Number(stored);
  } catch {}
  return 60;
}

export function setWorldFps(game, fps) {
  if (![0, 30, 60].includes(fps)) return false;
  game.worldFps = fps;
  cadence.delete(game);
  try { localStorage.setItem(preference, String(fps)); } catch {}
  return true;
}

export function takeWorldFrame(game, now, dt, hidden = false) {
  let c = cadence.get(game);
  if (!c) {
    c = { time:0, next:now, busyUntil:-1 };
    cadence.set(game, c);
  }
  const mouse = game.mouse, camera = game.camera;
  // Let the player pan, zoom, inspect and place plans at full speed while
  // paused. Moving across inventory slots must not wake the world behind it.
  if (game.speed === 0 && !game.hasBlockingModal && (
    mouse?.x !== c.mx || mouse?.y !== c.my || mouse?.down || mouse?.rightDown ||
    Math.abs(camera?.x - c.x) > 0.25 || Math.abs(camera?.y - c.y) > 0.25 ||
    game.boxSelect || game.zoneDrag || game._devStepFrames > 0
  )) c.busyUntil = now + 180;
  const rate = hidden ? 1 : game.hasBlockingModal ? 2 :
    game.speed === 0 && c.busyUntil < now ? 12 : (game.worldFps ?? 60);
  const w = game.canvas?.width, h = game.canvas?.height;
  const reset = c.rate !== rate || c.layer !== game.activeLayer || c.player !== game.player ||
    c.w !== w || c.h !== h || c.zoom !== camera?.zoom || c.modal !== game.ui?.currentModal ||
    c.gpu !== game.renderer?.gpuEnabled || now < c.last || now - c.last > 1100;
  c.time += dt;
  if (rate && !reset && now + 0.35 < c.next) return null;
  // Keep the fractional remainder on 90, 120 and 144 Hz displays. Never
  // queue catch-up draws after an inactive tab or a long loading frame.
  const period = rate ? 1000 / rate : 0;
  c.next = (reset || now - c.next > period ? now : c.next) + period;
  c.rate = rate;
  c.layer = game.activeLayer;
  c.player = game.player;
  c.w = w;
  c.h = h;
  c.zoom = camera?.zoom;
  c.x = camera?.x;
  c.y = camera?.y;
  c.mx = mouse?.x;
  c.my = mouse?.y;
  c.modal = game.ui?.currentModal;
  c.gpu = game.renderer?.gpuEnabled;
  c.last = now;
  const drawDt = Math.min(c.time, 0.5);
  c.time = 0;
  return drawDt;
}
