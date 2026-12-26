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
  gender: 'M' | 'F';
  lineageIdx: number;
  lineage: string;
  bodyIdx: number;
  faceIdx: number;
  skinIdx: number;
  hairIdx: number;
  hairColIdx: number;
  browIdx: number;
  eyeIdx: number;
  eyeColIdx: number;
  featIdx: number;
  outfitIdx: number;
  // 兼容旧版按名称映射字段
  bodyType?: string;
  faceShape?: string;
  skinTone?: string;
  hairStyle?: string;
  hairColor?: string;
  eyebrow?: string;
  eyeShape?: string;
  eyeColor?: string;
  facialMark?: string;
  outfit?: string;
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
  'authority:command': {
    commandId: string;
    domain: string;
    actorId: string;
    mode: 'solo' | 'host' | 'guest_ack' | 'remote_host' | string;
    ok: boolean;
    reason?: string | null;
    reqId?: string;
    payload?: Record<string, unknown>;
    result?: Record<string, unknown>;
  };
  'authority:sync': {
    kind: 'state_sync' | 'enemy_sync' | 'host_snapshot' | 'drop_spawn' | 'drop_claim_ack' | 'host_migrated' | string;
    channelIds?: string[];
    rev?: number;
    patchSeq?: number;
    wasHost?: boolean;
    isNowHost?: boolean;
    prevHostId?: string;
    dropId?: string;
    accepted?: boolean;
  };
  'dev:preset_applied': {
    presetId: string;
    title?: string;
    stageCode?: string;
    category?: string;
    fromTitle?: boolean;
    ok?: boolean;
    result?: Record<string, unknown>;
  };
  'dev:action_executed': {
    actionId: string;
    tab?: string;
    group?: string;
    label?: string;
    params?: Record<string, unknown>;
    coopHostSync?: boolean;
    ok: boolean;
    reason?: string | null;
    result?: Record<string, unknown>;
  };
}

export interface StandardGameEvents {
  readonly COMBAT_DAMAGED: 'combat:damaged';
  readonly COMBAT_KILLED: 'combat:killed';
  readonly BUILDING_PLACED: 'building:placed';
  readonly BUILDING_REMOVED: 'building:removed';
  readonly DAY_STARTED: 'day:started';
  readonly SAVE_SERIALIZE: 'save:serialize';
  readonly SAVE_HYDRATE: 'save:hydrate';
  readonly ITEM_USED: 'item:used';
  readonly BUFF_APPLIED: 'buff:applied';
  readonly BUFF_EXPIRED: 'buff:expired';
  readonly INCIDENT_TRIGGERED: 'incident:triggered';
  readonly AUTHORITY_COMMAND: 'authority:command';
  readonly AUTHORITY_SYNC: 'authority:sync';
  readonly DEV_PRESET_APPLIED: 'dev:preset_applied';
  readonly DEV_ACTION_EXECUTED: 'dev:action_executed';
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
// Extensible Developer Workbench Registry & Runtime Types
// ============================================================================
export interface RegistryCommitResult<TRecord = Record<string, unknown>> {
  ok: boolean;
  duplicate: boolean;
  overridden?: boolean;
  id: string;
  record?: TRecord;
  existing?: TRecord;
}

export interface DevPresetContext {
  presetId?: string;
  fromTitle?: boolean;
  options?: Record<string, unknown>;
  [extraKey: string]: unknown;
}

export interface DevPresetSpec {
  title: string;
  stageCode?: string;
  category?: string;
  summary?: string;
  tags?: string[];
  order?: number;
  allowFromTitle?: boolean;
  apply: (game: LingShuGame, ctx?: DevPresetContext) => Record<string, unknown> | boolean | void;
  source?: string | null;
}

export interface RegisteredDevPreset {
  readonly id: string;
  readonly title: string;
  readonly stageCode: string;
  readonly category: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly order: number;
  readonly seq: number;
  readonly allowFromTitle: boolean;
  readonly apply: (game: LingShuGame, ctx?: DevPresetContext) => Record<string, unknown> | boolean | void;
  readonly source: string;
  readonly overrodeSource: string | null;
}

export interface DevPresetFilter {
  category?: string;
  stageCode?: string;
  tag?: string;
  source?: string;
  allowFromTitle?: boolean;
}

export interface DevActionParamSpec {
  name: string;
  label?: string;
  type?: 'string' | 'number' | 'boolean' | 'select' | string;
  default?: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<string | { value: string | number; label: string }>;
  placeholder?: string;
  [extraKey: string]: unknown;
}

export interface DevActionContext {
  actionId?: string;
  fromTitle?: boolean;
  viaAuthority?: boolean;
  [extraKey: string]: unknown;
}

export interface DevActionSpec {
  tab?: string;
  group?: string;
  label: string;
  tone?: '' | 'primary' | 'good' | 'warn' | 'danger' | 'info' | string;
  desc?: string;
  order?: number;
  allowFromTitle?: boolean;
  coopHostSync?: boolean;
  params?: DevActionParamSpec[];
  run: (game: LingShuGame, params?: Record<string, any>, ctx?: DevActionContext) => Record<string, unknown> | boolean | void;
  source?: string | null;
}

export interface RegisteredDevAction {
  readonly id: string;
  readonly tab: string;
  readonly group: string;
  readonly label: string;
  readonly tone: string;
  readonly desc: string;
  readonly order: number;
  readonly seq: number;
  readonly allowFromTitle: boolean;
  readonly coopHostSync: boolean;
  readonly params: readonly DevActionParamSpec[];
  readonly run: (game: LingShuGame, params?: Record<string, any>, ctx?: DevActionContext) => Record<string, unknown> | boolean | void;
  readonly source: string;
  readonly overrodeSource: string | null;
}

export interface DevActionFilter {
  tab?: string;
  group?: string;
  source?: string;
  allowFromTitle?: boolean;
}

export interface DevOverlayRenderContext {
  world?: LingShuWorld;
  camX?: number;
  camY?: number;
  zoom?: number;
  viewW?: number;
  viewH?: number;
  elapsed?: number;
  layer?: WorldLayerId | string;
  [extraKey: string]: unknown;
}

export interface DevOverlaySpec {
  label: string;
  desc?: string;
  defaultOn?: boolean;
  order?: number;
  renderWorld?: (ctx2d: CanvasRenderingContext2D, game: LingShuGame, renderCtx?: DevOverlayRenderContext) => void;
  renderScreen?: (ctx2d: CanvasRenderingContext2D, game: LingShuGame, renderCtx?: DevOverlayRenderContext) => void;
  source?: string | null;
}

export interface RegisteredDevOverlay {
  readonly id: string;
  readonly label: string;
  readonly desc: string;
  readonly defaultOn: boolean;
  readonly order: number;
  readonly seq: number;
  readonly renderWorld: ((ctx2d: CanvasRenderingContext2D, game: LingShuGame, renderCtx?: DevOverlayRenderContext) => void) | null;
  readonly renderScreen: ((ctx2d: CanvasRenderingContext2D, game: LingShuGame, renderCtx?: DevOverlayRenderContext) => void) | null;
  readonly source: string;
  readonly overrodeSource: string | null;
}

export interface DevOverlayFilter {
  source?: string;
  defaultOn?: boolean;
}

export interface DevBotPeerInstance {
  id: string;
  peerId?: string;
  name: string;
  role?: 'guest' | 'helper' | 'combat' | 'builder' | 'stress' | string;
  mode?: 'local_mock' | 'ws_loopback' | 'follow' | 'patrol' | 'gather' | 'combat' | 'idle' | string;
  connected: boolean;
  layer?: WorldLayerId | string;
  x: number;
  y: number;
  hp?: number;
  maxHp?: number;
  weapon?: string;
  aiState?: string;
  pingMs?: number;
  lastActionAt?: number;
  stats?: Record<string, number>;
  disconnect?: () => void;
  [extraKey: string]: unknown;
}

export interface DevWorkbenchState {
  enabled: boolean;
  open: boolean;
  activeTab: string;
  pinned?: boolean;
  activePresetId?: string | null;
  overlays: Record<string, boolean>;
  flags: Record<string, boolean>;
  botPeers: DevBotPeerInstance[];
  actionHistory?: Array<{
    actionId: string;
    ts: number;
    ok: boolean;
    params?: Record<string, unknown>;
    reason?: string | null;
  }>;
  presetHistory?: Array<{
    presetId: string;
    ts: number;
    ok: boolean;
  }>;
  perf?: {
    fps?: number;
    frameMs?: number;
    updateMs?: number;
    renderMs?: number;
    entities?: number;
    [extraKey: string]: unknown;
  };
  lastError?: string | null;
  [extraKey: string]: unknown;
}

export interface RegistrySnapshot {
  buildingBehaviors: number;
  itemEffects: number;
  buffs: number;
  incidents: number;
  combatAnims: number;
  xenotypes: number;
  appearance: {
    layers: Record<string, number>;
    xenotypes: number;
    estimatedCombinations: number;
  };
  netCommands: number;
  syncChannels: number;
  devPresets: number;
  devActions: number;
  devOverlays: number;
  warningsCount: number;
}

export interface CoreRegistry {
  setNetTransportAdapter(adapter: NetTransportAdapter | null): NetTransportAdapter | null;
  getNetTransportAdapter(): NetTransportAdapter | null;
  setRegistryWarningHandler(fn: ((entry: { domain: string; id: string; message: string; timestampMs: number }) => void) | null): void;
  getRegistryWarnings(): Array<{ domain: string; id: string; message: string; timestampMs: number }>;
  clearRegistryWarnings(): void;
  unregisterEntry(domain: string, id: string): boolean;
  registerBuildingBehavior(id: string, spec: BuildingBehaviorSpec, opts?: RegistrationOptions): RegistryCommitResult;
  getBuildingBehavior(id: string): Record<string, any> | null;
  hasBuildingBehavior(id: string): boolean;
  listBuildingBehaviors(): Array<Record<string, any>>;
  registerItemEffect(id: string, spec: ItemEffectSpec, opts?: RegistrationOptions): RegistryCommitResult;
  getItemEffect(id: string): Record<string, any> | null;
  isRegisteredUsableItem(id: string): boolean;
  triggerRegisteredItemUse(game: LingShuGame, id: string, ctx?: Record<string, unknown>): { handled: boolean; ok: boolean; reason?: string; message?: string | null; result?: unknown };
  registerBuff(id: string, spec: BuffSpec, opts?: RegistrationOptions): RegistryCommitResult;
  getBuff(id: string): Record<string, any> | null;
  listBuffs(): Array<Record<string, any>>;
  applyEntityBuff(game: LingShuGame, entity: Player | Disciple | Record<string, unknown>, buffId: string, opts?: Record<string, unknown>): Record<string, any>;
  removeEntityBuff(game: LingShuGame, entity: Player | Disciple | Record<string, unknown>, buffId: string, reason?: string): boolean;
  hasEntityBuff(entity: Player | Disciple | Record<string, unknown>, buffId: string): boolean;
  tickEntityBuffs(game: LingShuGame, entity: Player | Disciple | Record<string, unknown>, dt: number): void;
  getEntityBuffModifiers(game: LingShuGame, entity: Player | Disciple | Record<string, unknown>): Required<BuffStatModifiers>;
  registerIncident(id: string, spec: IncidentSpec, opts?: RegistrationOptions): RegistryCommitResult;
  getIncident(id: string): Record<string, any> | null;
  listIncidents(filter?: { category?: string; source?: string } | null): Array<Record<string, any>>;
  executeRegisteredIncident(game: LingShuGame, forcedId?: string | null, ctx?: Record<string, unknown>): Record<string, any>;
  registerCombatAnim(id: string, spec: CombatAnimSpec, opts?: RegistrationOptions): RegistryCommitResult;
  getCombatAnim(id: string): Record<string, any> | null;
  listCombatAnims(): Array<Record<string, any>>;
  registerAppearanceOption(layer: AppearanceLayerKind, entry: { id: string; [k: string]: unknown }, opts?: RegistrationOptions): RegistryCommitResult;
  getAppearanceOptions(layer: AppearanceLayerKind): Array<Record<string, any>>;
  registerXenotype(id: string, spec: XenotypeSpec, opts?: RegistrationOptions): RegistryCommitResult;
  getXenotype(id: string): Record<string, any> | null;
  listXenotypes(): Array<Record<string, any>>;
  getAppearanceSchemaSummary(): RegistrySnapshot['appearance'];
  registerNetCommand(id: string, spec: NetCommandSpec, opts?: RegistrationOptions): RegistryCommitResult;
  getNetCommand(id: string): (NetCommandSpec & { id: string }) | null;
  listNetCommands(filter?: { domain?: string; source?: string } | null): Array<NetCommandSpec & { id: string }>;
  hasSimulationAuthority(game: LingShuGame): boolean;
  matchesGuestEscrow(payload: Record<string, any>, cost: Record<string, number>): boolean;
  dispatchNetCommand(game: LingShuGame, id: string, payload?: Record<string, any>, opts?: Record<string, unknown>): NetCommandResult;
  registerSyncChannel<T = unknown>(id: string, spec: SyncChannelSpec<T>, opts?: RegistrationOptions): RegistryCommitResult;
  getSyncChannel(id: string): (SyncChannelSpec & { id: string }) | null;
  listSyncChannels(filter?: { scope?: string; source?: string } | null): Array<SyncChannelSpec & { id: string }>;
  registerDevPreset(id: string, spec: DevPresetSpec, opts?: RegistrationOptions): RegistryCommitResult<RegisteredDevPreset>;
  getDevPreset(id: string): RegisteredDevPreset | null;
  listDevPresets(filter?: DevPresetFilter | null): RegisteredDevPreset[];
  registerDevAction(id: string, spec: DevActionSpec, opts?: RegistrationOptions): RegistryCommitResult<RegisteredDevAction>;
  getDevAction(id: string): RegisteredDevAction | null;
  listDevActions(filter?: DevActionFilter | null): RegisteredDevAction[];
  registerDevOverlay(id: string, spec: DevOverlaySpec, opts?: RegistrationOptions): RegistryCommitResult<RegisteredDevOverlay>;
  getDevOverlay(id: string): RegisteredDevOverlay | null;
  listDevOverlays(filter?: DevOverlayFilter | null): RegisteredDevOverlay[];
  getRegistrySnapshot(): RegistrySnapshot;
}

// ============================================================================
// Unified Authority Command & Sync Channel Bus (js/coreRegistry.js + js/netAuthority.js)
// ============================================================================
export interface NetCommandContext {
  commandId: string;
  actorId: string;
  actorName: string;
  isCoop: boolean;
  isHost: boolean;
  isLocalSolo?: boolean;
  isRemoteGuest: boolean;
  reqId?: string;
  escrowLots?: CoopEscrowLot[];
}

export interface NetCommandResult {
  ok: boolean;
  reason?: string | null;
  pending?: boolean;
  reqId?: string;
  _mode?: 'solo' | 'host' | 'guest' | 'remote_host' | string;
  grantItems?: Array<{ itemId: string; qty: number; quality?: 'normal' | 'silver' | 'gold'; source?: string; batchId?: string }>;
  grantedBatches?: CoopEscrowLot[];
  [extraKey: string]: unknown;
}

export interface NetCommandSpec {
  actorLocal?: boolean;
  domain?: string;
  allowGuest?: boolean;
  rateLimitMs?: number;
  syncChannel?: string | null;
  allowWhilePaused?: boolean;
  requiresParticipant?: boolean;
  validate?: (game: LingShuGame, payload: Record<string, any>, ctx: NetCommandContext) => boolean | { ok: boolean; reason?: string; [k: string]: unknown } | void;
  validateGuest?: (game: LingShuGame, payload: Record<string, any>, ctx: NetCommandContext) => boolean | { ok: boolean; reason?: string; [k: string]: unknown } | void;
  prepareGuestEscrow?: (game: LingShuGame, payload: Record<string, any>, ctx: NetCommandContext) => { ok?: boolean; reason?: string; eligible?: (lot: Record<string, any>) => boolean; items?: Record<string, number> | Array<{ itemId: string; quantity?: number; qty?: number }>; patchPayload?: Record<string, unknown> } | null;
  executeHost: (game: LingShuGame, payload: Record<string, any>, ctx: NetCommandContext) => NetCommandResult | boolean | void;
  applyAck?: (game: LingShuGame, result: NetCommandResult, payload: Record<string, any>, ctx: NetCommandContext) => void;
  source?: string | null;
}

export interface NetTransportAdapter {
  sendRpc: (game: LingShuGame, def: NetCommandSpec & { id: string }, payload: Record<string, any>, opts?: Record<string, unknown>) => NetCommandResult;
  onHostCommandExecuted?: (game: LingShuGame, def: NetCommandSpec & { id: string }, payload: Record<string, any>, result: NetCommandResult, ctx: NetCommandContext) => void;
}

export interface SyncChannelMeta {
  rev?: number;
  ts?: number;
  fromSnapshot?: boolean;
  channelId?: string;
}

export interface SyncChannelSpec<TData = unknown> {
  intervalSec?: number;
  hz?: number;
  scope?: 'world' | 'realm' | 'space' | string;
  dirtySig?: (game: LingShuGame) => string | number | null;
  serializeHost: (game: LingShuGame) => TData;
  hydrateGuest: (game: LingShuGame, data: TData, meta?: SyncChannelMeta) => void;
  applyGuest?: (game: LingShuGame, data: TData, meta?: SyncChannelMeta) => void;
  onHostMigrate?: (game: LingShuGame, isNewHost: boolean, info?: { wasHost: boolean; prevHostId: string }) => void;
  source?: string | null;
}

export interface CoopTreasuryLogEntry {
  ts: number;
  type: 'deposit' | 'withdraw';
  actorId: string;
  actorName: string;
  itemId: string;
  qty: number;
}

export interface CoopTreasuryState {
  items: Record<string, number>;
  logs: CoopTreasuryLogEntry[];
  rev: number;
}

export interface CoopEscrowLot {
  itemId: string;
  quantity: number;
  qty?: number;
  quality?: 'normal' | 'silver' | 'gold';
  source?: 'farm' | 'crafted' | 'market' | 'legacy' | string;
  harvestedDay?: number;
  batchId?: string;
}

export interface CoopWorldDrop {
  dropId: string;
  itemId: string;
  qty: number;
  x: number;
  y: number;
  layer: WorldLayerId | string;
  fromPlayerId: string;
  fromName: string;
  ts?: number;
  meta?: Record<string, unknown> | null;
}

export interface HostFullSnapshot {
  version: 1;
  ts: number;
  rev: number;
  patchSeq: number;
  worldId: string;
  worldSeed: number;
  day?: number;
  seasonIdx?: number;
  timeOfDay?: number;
  era?: number;
  sectName?: string;
  tilesSurface: Array<[number, number, Record<string, unknown>]>;
  tilesCavern: Array<[number, number, Record<string, unknown>]>;
  coopTreasury: CoopTreasuryState;
  channels: Record<string, unknown>;
}

export interface NetAuthorityState {
  pendingRpcs: Map<string, Record<string, unknown>>;
  escrow: Map<string, { reqId: string; targetHostId: string; createdAt: number; lots: CoopEscrowLot[] }>;
  processedRpcIds: Set<string>;
  channelTimers: Map<string, number>;
  channelHashes: Map<string, string>;
  enemySyncAcc: number;
  snapshotAcc: number;
  snapshotRev: number;
  dirtyChannels: Set<string>;
  activeDrops: Map<string, CoopWorldDrop>;
}

export interface NetAuthority {
  initNetAuthority(game: LingShuGame): NetAuthorityState;
  isAuthoritativeHost(game: LingShuGame): boolean;
  dispatchCommand(game: LingShuGame, id: string, payload?: Record<string, any>, opts?: Record<string, unknown>): NetCommandResult;
  registerNetCommand(id: string, spec: NetCommandSpec, opts?: RegistrationOptions): unknown;
  registerSyncChannel<T = unknown>(id: string, spec: SyncChannelSpec<T>, opts?: RegistrationOptions): unknown;
  escrowGuestItems(game: LingShuGame, reqId: string, itemMap: Record<string, number> | CoopEscrowLot[]): { ok: boolean; reason?: string; lots?: CoopEscrowLot[] };
  commitGuestEscrow(game: LingShuGame, reqId: string): boolean;
  refundGuestEscrow(game: LingShuGame, reqId: string): boolean;
  requestClaimCoopDrop(game: LingShuGame, dropId: string): NetCommandResult;
  buildHostFullSnapshot(game: LingShuGame, opts?: { maxBytes?: number }): HostFullSnapshot;
  applyGuestFullSnapshot(game: LingShuGame, snapshot: HostFullSnapshot | Record<string, unknown>): { ok: boolean; reason?: string; rev?: number; patchSeq?: number; surfaceTiles?: number; cavernTiles?: number };
  tickEnemySync(game: LingShuGame, dt: number): boolean;
  applyGuestEnemySync(game: LingShuGame, msgOrPayload: Record<string, unknown>): number;
  tickGuestEnemyInterpolation(game: LingShuGame, dt: number): number;
  handleIncomingRpcReq(game: LingShuGame, msg: Record<string, unknown>): NetCommandResult;
  handleIncomingRpcAck(game: LingShuGame, msg: Record<string, unknown>): NetCommandResult;
  handleIncomingStateSync(game: LingShuGame, msg: Record<string, unknown>): { ok: boolean; applied?: string[] };
  handleIncomingEnemySync(game: LingShuGame, msg: Record<string, unknown>): number;
  handleIncomingHostSnapshot(game: LingShuGame, msg: Record<string, unknown>): { ok: boolean; reason?: string; rev?: number; patchSeq?: number };
  handleCoopDropSpawn(game: LingShuGame, msg: Record<string, unknown>): { ok: boolean; drop?: CoopWorldDrop };
  handleCoopDropClaimAck(game: LingShuGame, payloadOrMsg: Record<string, unknown>): { ok: boolean; accepted?: boolean; granted?: boolean; dropId?: string };
  onHostMigrated(game: LingShuGame, info: { wasHost: boolean; isNowHost: boolean; prevHostId?: string }): { ok: boolean; refundedCount: number; wasHost: boolean; isNowHost: boolean };
  tickNetAuthority(game: LingShuGame, dt: number): void;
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
  coopTreasury?: CoopTreasuryState;
  _netAuthority?: NetAuthorityState;
  _devWorkbench?: DevWorkbenchState;
  multiplayer?: Record<string, any>;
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
