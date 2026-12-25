// 《灵枢纪元》PixiJS v8 WebGL2 硬件加速核心渲染层
// 负责 16×16（512×512px）VRAM 地形区块纹理 LRU 缓存、零 GC 精灵对象池（水体/地表/阴影/实体/弹道/加法光晕）
// 以及零 CPU 渐变的 GPU 硬件叠加光影与昼夜调色层；WebGL 不可用或上下文丢失时静默回退，绝不抛错阻塞游戏主循环。

import * as PIXI from './vendor/pixi.min.mjs';

const DEFAULT_CHUNK_PX = 512;
const DEFAULT_MAX_CHUNKS = 48;
const MAX_TINT_CACHE = 512;
const MAX_SUBFRAME_CACHE = 256;

const LAYER_WATER = 0;
const LAYER_GROUND = 1;
const LAYER_ENTITY = 2;
const LAYER_FX = 3;

const LAYER_ALIAS_MAP = Object.freeze({
  water: LAYER_WATER,
  under: LAYER_WATER,
  ground: LAYER_GROUND,
  floor: LAYER_GROUND,
  decal: LAYER_GROUND,
  entity: LAYER_ENTITY,
  entities: LAYER_ENTITY,
  actor: LAYER_ENTITY,
  world: LAYER_ENTITY,
  fx: LAYER_FX,
  effect: LAYER_FX,
  effects: LAYER_FX,
  projectile: LAYER_FX,
  projectiles: LAYER_FX,
  particle: LAYER_FX,
  particles: LAYER_FX,
  top: LAYER_FX,
});

const INITIAL_POOL_CAPACITIES = Object.freeze({
  water: 128,
  ground: 256,
  shadows: 512,
  entities: 2048,
  fx: 1024,
  glow: 192,
  emissive: 128,
});

function resolveLayerIndex(layer) {
  if (typeof layer === 'number') {
    if (layer <= 0) return LAYER_WATER;
    if (layer === 1) return LAYER_GROUND;
    if (layer === 2) return LAYER_ENTITY;
    return LAYER_FX;
  }
  if (typeof layer === 'string') {
    const idx = LAYER_ALIAS_MAP[layer];
    if (idx !== undefined) return idx;
  }
  return LAYER_ENTITY;
}

function clamp01(v) {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function createOffscreenCanvas(width, height) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function isCanvasLike(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (typeof HTMLCanvasElement !== 'undefined' && obj instanceof HTMLCanvasElement) return true;
  if (typeof OffscreenCanvas !== 'undefined' && obj instanceof OffscreenCanvas) return true;
  if (typeof ImageBitmap !== 'undefined' && obj instanceof ImageBitmap) return true;
  if (typeof HTMLImageElement !== 'undefined' && obj instanceof HTMLImageElement) return true;
  return typeof obj.getContext === 'function' && Number(obj.width) > 0 && Number(obj.height) > 0;
}

/**
 * 零 GC 预分配 PIXI.Sprite 对象池：
 * - 所有 Sprite 一次性挂入所属 Container，运行期零 new Sprite()、零 addChild/removeChild。
 * - 仅在 endFrame() 隐藏 [used, prevUsed) 区间多余精灵，稳态帧近零遍历开销。
 */
class SpritePool {
  constructor(container, initialCapacity, defaultBlendMode = 'normal', defaultTexture = PIXI.Texture.EMPTY, growthStep = 256, maxCapacity = 16384) {
    this.container = container;
    this.defaultBlendMode = defaultBlendMode;
    this.defaultTexture = defaultTexture;
    this.growthStep = growthStep;
    this.maxCapacity = maxCapacity;
    this.items = [];
    this.used = 0;
    this.prevUsed = 0;
    this.grow(initialCapacity);
  }

  grow(count) {
    const target = Math.min(this.maxCapacity, this.items.length + Math.max(1, count | 0));
    for (let i = this.items.length; i < target; i++) {
      const sp = new PIXI.Sprite(this.defaultTexture);
      sp.visible = false;
      sp.eventMode = 'none';
      sp.interactiveChildren = false;
      sp.blendMode = this.defaultBlendMode;
      sp.roundPixels = false;
      this.items.push(sp);
      this.container.addChild(sp);
    }
  }

  beginFrame() {
    this.used = 0;
  }

  acquire() {
    if (this.used >= this.items.length) {
      if (this.items.length >= this.maxCapacity) return null;
      this.grow(this.growthStep);
      if (this.used >= this.items.length) return null;
    }
    const sp = this.items[this.used++];
    if (!sp.visible) sp.visible = true;
    return sp;
  }

  endFrame() {
    const items = this.items;
    const used = this.used;
    const prev = this.prevUsed;
    for (let i = used; i < prev; i++) {
      const sp = items[i];
      if (sp.visible) sp.visible = false;
    }
    this.prevUsed = used;
  }

  hideAll() {
    const items = this.items;
    const limit = Math.max(this.used, this.prevUsed);
    for (let i = 0; i < limit; i++) {
      const sp = items[i];
      if (sp && sp.visible) sp.visible = false;
    }
    this.used = 0;
    this.prevUsed = 0;
  }

  get capacity() {
    return this.items.length;
  }

  destroy() {
    this.items.length = 0;
    this.used = 0;
    this.prevUsed = 0;
    this.container = null;
  }
}

export class GpuWorldRenderer {
  constructor(opts = {}) {
    this.active = false;
    this.destroyed = false;
    this.contextLost = false;
    this.fallbackReason = null;

    this.maxChunks = Math.max(8, Math.min(128, Number(opts.maxChunks) || DEFAULT_MAX_CHUNKS));
    this.chunkPixelSize = Math.max(64, Number(opts.chunkPixelSize) || DEFAULT_CHUNK_PX);

    this.app = null;
    this.canvas = null;
    this.width = 0;
    this.height = 0;
    this.resolution = 1;
    this.backend = 'none';

    this.worldContainer = null;
    this.screenContainer = null;
    this.emissiveWorldContainer = null;
    this.waterLayer = null;
    this.chunkLayer = null;
    this.groundLayer = null;
    this.shadowLayer = null;
    this.entityLayer = null;
    this.fxLayer = null;
    this.glowLayer = null;

    this._pools = null;
    this._layerPools = null;
    this._ambientSprite = null;
    this._glowTexture = null;
    this._shadowTexture = null;

    // VRAM 地形区块纹理 LRU 缓存（Map 迭代序即 LRU 顺序：表头最久未用，表尾最新使用）
    this._chunkCache = new Map();
    this._freeChunkCanvases = [];
    this._visibleChunkSprites = [];
    this._prevVisibleChunkSprites = [];

    // 精灵画布共享纹理缓存（WeakMap 防外部画布释放后内存泄漏 + WeakRef 列表用于 destroy() 彻底卸载显存）
    this._spriteTexCache = new WeakMap();
    this._subFrameTexCache = new WeakMap();
    this._trackedTextures = [];
    this._spriteTexturesCachedCount = 0;

    // CSS 颜色字符串 -> 24-bit 整型色值零 GC 缓存
    this._tintCache = new Map();

    // 帧内状态与性能统计
    this._inFrame = false;
    this._frameId = 0;
    this._frameStartMs = 0;
    this._entityNeedsSort = false;
    this._entityWasSorted = false;
    this._chunkUploadsThisFrame = 0;
    this._chunkUploadsTotal = 0;
    this._chunkEvictionsTotal = 0;
    this._lastFrameMs = 0;
    this._avgFrameMs = 0;
    this._maxFrameMs = 0;
    this._emaSamples = 0;

    // 绑定上下文丢失/恢复事件句柄，便于 destroy() 精确解绑
    this._onContextLost = null;
    this._onContextRestored = null;
    this._initPromise = null;
  }

  /**
   * 异步初始化 PixiJS v8 WebGL2 渲染管线。
   * 任意环境不支持 WebGL、驱动异常或画布无效时优雅降级为 active = false，绝不抛错。
   */
  async init(hostCanvas, opts = {}) {
    if (this.destroyed) {
      this.fallbackReason = 'renderer_destroyed';
      return false;
    }
    if (this.active && this.app && this.canvas === hostCanvas) {
      return true;
    }
    if (this._initPromise) {
      return this._initPromise;
    }

    this._initPromise = this._initInternal(hostCanvas, opts);
    try {
      return await this._initPromise;
    } finally {
      this._initPromise = null;
    }
  }

  async _initInternal(hostCanvas, opts = {}) {
    if (!hostCanvas || typeof hostCanvas.getContext !== 'function') {
      this.active = false;
      this.fallbackReason = 'invalid_host_canvas';
      return false;
    }

    // 配置 PixiJS v8 全局默认最近邻采样，确保全部像素风瓦片与精灵边缘锐利无模糊
    try {
      if (PIXI.TextureStyle?.defaultOptions) {
        PIXI.TextureStyle.defaultOptions.scaleMode = 'nearest';
      }
    } catch (_) {}

    const initW = Math.max(1, Math.floor(Number(opts.width) || hostCanvas.width || hostCanvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280));
    const initH = Math.max(1, Math.floor(Number(opts.height) || hostCanvas.height || hostCanvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720));
    const initRes = Math.max(1, Math.min(2, Number(opts.resolution) || 1));

    const app = new PIXI.Application();
    try {
      await app.init({
        canvas: hostCanvas,
        preference: 'webgl',
        antialias: false,
        powerPreference: 'high-performance',
        autoStart: false,
        backgroundAlpha: 0,
        clearBeforeRender: true,
        width: initW,
        height: initH,
        resolution: initRes,
        roundPixels: false,
        preserveDrawingBuffer: Boolean(opts.preserveDrawingBuffer),
      });
    } catch (err) {
      this.active = false;
      this.fallbackReason = `pixi_init_failed:${err?.message || err}`;
      try { app.destroy(false); } catch (_) {}
      return false;
    }

    // 检测后端是否为 WebGL2 / WebGL1
    const gl = app.renderer?.gl || app.renderer?.context?.gl || null;
    if (!gl) {
      this.active = false;
      this.fallbackReason = 'webgl_context_unavailable';
      try { app.destroy(false); } catch (_) {}
      return false;
    }
    const isWebGL2 = (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext)
      || (typeof gl.texStorage2D === 'function');
    this.backend = isWebGL2 ? 'webgl2' : 'webgl1';

    this.app = app;
    this.canvas = hostCanvas;
    this.width = initW;
    this.height = initH;
    this.resolution = initRes;

    try {
      this._buildSceneGraph();
      this._attachContextListeners(hostCanvas);
    } catch (err) {
      this.active = false;
      this.fallbackReason = `scene_init_failed:${err?.message || err}`;
      this._cleanupFailedInit();
      return false;
    }

    this.contextLost = false;
    this.active = true;
    this.fallbackReason = null;
    return true;
  }

  _buildSceneGraph() {
    const stage = this.app.stage;
    stage.eventMode = 'none';
    stage.interactiveChildren = false;

    // 预烘焙 2 张极轻量 GPU 共享柔光/柔影贴图（全生命周期仅此 1 次 Canvas2D 绘制，运行期 0 次 createRadialGradient！）
    this._glowTexture = this._createRadialGlowTexture(128);
    this._shadowTexture = this._createSoftShadowTexture(64);

    // 1) 世界空间根节点（承载统一镜头平移/缩放）
    const worldContainer = new PIXI.Container();
    worldContainer.eventMode = 'none';
    worldContainer.interactiveChildren = false;

    const makeLayer = (label) => {
      const c = new PIXI.Container();
      c.label = label;
      c.eventMode = 'none';
      c.interactiveChildren = false;
      return c;
    };

    this.waterLayer = makeLayer('gpu_water');
    this.chunkLayer = makeLayer('gpu_chunks');
    this.groundLayer = makeLayer('gpu_ground');
    this.shadowLayer = makeLayer('gpu_shadows');
    this.entityLayer = makeLayer('gpu_entities');
    this.fxLayer = makeLayer('gpu_fx');
    this.glowLayer = makeLayer('gpu_glow');

    worldContainer.addChild(
      this.waterLayer,
      this.chunkLayer,
      this.groundLayer,
      this.shadowLayer,
      this.entityLayer,
      this.fxLayer,
      this.glowLayer,
    );

    // 2) 屏幕空间叠色层（昼夜/黄昏/血月全屏 GPU 调色罩）
    const screenContainer = new PIXI.Container();
    screenContainer.label = 'gpu_screen_overlay';
    screenContainer.eventMode = 'none';
    screenContainer.interactiveChildren = false;

    const ambientSprite = new PIXI.Sprite(PIXI.Texture.WHITE);
    ambientSprite.visible = false;
    ambientSprite.eventMode = 'none';
    ambientSprite.position.set(0, 0);
    ambientSprite.width = this.width;
    ambientSprite.height = this.height;
    ambientSprite.alpha = 0;
    ambientSprite.tint = 0x000000;
    screenContainer.addChild(ambientSprite);

    // 3) 世界空间自发光层（挂载在 screenContainer 之上，采用 normal 混合保持高饱和宋金/青玉色度，零白爆！）
    const emissiveWorldContainer = new PIXI.Container();
    emissiveWorldContainer.label = 'gpu_emissive_world';
    emissiveWorldContainer.eventMode = 'none';
    emissiveWorldContainer.interactiveChildren = false;

    stage.addChild(worldContainer, screenContainer, emissiveWorldContainer);

    this.worldContainer = worldContainer;
    this.screenContainer = screenContainer;
    this.emissiveWorldContainer = emissiveWorldContainer;
    this._ambientSprite = ambientSprite;

    // 4) 预分配全套零 GC 精灵对象池
    const waterPool = new SpritePool(this.waterLayer, INITIAL_POOL_CAPACITIES.water, 'normal', PIXI.Texture.EMPTY, 128, 4096);
    const groundPool = new SpritePool(this.groundLayer, INITIAL_POOL_CAPACITIES.ground, 'normal', PIXI.Texture.EMPTY, 256, 8192);
    const shadowPool = new SpritePool(this.shadowLayer, INITIAL_POOL_CAPACITIES.shadows, 'normal', this._shadowTexture, 256, 8192);
    const entityPool = new SpritePool(this.entityLayer, INITIAL_POOL_CAPACITIES.entities, 'normal', PIXI.Texture.EMPTY, 512, 16384);
    const fxPool = new SpritePool(this.fxLayer, INITIAL_POOL_CAPACITIES.fx, 'normal', PIXI.Texture.EMPTY, 512, 12288);
    const glowPool = new SpritePool(this.glowLayer, INITIAL_POOL_CAPACITIES.glow, 'add', this._glowTexture, 128, 2048);
    const emissivePool = new SpritePool(this.emissiveWorldContainer, INITIAL_POOL_CAPACITIES.emissive, 'normal', PIXI.Texture.EMPTY, 128, 2048);

    this._pools = {
      water: waterPool,
      ground: groundPool,
      shadows: shadowPool,
      entities: entityPool,
      fx: fxPool,
      glow: glowPool,
      emissive: emissivePool,
    };
    this._layerPools = [waterPool, groundPool, entityPool, fxPool];
  }

  _createRadialGlowTexture(size = 128) {
    const c = createOffscreenCanvas(size, size);
    if (!c) return PIXI.Texture.WHITE;
    const ctx = c.getContext('2d');
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.24, 'rgba(255,255,255,0.68)');
    grad.addColorStop(0.52, 'rgba(255,255,255,0.24)');
    grad.addColorStop(0.78, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const source = new PIXI.CanvasSource({
      resource: c,
      scaleMode: 'linear',
      autoGenerateMipmaps: false,
      addressMode: 'clamp-to-edge',
      autoGarbageCollect: false,
      resolution: 1,
    });
    return new PIXI.Texture({ source });
  }

  _createSoftShadowTexture(size = 64) {
    const c = createOffscreenCanvas(size, size);
    if (!c) return PIXI.Texture.WHITE;
    const ctx = c.getContext('2d');
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(8,14,18,0.92)');
    grad.addColorStop(0.48, 'rgba(8,14,18,0.62)');
    grad.addColorStop(0.78, 'rgba(8,14,18,0.20)');
    grad.addColorStop(1.0, 'rgba(8,14,18,0.0)');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const source = new PIXI.CanvasSource({
      resource: c,
      scaleMode: 'linear',
      autoGenerateMipmaps: false,
      addressMode: 'clamp-to-edge',
      autoGarbageCollect: false,
      resolution: 1,
    });
    return new PIXI.Texture({ source });
  }

  _attachContextListeners(canvas) {
    this._detachContextListeners();
    this._onContextLost = (ev) => {
      if (ev && typeof ev.preventDefault === 'function') {
        ev.preventDefault();
      }
      this.contextLost = true;
      this.active = false;
      this.fallbackReason = 'webgl_context_lost';
    };
    this._onContextRestored = () => {
      if (this.destroyed || !this.app) return;
      this.contextLost = false;
      // 上下文恢复后强制重新上传常驻纹理与区块显存纹理
      try {
        this._glowTexture?.source?.update?.();
        this._shadowTexture?.source?.update?.();
        for (const entry of this._chunkCache.values()) {
          entry.source?.update?.();
        }
        for (let i = 0; i < this._trackedTextures.length; i++) {
          const ref = this._trackedTextures[i];
          const tex = typeof ref?.deref === 'function' ? ref.deref() : ref;
          if (tex && !tex.destroyed && tex.source) {
            tex.source.update();
          }
        }
        this.active = true;
        this.fallbackReason = null;
      } catch (err) {
        this.active = false;
        this.fallbackReason = `webgl_restore_failed:${err?.message || err}`;
      }
    };
    canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
  }

  _detachContextListeners() {
    if (!this.canvas) return;
    if (this._onContextLost) {
      this.canvas.removeEventListener('webglcontextlost', this._onContextLost, false);
      this._onContextLost = null;
    }
    if (this._onContextRestored) {
      this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored, false);
      this._onContextRestored = null;
    }
  }

  _cleanupFailedInit() {
    this._detachContextListeners();
    if (this.app) {
      try { this.app.destroy(false, { children: true, texture: false }); } catch (_) {}
      this.app = null;
    }
    this.canvas = null;
  }

  isActive() {
    return this.active && !this.contextLost && !this.destroyed && Boolean(this.app);
  }

  resize(w, h, resolution = this.resolution) {
    const nextW = Math.max(1, Math.floor(Number(w) || 0));
    const nextH = Math.max(1, Math.floor(Number(h) || 0));
    const nextRes = Math.max(1, Math.min(2, Number(resolution) || 1));
    if (nextW <= 0 || nextH <= 0) return false;

    if (!this.isActive()) {
      this.width = nextW;
      this.height = nextH;
      this.resolution = nextRes;
      return false;
    }

    if (nextW === this.width && nextH === this.height && nextRes === this.resolution) {
      return true;
    }

    try {
      if (this.app.renderer.resolution !== nextRes) {
        this.app.renderer.resolution = nextRes;
      }
      this.app.renderer.resize(nextW, nextH);
      this.width = nextW;
      this.height = nextH;
      this.resolution = nextRes;
      if (this._ambientSprite) {
        this._ambientSprite.width = nextW;
        this._ambientSprite.height = nextH;
      }
      return true;
    } catch (err) {
      this.active = false;
      this.fallbackReason = `resize_failed:${err?.message || err}`;
      return false;
    }
  }

  /**
   * 帧首同步镜头矩阵并复位全部零 GC 对象池计数器。
   * camX / camY 为世界空间镜头中心坐标（与 renderer.js 完全对齐），zoom 为缩放比。
   */
  beginFrame(camX, camY, zoom = 1, shakeX = 0, shakeY = 0) {
    if (!this.isActive()) return false;

    this._frameStartMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    this._inFrame = true;
    this._frameId += 1;
    this._chunkUploadsThisFrame = 0;
    this._entityNeedsSort = false;

    const safeZoom = (Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
    const inv = safeZoom * (this.resolution || 1);
    const safeCamX = Number.isFinite(camX) ? (Math.round(camX * inv) / inv) : 0;
    const safeCamY = Number.isFinite(camY) ? (Math.round(camY * inv) / inv) : 0;
    const sx = Number.isFinite(shakeX) ? Math.round(shakeX) : 0;
    const sy = Number.isFinite(shakeY) ? Math.round(shakeY) : 0;
    const halfW = Math.floor(this.width * 0.5) + sx;
    const halfH = Math.floor(this.height * 0.5) + sy;

    // 统一设备像素对齐世界变换（同步 worldContainer 与 emissiveWorldContainer）
    const wc = this.worldContainer;
    wc.position.set(halfW, halfH);
    wc.scale.set(safeZoom, safeZoom);
    wc.pivot.set(safeCamX, safeCamY);
    if (this.emissiveWorldContainer) {
      this.emissiveWorldContainer.position.set(halfW, halfH);
      this.emissiveWorldContainer.scale.set(safeZoom, safeZoom);
      this.emissiveWorldContainer.pivot.set(safeCamX, safeCamY);
    }

    // O(1) 复位全部精灵池游标（不遍历容量，多余精灵在 endFrame 精准隐藏）
    const p = this._pools;
    p.water.beginFrame();
    p.ground.beginFrame();
    p.shadows.beginFrame();
    p.entities.beginFrame();
    p.fx.beginFrame();
    p.glow.beginFrame();
    p.emissive.beginFrame();

    // 交换可见区块列表：仅隐藏上帧可见的 6~12 块（避免扫描全部 48 块 LRU）
    const prev = this._prevVisibleChunkSprites;
    const curr = this._visibleChunkSprites;
    for (let i = 0; i < curr.length; i++) {
      prev.push(curr[i]);
    }
    curr.length = 0;
    for (let i = 0; i < prev.length; i++) {
      prev[i].visible = false;
    }
    prev.length = 0;

    return true;
  }

  /**
   * 绑定/上传并显示一块 16×16（512×512px）静态地形区块显存纹理。
   * - 命中 LRU 且 revision 未变：0 显存上传，仅 O(1) 刷新位置与可见性。
   * - revision 变更且画布同尺寸：就地调用 source.update()（WebGL texSubImage2D），零 Texture 重建。
   * - 超出 maxChunks（默认 48）：自动驱逐最久未用区块并 destroy(true) 彻底释放显存。
   *
   * @param {string} key 区块唯一键（如 `${worldId}:${cx}:${cy}`）
   * @param {string|number} revision 区块内容签名或版本号
   * @param {HTMLCanvasElement|Function} canvasOrBaker 已烘焙的离屏画布，或延迟烘焙函数 `(canvas, ctx) => HTMLCanvasElement|void`
   * @param {number} wx 区块左上角世界坐标 X
   * @param {number} wy 区块左上角世界坐标 Y
   * @param {number|null} [width=null] 可选覆盖绘制宽度（默认使用画布像素宽）
   * @param {number|null} [height=null] 可选覆盖绘制高度（默认使用画布像素高）
   */
  drawChunkTexture(key, revision, canvasOrBaker, wx, wy, width = null, height = null) {
    if (!this._inFrame || !this.isActive() || key == null) return false;
    const chunkKey = String(key);
    let entry = this._chunkCache.get(chunkKey);

    if (entry) {
      // LRU 刷新至尾部
      this._chunkCache.delete(chunkKey);
      this._chunkCache.set(chunkKey, entry);
      entry.lastFrameUsed = this._frameId;

      const isFn = typeof canvasOrBaker === 'function';
      const externalCanvas = !isFn ? this._unwrapCanvas(canvasOrBaker) : null;
      const revChanged = entry.revision !== revision;
      const canvasSwapped = Boolean(externalCanvas && externalCanvas !== entry.canvas);

      if (revChanged || canvasSwapped) {
        if (isFn) {
          this._bakeIntoEntry(entry, canvasOrBaker);
        } else if (externalCanvas) {
          this._updateEntryFromCanvas(entry, externalCanvas, false);
        }
        entry.revision = revision;
        this._chunkUploadsThisFrame += 1;
        this._chunkUploadsTotal += 1;
      }
    } else {
      // 未命中缓存：必要时执行 LRU 显存驱逐
      if (this._chunkCache.size >= this.maxChunks) {
        this._evictOldestChunk();
      }
      entry = this._createChunkEntry(chunkKey, revision, canvasOrBaker);
      if (!entry) return false;
      entry.lastFrameUsed = this._frameId;
      this._chunkCache.set(chunkKey, entry);
      this._chunkUploadsThisFrame += 1;
      this._chunkUploadsTotal += 1;
    }

    const sp = entry.sprite;
    const posX = Number.isFinite(wx) ? wx : 0;
    const posY = Number.isFinite(wy) ? wy : 0;
    if (sp.position.x !== posX || sp.position.y !== posY) {
      sp.position.set(posX, posY);
    }
    const texW = entry.texture.orig.width || entry.canvas.width || this.chunkPixelSize;
    const texH = entry.texture.orig.height || entry.canvas.height || this.chunkPixelSize;
    const targetW = (width !== null && width > 0) ? width : texW;
    const targetH = (height !== null && height > 0) ? height : texH;
    const sx = targetW / texW;
    const sy = targetH / texH;
    if (sp.scale.x !== sx || sp.scale.y !== sy) {
      sp.scale.set(sx, sy);
    }

    if (!sp.visible) {
      sp.visible = true;
      this._visibleChunkSprites.push(sp);
    }
    return true;
  }

  _unwrapCanvas(canvasOrObj) {
    if (!canvasOrObj) return null;
    if (isCanvasLike(canvasOrObj)) return canvasOrObj;
    if (canvasOrObj.canvas && isCanvasLike(canvasOrObj.canvas)) return canvasOrObj.canvas;
    return null;
  }

  _acquireOwnedChunkCanvas() {
    if (this._freeChunkCanvases.length > 0) {
      return this._freeChunkCanvases.pop();
    }
    return createOffscreenCanvas(this.chunkPixelSize, this.chunkPixelSize);
  }

  _createChunkSource(canvas) {
    return new PIXI.CanvasSource({
      resource: canvas,
      scaleMode: 'nearest',
      autoGenerateMipmaps: false,
      addressMode: 'clamp-to-edge',
      autoGarbageCollect: false,
      resolution: 1,
    });
  }

  _createChunkEntry(key, revision, canvasOrBaker) {
    let canvas = null;
    let ownedCanvas = false;

    if (typeof canvasOrBaker === 'function') {
      const scratch = this._acquireOwnedChunkCanvas();
      if (!scratch) return null;
      const ctx = scratch.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, scratch.width, scratch.height);
      }
      const returned = canvasOrBaker(scratch, ctx);
      const unwrapped = this._unwrapCanvas(returned);
      if (unwrapped && unwrapped !== scratch) {
        this._freeChunkCanvases.push(scratch);
        canvas = unwrapped;
        ownedCanvas = false;
      } else {
        canvas = scratch;
        ownedCanvas = true;
      }
    } else {
      canvas = this._unwrapCanvas(canvasOrBaker);
      if (!canvas) return null;
    }

    const source = this._createChunkSource(canvas);
    const texture = new PIXI.Texture({ source });
    const sprite = new PIXI.Sprite(texture);
    sprite.visible = false;
    sprite.eventMode = 'none';
    sprite.interactiveChildren = false;
    sprite.roundPixels = false;
    this.chunkLayer.addChild(sprite);

    return {
      key,
      revision,
      canvas,
      ownedCanvas,
      source,
      texture,
      sprite,
      lastFrameUsed: this._frameId,
    };
  }

  _bakeIntoEntry(entry, bakerFn) {
    let targetCanvas = entry.ownedCanvas ? entry.canvas : this._acquireOwnedChunkCanvas();
    if (!targetCanvas) return;
    const ctx = targetCanvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    }
    const returned = bakerFn(targetCanvas, ctx);
    const unwrapped = this._unwrapCanvas(returned);
    if (unwrapped && unwrapped !== targetCanvas) {
      if (!entry.ownedCanvas) {
        this._freeChunkCanvases.push(targetCanvas);
      }
      this._updateEntryFromCanvas(entry, unwrapped, false);
    } else {
      this._updateEntryFromCanvas(entry, targetCanvas, true);
    }
  }

  _updateEntryFromCanvas(entry, nextCanvas, nextOwned) {
    if (!nextCanvas) return;
    const sameSize = entry.source
      && nextCanvas.width === entry.source.pixelWidth
      && nextCanvas.height === entry.source.pixelHeight;

    if (entry.canvas === nextCanvas && sameSize) {
      // 最快路径：直接原位 texSubImage2D 刷新显存
      entry.source.update();
      return;
    }

    if (entry.ownedCanvas && entry.canvas && entry.canvas !== nextCanvas) {
      if (this._freeChunkCanvases.length < this.maxChunks) {
        this._freeChunkCanvases.push(entry.canvas);
      }
    }

    if (sameSize && entry.source) {
      // 同尺寸替换画布源：复用既有 Texture 与 GPU 纹理对象，零重建！
      entry.source.resource = nextCanvas;
      entry.source.update();
      entry.canvas = nextCanvas;
      entry.ownedCanvas = nextOwned;
      return;
    }

    // 尺寸改变：重建 Texture 并彻底释放旧显存
    const oldTex = entry.texture;
    const nextSource = this._createChunkSource(nextCanvas);
    const nextTex = new PIXI.Texture({ source: nextSource });
    entry.sprite.texture = nextTex;
    entry.source = nextSource;
    entry.texture = nextTex;
    entry.canvas = nextCanvas;
    entry.ownedCanvas = nextOwned;
    if (oldTex) {
      try { oldTex.destroy(true); } catch (_) {}
    }
  }

  _evictOldestChunk() {
    let victimKey = null;
    let victim = null;
    for (const [k, entry] of this._chunkCache) {
      if (entry.lastFrameUsed !== this._frameId) {
        victimKey = k;
        victim = entry;
        break;
      }
    }
    if (!victim) {
      const first = this._chunkCache.entries().next().value;
      if (!first) return;
      victimKey = first[0];
      victim = first[1];
    }
    this._destroyChunkEntry(victimKey, victim);
    this._chunkEvictionsTotal += 1;
  }

  _destroyChunkEntry(key, entry) {
    this._chunkCache.delete(key);
    if (!entry) return;
    if (entry.sprite) {
      entry.sprite.visible = false;
      if (entry.sprite.parent) {
        entry.sprite.parent.removeChild(entry.sprite);
      }
      try { entry.sprite.destroy({ texture: false }); } catch (_) {}
    }
    if (entry.texture) {
      try { entry.texture.destroy(true); } catch (_) {}
    }
    if (entry.ownedCanvas && entry.canvas && this._freeChunkCanvases.length < this.maxChunks) {
      this._freeChunkCanvases.push(entry.canvas);
    }
  }

  invalidateChunk(key) {
    if (key == null) return false;
    const chunkKey = String(key);
    const entry = this._chunkCache.get(chunkKey);
    if (!entry) return false;
    this._destroyChunkEntry(chunkKey, entry);
    return true;
  }

  clearChunkCache() {
    for (const [k, entry] of Array.from(this._chunkCache.entries())) {
      this._destroyChunkEntry(k, entry);
    }
    this._visibleChunkSprites.length = 0;
    this._prevVisibleChunkSprites.length = 0;
  }

  /**
   * 共享 WeakMap<HTMLCanvasElement, PIXI.Texture> 获取/上传精灵纹理（scaleMode: 'nearest'）。
   */
  _getOrCreateSpriteTexture(canvasSrc, opts = null) {
    if (!canvasSrc) return null;
    if (canvasSrc instanceof PIXI.Texture) {
      return canvasSrc;
    }

    let baseTex = this._spriteTexCache.get(canvasSrc);
    if (!baseTex) {
      if (!isCanvasLike(canvasSrc)) return null;
      const source = new PIXI.CanvasSource({
        resource: canvasSrc,
        scaleMode: 'nearest',
        autoGenerateMipmaps: false,
        addressMode: 'clamp-to-edge',
        autoGarbageCollect: false,
        resolution: 1,
      });
      baseTex = new PIXI.Texture({ source });
      this._spriteTexCache.set(canvasSrc, baseTex);
      this._spriteTexturesCachedCount += 1;
      if (typeof WeakRef !== 'undefined') {
        this._trackedTextures.push(new WeakRef(baseTex));
      } else {
        this._trackedTextures.push(baseTex);
      }
    } else if (opts && opts.dirty && baseTex.source) {
      baseTex.source.update();
    }

    // 支持可选精灵图集子矩形裁剪（按子框键二次缓存，零每帧 new Texture()）
    if (opts && opts.srcW > 0 && opts.srcH > 0) {
      const sx = opts.srcX | 0;
      const sy = opts.srcY | 0;
      const sw = opts.srcW | 0;
      const sh = opts.srcH | 0;
      let subMap = this._subFrameTexCache.get(canvasSrc);
      if (!subMap) {
        subMap = new Map();
        this._subFrameTexCache.set(canvasSrc, subMap);
      }
      const subKey = `${sx},${sy},${sw},${sh}`;
      let subTex = subMap.get(subKey);
      if (!subTex) {
        if (subMap.size >= MAX_SUBFRAME_CACHE) {
          const oldest = subMap.entries().next().value;
          if (oldest) {
            try { oldest[1].destroy(false); } catch (_) {}
            subMap.delete(oldest[0]);
          }
        }
        subTex = new PIXI.Texture({
          source: baseTex.source,
          frame: new PIXI.Rectangle(sx, sy, sw, sh),
        });
        subMap.set(subKey, subTex);
      }
      return subTex;
    }

    return baseTex;
  }

  invalidateSpriteTexture(canvasSrc) {
    if (!canvasSrc) return false;
    const tex = this._spriteTexCache.get(canvasSrc);
    if (!tex || !tex.source) return false;
    tex.source.update();
    return true;
  }

  _parseTint(colorVal) {
    if (colorVal === undefined || colorVal === null) return 0xffffff;
    if (typeof colorVal === 'number') {
      return Number.isFinite(colorVal) ? ((colorVal >>> 0) & 0xffffff) : 0xffffff;
    }
    if (typeof colorVal !== 'string') return 0xffffff;

    const cached = this._tintCache.get(colorVal);
    if (cached !== undefined) return cached;

    let parsed = 0xffffff;
    const trimmed = colorVal.trim();
    if (trimmed.charCodeAt(0) === 35) { // '#'
      if (trimmed.length === 7) {
        const n = parseInt(trimmed.slice(1), 16);
        if (Number.isFinite(n)) parsed = n & 0xffffff;
      } else if (trimmed.length === 4) {
        const r = parseInt(trimmed[1], 16);
        const g = parseInt(trimmed[2], 16);
        const b = parseInt(trimmed[3], 16);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          parsed = ((r * 17) << 16) | ((g * 17) << 8) | (b * 17);
        }
      } else if (trimmed.length === 9) {
        const n = parseInt(trimmed.slice(1, 7), 16);
        if (Number.isFinite(n)) parsed = n & 0xffffff;
      }
    } else if (trimmed.startsWith('0x') || trimmed.startsWith('0X')) {
      const n = parseInt(trimmed.slice(2), 16);
      if (Number.isFinite(n)) parsed = n & 0xffffff;
    } else {
      try {
        parsed = PIXI.Color.shared.setValue(trimmed).toNumber() & 0xffffff;
      } catch (_) {
        parsed = 0xffffff;
      }
    }

    if (this._tintCache.size >= MAX_TINT_CACHE) {
      this._tintCache.clear();
    }
    this._tintCache.set(colorVal, parsed);
    return parsed;
  }

  /**
   * 零 GC 向指定渲染层提交一个精灵实例。
   * @param {number|string} layer 0/'water' | 1/'ground' | 2/'entities' | 3/'fx'
   * @param {HTMLCanvasElement|PIXI.Texture} canvasSrc 精灵源画布或纹理
   * @param {number} x 世界坐标 X
   * @param {number} y 世界坐标 Y
   * @param {number} [w] 目标世界宽度（缺省取源纹理宽度）
   * @param {number} [h] 目标世界高度（缺省取源纹理高度）
   * @param {object|null} [opts] 可选：{ alpha, tint, rotation, anchorX, anchorY, centered, flipX, flipY, blendMode, sortY, zIndex, dirty, srcX, srcY, srcW, srcH }
   */
  pushSprite(layer, canvasSrc, x, y, w = 0, h = 0, opts = null) {
    if (!this._inFrame || !this.isActive() || !canvasSrc) return false;

    const tex = this._getOrCreateSpriteTexture(canvasSrc, opts);
    if (!tex) return false;

    const layerIdx = resolveLayerIndex(layer);
    const pool = this._layerPools[layerIdx];
    const sp = pool.acquire();
    if (!sp) return false;

    if (sp.texture !== tex) {
      sp.texture = tex;
    }

    const texW = tex.orig.width || 1;
    const texH = tex.orig.height || 1;
    const targetW = (w > 0) ? w : texW;
    const targetH = (h > 0) ? h : texH;

    if (!opts) {
      // 最热快路径：无特殊变换选项时零分支开销
      if (sp.anchor.x !== 0 || sp.anchor.y !== 0) sp.anchor.set(0, 0);
      sp.position.set(x, y);
      sp.scale.set(targetW / texW, targetH / texH);
      if (sp.rotation !== 0) sp.rotation = 0;
      if (sp.alpha !== 1) sp.alpha = 1;
      if (sp.tint !== 0xffffff) sp.tint = 0xffffff;
      if (sp.blendMode !== 'normal') sp.blendMode = 'normal';
      return true;
    }

    const ax = opts.anchorX !== undefined ? opts.anchorX : (opts.centered ? 0.5 : 0);
    const ay = opts.anchorY !== undefined ? opts.anchorY : (opts.centered ? 0.5 : 0);
    if (sp.anchor.x !== ax || sp.anchor.y !== ay) {
      sp.anchor.set(ax, ay);
    }

    let sx = targetW / texW;
    let sy = targetH / texH;
    let posX = x;
    let posY = y;
    if (opts.flipX) {
      sx = -sx;
      if (ax !== 0.5) posX += (1 - 2 * ax) * targetW;
    }
    if (opts.flipY) {
      sy = -sy;
      if (ay !== 0.5) posY += (1 - 2 * ay) * targetH;
    }

    sp.position.set(posX, posY);
    sp.scale.set(sx, sy);

    const rot = opts.rotation || 0;
    if (sp.rotation !== rot) sp.rotation = rot;

    const alpha = opts.alpha !== undefined ? clamp01(opts.alpha) : 1;
    if (sp.alpha !== alpha) sp.alpha = alpha;

    const tint = opts.tint !== undefined ? this._parseTint(opts.tint) : 0xffffff;
    if (sp.tint !== tint) sp.tint = tint;

    const blend = opts.blendMode || 'normal';
    if (sp.blendMode !== blend) sp.blendMode = blend;

    if (layerIdx === LAYER_ENTITY && (opts.sortY !== undefined || opts.zIndex !== undefined)) {
      const z = opts.sortY !== undefined ? opts.sortY : opts.zIndex;
      if (sp.zIndex !== z) sp.zIndex = z;
      this._entityNeedsSort = true;
    }
    return true;
  }

  /**
   * 提交接地接触软影 / 斜向日照椭圆投影（零 CPU 路径填充）。
   */
  pushShadow(x, y, rx, ry, alpha = 0.28, opts = null) {
    if (!this._inFrame || !this.isActive()) return false;
    if (!(rx > 0) || !(ry > 0) || !(alpha > 0.002)) return false;

    const sp = this._pools.shadows.acquire();
    if (!sp) return false;

    const tex = this._shadowTexture;
    if (sp.texture !== tex) sp.texture = tex;
    if (sp.anchor.x !== 0.5 || sp.anchor.y !== 0.5) sp.anchor.set(0.5, 0.5);

    const texW = tex.orig.width || 64;
    const texH = tex.orig.height || 64;
    sp.position.set(x, y);
    sp.scale.set((rx * 2) / texW, (ry * 2) / texH);

    const a = clamp01(alpha);
    if (sp.alpha !== a) sp.alpha = a;

    const rot = opts?.rotation || 0;
    if (sp.rotation !== rot) sp.rotation = rot;

    const skewX = opts?.skewX || 0;
    if (sp.skew.x !== skewX) sp.skew.x = skewX;
    return true;
  }

  /**
   * 提交真 GPU 硬件加法光晕（128×128 预烘焙白色径向柔光 + tint + blendMode='add'，0 次 CPU 渐变）。
   */
  pushGlow(x, y, radius, tintHex = 0xffe4a0, alpha = 0.35) {
    if (!this._inFrame || !this.isActive()) return false;
    if (!(radius > 0) || !(alpha > 0.002)) return false;

    const sp = this._pools.glow.acquire();
    if (!sp) return false;

    const tex = this._glowTexture;
    if (sp.texture !== tex) sp.texture = tex;
    if (sp.anchor.x !== 0.5 || sp.anchor.y !== 0.5) sp.anchor.set(0.5, 0.5);
    if (sp.blendMode !== 'add') sp.blendMode = 'add';

    const texW = tex.orig.width || 128;
    const scale = (radius * 2) / texW;
    sp.position.set(x, y);
    sp.scale.set(scale, scale);

    const tint = this._parseTint(tintHex);
    if (sp.tint !== tint) sp.tint = tint;

    const a = clamp01(alpha);
    if (sp.alpha !== a) sp.alpha = a;
    return true;
  }

  /**
   * 提交自发光像素蒙版精灵（绘制于 screenContainer 暗夜罩之上，采用 blendMode='normal' 杜绝挖空区过曝发白）。
   */
  pushEmissive(canvasSrc, x, y, w = 0, h = 0, alpha = 1, opts = null) {
    if (!this._inFrame || !this.isActive() || !canvasSrc) return false;
    const a = clamp01(alpha);
    if (a <= 0.002) return false;

    const tex = this._getOrCreateSpriteTexture(canvasSrc, opts);
    if (!tex) return false;

    const sp = this._pools.emissive.acquire();
    if (!sp) return false;

    if (sp.texture !== tex) sp.texture = tex;
    const texW = tex.orig.width || 1;
    const texH = tex.orig.height || 1;
    const targetW = (w > 0) ? w : texW;
    const targetH = (h > 0) ? h : texH;

    const ax = opts && opts.anchorX !== undefined ? opts.anchorX : 0;
    const ay = opts && opts.anchorY !== undefined ? opts.anchorY : 0;
    if (sp.anchor.x !== ax || sp.anchor.y !== ay) sp.anchor.set(ax, ay);

    sp.position.set(x, y);
    sp.scale.set(targetW / texW, targetH / texH);

    const rot = (opts && opts.rotation) || 0;
    if (sp.rotation !== rot) sp.rotation = rot;
    if (sp.alpha !== a) sp.alpha = a;

    const tint = (opts && opts.tint !== undefined) ? this._parseTint(opts.tint) : 0xffffff;
    if (sp.tint !== tint) sp.tint = tint;
    if (sp.blendMode !== 'normal') sp.blendMode = 'normal';
    return true;
  }

  /**
   * 设置全屏 GPU 昼夜/黄昏/血月氛围调色罩。
   */
  setAmbientOverlay(colorHex, alpha = 0, blendMode = 'normal') {
    if (!this._ambientSprite) return false;
    const a = clamp01(Number(alpha) || 0);
    if (a <= 0.001) {
      if (this._ambientSprite.visible) this._ambientSprite.visible = false;
      this._ambientSprite.alpha = 0;
      return true;
    }
    const sp = this._ambientSprite;
    sp.visible = true;
    sp.width = this.width;
    sp.height = this.height;
    sp.tint = this._parseTint(colorHex);
    sp.alpha = a;
    const bm = blendMode || 'normal';
    if (sp.blendMode !== bm) sp.blendMode = bm;
    return true;
  }

  /**
   * 立即清空 GPU 画布为全透明（用于切入全屏独立画布模式如星际舰队决战，防底层残影）。
   */
  clear() {
    if (!this.isActive()) return false;
    const p = this._pools;
    p.water.hideAll();
    p.ground.hideAll();
    p.shadows.hideAll();
    p.entities.hideAll();
    p.fx.hideAll();
    p.glow.hideAll();
    p.emissive.hideAll();
    for (let i = 0; i < this._visibleChunkSprites.length; i++) {
      this._visibleChunkSprites[i].visible = false;
    }
    this._visibleChunkSprites.length = 0;
    if (this._ambientSprite) this._ambientSprite.visible = false;
    try {
      this.app.render();
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * 收拢未使用精灵并执行单次 WebGL2 GPU 提交渲染。
   */
  endFrame() {
    if (!this._inFrame || !this.isActive()) {
      this._inFrame = false;
      return false;
    }

    const p = this._pools;
    p.water.endFrame();
    p.ground.endFrame();
    p.shadows.endFrame();
    p.entities.endFrame();
    p.fx.endFrame();
    p.glow.endFrame();
    p.emissive.endFrame();

    // 仅当本帧存在显式 sortY/zIndex 时启用实体层排序，预排序提交零开销！
    if (this._entityNeedsSort) {
      if (!this.entityLayer.sortableChildren) this.entityLayer.sortableChildren = true;
      this.entityLayer.sortDirty = true;
      this._entityWasSorted = true;
    } else if (this._entityWasSorted) {
      this.entityLayer.sortableChildren = false;
      this._entityWasSorted = false;
    }

    try {
      this.app.render();
    } catch (err) {
      this._inFrame = false;
      this.active = false;
      this.fallbackReason = `render_failed:${err?.message || err}`;
      return false;
    }

    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const dtMs = Math.max(0, now - this._frameStartMs);
    this._lastFrameMs = dtMs;
    this._emaSamples += 1;
    if (this._emaSamples === 1) {
      this._avgFrameMs = dtMs;
      this._maxFrameMs = dtMs;
    } else {
      const k = Math.min(0.08, 1 / this._emaSamples);
      this._avgFrameMs = this._avgFrameMs * (1 - k) + dtMs * k;
      if (dtMs > this._maxFrameMs) this._maxFrameMs = dtMs;
    }

    this._inFrame = false;
    return true;
  }

  getStats() {
    const p = this._pools;
    const waterUsed = p ? p.water.used : 0;
    const groundUsed = p ? p.ground.used : 0;
    const shadowUsed = p ? p.shadows.used : 0;
    const entityUsed = p ? p.entities.used : 0;
    const fxUsed = p ? p.fx.used : 0;
    const glowUsed = p ? p.glow.used : 0;
    const emissiveUsed = p ? p.emissive.used : 0;
    const poolCapacity = p
      ? (p.water.capacity + p.ground.capacity + p.shadows.capacity + p.entities.capacity + p.fx.capacity + p.glow.capacity + p.emissive.capacity)
      : 0;

    return {
      active: this.isActive(),
      contextLost: this.contextLost,
      destroyed: this.destroyed,
      backend: this.backend,
      pixiVersion: PIXI.VERSION || '8.x',
      fallbackReason: this.fallbackReason,
      viewportWidth: this.width,
      viewportHeight: this.height,
      resolution: this.resolution,
      frameId: this._frameId,
      lastFrameMs: Number(this._lastFrameMs.toFixed(3)),
      avgFrameMs: Number(this._avgFrameMs.toFixed(3)),
      maxFrameMs: Number(this._maxFrameMs.toFixed(3)),
      chunksCached: this._chunkCache.size,
      maxChunks: this.maxChunks,
      chunksVisible: this._visibleChunkSprites.length,
      chunkUploadsThisFrame: this._chunkUploadsThisFrame,
      chunkUploadsTotal: this._chunkUploadsTotal,
      chunkEvictionsTotal: this._chunkEvictionsTotal,
      spritesThisFrame: waterUsed + groundUsed + shadowUsed + entityUsed + fxUsed + glowUsed + emissiveUsed,
      layerCounts: {
        water: waterUsed,
        ground: groundUsed,
        shadows: shadowUsed,
        entities: entityUsed,
        fx: fxUsed,
        glow: glowUsed,
        emissive: emissiveUsed,
      },
      poolCapacity,
      spriteTexturesCached: this._spriteTexturesCachedCount,
    };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.active = false;
    this._inFrame = false;

    this._detachContextListeners();
    this.clearChunkCache();
    this._freeChunkCanvases.length = 0;

    for (let i = 0; i < this._trackedTextures.length; i++) {
      const ref = this._trackedTextures[i];
      const tex = typeof ref?.deref === 'function' ? ref.deref() : ref;
      if (tex && !tex.destroyed) {
        try { tex.destroy(true); } catch (_) {}
      }
    }
    this._trackedTextures.length = 0;
    this._spriteTexturesCachedCount = 0;
    this._tintCache.clear();

    if (this._glowTexture) {
      try { this._glowTexture.destroy(true); } catch (_) {}
      this._glowTexture = null;
    }
    if (this._shadowTexture) {
      try { this._shadowTexture.destroy(true); } catch (_) {}
      this._shadowTexture = null;
    }

    if (this._pools) {
      this._pools.water.destroy();
      this._pools.ground.destroy();
      this._pools.shadows.destroy();
      this._pools.entities.destroy();
      this._pools.fx.destroy();
      this._pools.glow.destroy();
      this._pools.emissive.destroy();
      this._pools = null;
      this._layerPools = null;
    }

    if (this.app) {
      try {
        this.app.destroy(false, { children: true, texture: false });
      } catch (_) {}
      this.app = null;
    }

    this.worldContainer = null;
    this.screenContainer = null;
    this.emissiveWorldContainer = null;
    this.waterLayer = null;
    this.chunkLayer = null;
    this.groundLayer = null;
    this.shadowLayer = null;
    this.entityLayer = null;
    this.fxLayer = null;
    this.glowLayer = null;
    this._ambientSprite = null;
    this.canvas = null;
  }
}

export default GpuWorldRenderer;
