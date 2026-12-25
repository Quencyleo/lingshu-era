/**
 * 《灵枢纪元：万象宗门》核心数据结构与渐进式扩展底座类型声明
 * 保持浏览器原生 ES Module 零编译直跑，同时为 VS Code / Cursor / Antigravity 提供完整 JSDoc 智能补全。
 */

export type WorldLayerId = 'surface' | 'cavern' | 'cavern_z2' | 'cavern_z3' | 'siege';

export interface ActiveBuffInstance {
  id: string;
  stacks: number;
  remaining: number;
  duration: number;
  data?: Record<string, unknown>;
}

export interface CharacterAppearanceGenes {
  seed?: number;
  bodyType: string;
  faceShape: string;
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  eyebrow: string;
  eyeShape: string;
  eyeColor: string;
  facialMark: string;
  outfit: string;
  xenotypeId?: string;
}

export interface Player {
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  qi: number;
  maxQi: number;
  cult: number;
  realm: number;
  daoPoints: number;
  daoSkills: string[];
  weapon: string;
  armor: string;
  relic: string | null;
  mountId?: string | null;
  facing: number;
  atkCd: number;
  dashCd: number;
  invuln: number;
  stealth?: boolean;
  swordFlight?: boolean;
  downed?: boolean;
  seatedAtPalace?: boolean;
  appearance?: CharacterAppearanceGenes;
  activeBuffs?: ActiveBuffInstance[];
}

export interface DiscipleNeeds {
  hunger: number;
  rest: number;
  recreation: number;
  comfort: number;
}

export interface Disciple {
  id: string | number;
  name: string;
  role: 'worker' | 'soldier' | 'scholar' | string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  mood: number;
  speed: number;
  level?: number;
  drafted?: boolean;
  dead?: boolean;
  state?: string;
  adulthood?: string;
  childhood?: string;
  traits?: string[];
  skills?: Record<string, number>;
  passions?: Record<string, 0 | 1 | 2>;
  workPriorities?: Record<string, number>;
  needs?: DiscipleNeeds;
  loadout?: { armor?: string | null; rifle?: string | null; ammo?: number };
  appearance?: CharacterAppearanceGenes;
  activeBuffs?: ActiveBuffInstance[];
}

export interface Enemy {
  id?: string | number;
  netId?: string;
  typeId: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  range: number;
  ranged?: boolean;
  isBoss?: boolean;
  isGuardian?: boolean;
  aggro?: boolean;
  canCapture?: boolean;
  behavior?: string;
  shieldHp?: number;
  shieldUp?: boolean;
  facing?: number;
}

export interface BuildingInstance {
  id: string;
  dir?: 0 | 1 | 2 | 3;
  hp: number;
  maxHp: number;
  blueprint?: boolean;
  buildProgress?: number;
  hostile?: boolean;
  recipeIdx?: number;
  bWidth?: number;
  bHeight?: number;
  opStatus?: 'running' | 'idle' | 'no_power' | 'no_ore' | 'jammed' | string;
  workProgress?: number;
  timer?: number;
  [extraKey: string]: unknown;
}

export interface CropInstance {
  id: string;
  growth: number;
  maxGrowth: number;
  withered?: boolean;
  quality?: 'normal' | 'silver' | 'gold';
}

export interface Tile {
  x: number;
  y: number;
  ground: string;
  tilled?: boolean;
  watered?: boolean;
  moisture?: number;
  overheadMountain?: boolean;
  rock?: { type: string; hp: number; maxHp: number; reserves?: number } | null;
  resource?: { type: string; hp?: number; reserves?: number; forage?: boolean } | null;
  crop?: CropInstance | null;
  building?: BuildingInstance | null;
  buildingPartOf?: { ox: number; oy: number; id: string };
  beltItem?: { item: string; progress: number; fromDir?: number } | null;
}

export interface LingShuWorld {
  seed: number;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  isInfinite?: boolean;
  layerType?: WorldLayerId;
  tiles?: Tile[][];
  _buildingCoords?: Set<string>;
  _cropCoords?: Set<string>;
}

export interface PowerGridSnapshot {
  revision: number;
  priority: 'industry' | 'formation';
  gen: number;
  use: number;
  ratio: number;
  surplus: number;
  industryRatio: number;
  defenseRatio: number;
  otherRatio: number;
  poweredIndustry: boolean;
  poweredDefense: boolean;
  poweredFormation: boolean;
}

// ============================================================================
// Event Bus (js/eventBus.js)
// ============================================================================
export interface StandardGameEventMap {
  'combat:damaged': {
    enemy: Enemy;
    amount: number;
    hpBefore: number;
    hpAfter: number;
    fromPlayer: boolean;
    isCrit: boolean;
    killed: boolean;
    layer: WorldLayerId | string;
  };
  'combat:killed': {
    enemy: Enemy;
    typeId: string | null;
    isBoss: boolean;
    fromPlayer: boolean;
    layer: WorldLayerId | string;
    totalKills: number;
  };
  'building:placed': {
    buildingId: string;
    building: BuildingInstance;
    tile: Tile;
    tx: number;
    ty: number;
    width: number;
    height: number;
    asBlueprint: boolean;
    layer: WorldLayerId | string;
    world?: LingShuWorld;
  };
  'building:removed': {
    buildingId: string;
    building: BuildingInstance;
    tx: number;
    ty: number;
    width: number;
    height: number;
    layer: WorldLayerId | string;
    world?: LingShuWorld;
  };
  'day:started': {
    day: number;
    year: number;
    seasonIdx: number;
    seasonId: string;
    weatherId: string;
  };
  'save:serialize': {
    save: LingShuSavePayload;
    schemaVersion: number;
    ext: Record<string, unknown>;
  };
  'save:hydrate': {
    save: LingShuSavePayload;
    schemaVersion: number;
    ext: Record<string, unknown>;
    migrated: boolean;
    stepsApplied?: string[];
    actionLabel?: string;
  };
  'item:used': {
    itemId: string;
    consumed: boolean;
    result: unknown;
  };
  'buff:applied': {
    entity: Player | Disciple | Record<string, unknown>;
    buffId: string;
    name: string;
    stacks: number;
    remaining: number;
  };
  'buff:expired': {
    entity: Player | Disciple | Record<string, unknown>;
    buffId: string;
    reason: string;
  };
  'incident:triggered': {
    id: string;
    name: string;
    category: string;
    tone: string;
    text: string;
    day: number;
  };
}

export interface EventListenerOptions {
  priority?: number;
  tag?: string;
  once?: boolean;
}

export interface EventEmitMeta {
  readonly event: string;
  readonly timestampMs: number;
}

export interface EventBus {
  on<K extends keyof StandardGameEventMap>(
    eventName: K,
    handler: (payload: StandardGameEventMap[K], meta: EventEmitMeta) => void,
    opts?: EventListenerOptions
  ): () => number;
  on(
    eventName: string,
    handler: (payload: Record<string, any>, meta: EventEmitMeta) => void,
    opts?: EventListenerOptions
  ): () => number;
  once<K extends keyof StandardGameEventMap>(
    eventName: K,
    handler: (payload: StandardGameEventMap[K], meta: EventEmitMeta) => void,
    opts?: EventListenerOptions
  ): () => number;
  once(
    eventName: string,
    handler: (payload: Record<string, any>, meta: EventEmitMeta) => void,
    opts?: EventListenerOptions
  ): () => number;
  off(eventName: string, handler?: Function): number;
  offByTag(tag: string): number;
  emit<K extends keyof StandardGameEventMap>(
    eventName: K,
    payload: StandardGameEventMap[K]
  ): { event: string; delivered: number; errors: number };
  emit(eventName: string, payload?: Record<string, any>): { event: string; delivered: number; errors: number };
  listenerCount(eventName?: string): number;
  eventNames(): string[];
  clear(eventName?: string): number;
  getErrors(): Array<{ event: string; tag: string | null; message: string; timestampMs: number }>;
  clearErrors(): void;
}

// ============================================================================
// Core Registry (js/coreRegistry.js)
// ============================================================================
export interface RegistrationOptions {
  allowOverride?: boolean;
  source?: string;
}

export interface BuildingHookContext {
  world: LingShuWorld;
  tile: Tile;
  building: BuildingInstance;
  tx: number;
  ty: number;
  dt?: number;
  power?: PowerGridSnapshot | null;
  width?: number;
  height?: number;
  asBlueprint?: boolean;
  layer?: WorldLayerId | string;
}

export interface BuildingRenderContext {
  world: LingShuWorld;
  tile: Tile;
  building: BuildingInstance;
  tx: number;
  ty: number;
  px: number;
  py: number;
  fpW: number;
  fpH: number;
  centerX: number;
  centerY: number;
  footBottomY: number;
  elapsed: number;
  poweredOn: boolean;
  lowFx: boolean;
}

export interface BuildingInspectorAction {
  id?: string;
  label: string;
  tone?: '' | 'primary' | 'danger';
  title?: string;
  onClick: (game: LingShuGame, building: BuildingInstance, selection: { kind: string; ref: BuildingInstance; tx: number; ty: number }) => void;
}

export interface BuildingInspectorInfo {
  statusText?: string;
  statusTone?: 'ok' | 'running' | 'idle' | 'warn' | 'critical' | string;
  rows?: Array<{ label: string; value: string | number; progress?: number }>;
  actions?: BuildingInspectorAction[];
}

export interface BuildingBehaviorSpec {
  interactPriority?: number;
  interactVariant?: string | null;
  onPlaced?: (game: LingShuGame, ctx: BuildingHookContext) => void;
  onRemoved?: (game: LingShuGame, ctx: BuildingHookContext) => void;
  onTick?: (game: LingShuGame, ctx: Required<Pick<BuildingHookContext, 'world' | 'tile' | 'building' | 'tx' | 'ty' | 'dt'>> & { power: PowerGridSnapshot | null }) => void;
  getInteractPrompt?: (game: LingShuGame, ctx: BuildingHookContext) => string | false | { label: string; key?: string; prio?: number; variant?: string };
  onInteract?: (game: LingShuGame, ctx: BuildingHookContext) => boolean | void;
  renderOverlay?: (ctx2d: CanvasRenderingContext2D, game: LingShuGame, renderCtx: BuildingRenderContext) => void;
  getInspectorInfo?: (game: LingShuGame, building: BuildingInstance, selection: { kind: string; ref: BuildingInstance; tx: number; ty: number }) => BuildingInspectorInfo | null;
}

export interface ItemEffectSpec {
  usable?: boolean;
  consumeOnUse?: boolean;
  canUse?: (game: LingShuGame, ctx: { itemId: string; [k: string]: unknown }) => boolean | { ok: boolean; reason?: string; message?: string };
  onUse: (game: LingShuGame, ctx: { itemId: string; [k: string]: unknown }) => boolean | { ok?: boolean; reason?: string } | void;
  getTooltip?: (game: LingShuGame, itemId: string) => string;
}

export interface BuffStatModifiers {
  dmgMult?: number;
  dmgBonus?: number;
  defMult?: number;
  defBonus?: number;
  speedMult?: number;
  atkSpeedMult?: number;
  critBonus?: number;
  critMultBonus?: number;
  maxHpBonus?: number;
  maxQiBonus?: number;
  qiRegenBonus?: number;
  workSpeedMult?: number;
}

export interface BuffSpec {
  name: string;
  category?: string;
  maxStacks?: number;
  defaultDuration?: number;
  refreshDuration?: boolean;
  modifiers?: BuffStatModifiers;
  onApply?: (game: LingShuGame, entity: Player | Disciple, instance: ActiveBuffInstance) => void;
  onTick?: (game: LingShuGame, entity: Player | Disciple, instance: ActiveBuffInstance, dt: number) => void;
  onExpire?: (game: LingShuGame, entity: Player | Disciple, instance: ActiveBuffInstance) => void;
  getStatModifiers?: (game: LingShuGame, entity: Player | Disciple, instance: ActiveBuffInstance) => BuffStatModifiers;
}

export interface IncidentContext {
  day: number;
  wealthTotal: number;
  ctr?: { tx: number; ty: number };
  world?: LingShuWorld;
  [k: string]: unknown;
}

export interface IncidentSpec {
  name: string;
  category?: 'boon' | 'wanderer' | 'weather_extreme' | 'anomaly' | 'threat' | 'diplomacy' | string;
  tone?: 'good' | 'warn' | 'danger' | 'info';
  baseWeight?: number;
  minDay?: number;
  minWealth?: number;
  order?: number;
  canFire?: (game: LingShuGame, ctx: IncidentContext) => boolean;
  execute: (game: LingShuGame, ctx: IncidentContext) => { ok?: boolean; text: string; tone?: string } | void;
}

export interface CombatAnimSpec {
  kind?: 'melee_strike' | 'ranged_fire' | 'spell_cast' | 'hit_fx' | string;
  pattern?: string;
  duration?: number;
  hitstop?: number;
  shake?: number;
  color?: string;
  sound?: string | null;
  weaponId?: string | null;
  onTrigger?: (game: LingShuGame, ctx: Record<string, unknown>) => void;
  render?: (ctx2d: CanvasRenderingContext2D, game: LingShuGame, state: Record<string, unknown>) => void;
}

export type AppearanceLayerKind =
  | 'bodyType'
  | 'faceShape'
  | 'skinTone'
  | 'hairStyle'
  | 'hairColor'
  | 'eyebrow'
  | 'eyeShape'
  | 'eyeColor'
  | 'facialMark'
  | 'outfit'
  | 'portrait';

export interface XenotypeSpec {
  name: string;
  desc?: string;
  appearanceLocks?: Partial<CharacterAppearanceGenes>;
  statModifiers?: BuffStatModifiers & { cultMult?: number };
  innateTraits?: string[];
}

// ============================================================================
// Save Migrator & Mod Loader (js/saveMigrator.js)
// ============================================================================
export interface SaveMeta {
  schemaVersion: 5;
  sectName: string;
  playerName: string;
  year: number;
  seasonIdx: number;
  day: number;
  era: number;
  realm: number;
  credits: number;
  disciples: number;
  activeLayer: WorldLayerId;
  playerId: string;
  savedAt: string;
  savedAtMs: number;
  saveRev: number;
}

export interface LingShuSavePayload {
  schemaVersion: 5;
  meta: SaveMeta;
  player: Player;
  disciples: Disciple[];
  enemies: { surface: Enemy[]; cavern: Enemy[] };
  inv: Record<string, number>;
  worlds: { surface: Record<string, unknown>; cavern?: Record<string, unknown> | null };
  ext?: Record<string, { _v: number; data: unknown } | Record<string, unknown>>;
  [section: string]: unknown;
}

export interface ModuleStateSpec<TState = Record<string, unknown>> {
  version?: number;
  defaultState?: (game?: LingShuGame) => TState;
  serialize: (game: LingShuGame) => TState | undefined;
  hydrate: (game: LingShuGame, state: TState, meta: { version: number; fallback?: boolean }) => void;
  validate?: (state: unknown) => boolean;
  migrateNamespace?: (oldState: any, fromVersion: number, toVersion: number) => TState;
}

export interface ModPackManifest {
  id: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
}

export interface DeclarativeModPack extends ModPackManifest {
  buffs?: Array<{ id: string; name: string; category?: string; maxStacks?: number; duration?: number; modifiers?: BuffStatModifiers }>;
  itemEffects?: Array<{ id: string; healHp?: number; restoreQi?: number; grantCult?: number; applyBuff?: string; buffDuration?: number; consumeOnUse?: boolean; toast?: string }>;
  xenotypes?: Array<{ id: string } & XenotypeSpec>;
  appearanceOptions?: Partial<Record<AppearanceLayerKind, Array<{ id: string; name?: string; [k: string]: unknown }>>>;
  incidents?: Array<{ id: string; name: string; category?: string; tone?: 'good' | 'warn'; baseWeight?: number; minDay?: number; minWealth?: number; grantItems?: Record<string, number>; text?: string }>;
}

export interface ScopedModApi {
  readonly modId: string;
  readonly source: string;
  registerBuildingBehavior(id: string, spec: BuildingBehaviorSpec): unknown;
  registerItemEffect(id: string, spec: ItemEffectSpec): unknown;
  registerBuff(id: string, spec: BuffSpec): unknown;
  registerIncident(id: string, spec: IncidentSpec): unknown;
  registerCombatAnim(id: string, spec: CombatAnimSpec): unknown;
  registerAppearanceOption(layer: AppearanceLayerKind, entry: { id: string; [k: string]: unknown }): unknown;
  registerXenotype(id: string, spec: XenotypeSpec): unknown;
  registerModuleState<T = Record<string, unknown>>(subKey: string, spec: ModuleStateSpec<T>): unknown;
}

export interface LingShuGame {
  events: EventBus;
  sectName: string;
  year: number;
  day: number;
  seasonIdx: number;
  timeOfDay: number;
  era: number;
  activeLayer: WorldLayerId;
  controlMode: 'rpg' | 'colony';
  running: boolean;
  speed: number;
  player: Player;
  disciples: Disciple[];
  beasts: Array<Record<string, any>>;
  enemies: Record<string, Enemy[]>;
  inv: Record<string, number>;
  ownedEquip: string[];
  unlockedTechs: string[];
  activePolicies: string[];
  stats: Record<string, any>;
  power: PowerGridSnapshot;
  worlds: {
    surface: LingShuWorld;
    cavern?: LingShuWorld | null;
    siege?: LingShuWorld | null;
  };
  addItem(itemId: string, count?: number): boolean | void;
  hasTech(techId: string): boolean;
  hasPolicy(policyId: string): boolean;
  isUnlocked(systemKey: string): boolean;
  toast(message: string, tone?: 'good' | 'warn' | 'info' | 'danger'): void;
  addLog(message: string, color?: string): void;
  getCurrentWorld(): LingShuWorld;
  getCurrentEnemies(): Enemy[];
  buildSavePayload(): LingShuSavePayload;
}

declare global {
  interface Window {
    game?: LingShuGame;
  }
}
