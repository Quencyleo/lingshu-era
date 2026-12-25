# 《灵枢纪元：万象宗门》双人高并发并行开发与创意工坊扩展架构手册

本文档面向双人（或多分支）高并发并行开发，目标是让两位开发者同时推进**新灵裔/外观、新武器动作、新建筑产线、新天道奇遇、新镇界妖王（Boss）**时**零锁死、零长串 `if-else` 堆砌、零白名单撞车**，并天然兼容未来 Steam 创意工坊（Steam Workshop）Mod 生态。

---

## 一、整体分层架构

```mermaid
flowchart TD
  subgraph Upper["上层玩法与创意工坊 Mod（各自独立文件，互不触碰）"]
    F1["新灵裔 / 发型衣袍模块"]
    F2["新武器动作 / 受击表现模块"]
    F3["新建筑 / 自动化机器模块"]
    F4["新天道奇遇 / 丹药增益模块"]
    F5["新妖王 Boss / 成就监听模块"]
    MOD["Steam Workshop JSON/JS Mod 包"]
  end

  subgraph Foundation["渐进式可拓展底层底座"]
    REG["js/coreRegistry.js\n统一声明式注册中心"]
    BUS["js/eventBus.js\ngame.events 异常隔离事件总线"]
    MIG["js/saveMigrator.js\nSchema v5 迁移器 + save.ext 命名空间 + Mod 加载器"]
    SYNC["scripts/sync_manifest.mjs\n单源 manifest.json 一键同步 5 端白名单"]
  end

  subgraph Core["主循环核心引擎（稳定只调钩子，不再硬塞业务分支）"]
    ENG["game.js / entities.js / factory.js / renderer.js / colonyHud.js / strategy.js"]
  end

  Upper --> REG
  Upper --> BUS
  Upper --> MIG
  MOD --> MIG
  MIG --> REG
  ENG --> REG
  ENG --> BUS
  ENG --> MIG
  SYNC --> Core
```

---

## 二、双人零冲突并行开发黄金铁律

1. **一功能一独立模块文件（严禁手改巨石文件塞 `if-else`）**
   - 新增业务模块统一放在 `js/` 下，文件名必须匹配 `^\w+\.js$`（仅用字母、数字、下划线，**严禁连字符 `-`**，例如 `js/frostSectExpansion.js` 或 `js/combatAnim.js`）。
   - 模块只需通过 `CoreRegistry`、`game.events`、`SaveMigrator` 声明式挂载钩子，并在 `config.js` 或 `game.js` 顶部用 **1 行 `import './yourModule.js';`** 激活即可。
2. **新模块存档状态一律走 `SaveMigrator.registerModuleState`（写入 `save.ext`）**
   - 以往新增顶层存档字段需要同时手改 `game.js`、`server.py`、`desktop/main.js` 三处强校验器，极易引发合并冲突与 `POST /api/save 400`。
   - 现在 `server.py` 与 `desktop/main.js` 已原生支持安全受控的 `save.ext.<namespace>` 容器（自动防御原型污染并限额 512KB）。你在自己的模块里调用一次 `registerModuleState` 即可自动享受写档、读档、默认值回退与命名空间小版本迁移。
3. **绝不手动编辑 5 处模块白名单——合并后一键运行 `sync_manifest.mjs`**
   - 新增或重命名 `js/*.js` 后，只需运行：
     ```powershell
     node scripts/sync_manifest.mjs
     ```
   - 脚本会自动扫描 `js/*.js` 并原子同步 `manifest.json`、`server.py`、`desktop/package.json`、`desktop/main.js`、`deploy_cloudflare.ps1`、`pack_server_release.ps1` 与 `index.html`。
   - 若两人分支各自新增了不同的 `.js` 文件并在 `manifest.json` 发生小冲突，无需手修数组：解决代码后直接跑一遍 `node scripts/sync_manifest.mjs` 即可 1 秒自动重排全部 74+ 模块清单！
4. **运行时代码红线**
   - 严禁在 `js/*.js` 运行时代码中写入系统 Emoji（`\p{Extended_Pictographic}`，包括实心五角星符号，请改用纯文字或几何符 `◆` / `◇`）或其它商业游戏专有名词。

---

## 三、五大典型并行开发实战模板

### 1. 新增「灵裔谱系与人物模块化外形」
衔接 `characterAppearance.js` 与 `portraits.js`，无需修改渲染器：

```js
// js/celestialXenotypes.js
import * as CoreRegistry from './coreRegistry.js';

// 1) 扩充模块化纸娃娃外观词库（支持 bodyType / faceShape / skinTone / hairStyle / hairColor / eyebrow / eyeShape / eyeColor / facialMark / outfit）
CoreRegistry.registerAppearanceOption('hairColor', {
  id: 'starlight_silver',
  name: '星河银辉',
  hex: '#dbeafe',
});

CoreRegistry.registerAppearanceOption('facialMark', {
  id: 'azure_thunder_sigil',
  name: '青霄雷纹',
  kind: 'forehead_mark',
  color: '#38f9d7',
});

// 2) 注册新灵裔血脉谱系
CoreRegistry.registerXenotype('starlight_sword_kin', {
  name: '太虚剑裔',
  desc: '天生亲和星辰剑气的古修后裔，攻速迅捷、回灵充沛。',
  appearanceLocks: {
    hairColor: 'starlight_silver',
    facialMark: 'azure_thunder_sigil',
  },
  statModifiers: {
    atkSpeedMult: 1.12,
    qiRegenBonus: 2.0,
  },
  innateTraits: ['nimble'],
});
```

---

### 2. 新增「武器打击/受击动作表现」
衔接 `arsenalCatalog.js`，并支持独立 `js/combatAnim.js` 批量挂载：

```js
// js/combatAnim.js（朋友分支可独立维护此文件，一行桥接即可生效）
import * as CoreRegistry from './coreRegistry.js';

export const COMBAT_ANIMS = {
  'weapon:thunder_glaive': {
    kind: 'melee_strike',
    pattern: 'crescent_lightning',
    duration: 0.28,
    hitstop: 0.035,
    shake: 3.2,
    color: '#38f9d7',
    sound: 'sword',
    onTrigger(game, ctx) {
      game.spawnParticles?.(ctx.x, ctx.y, '#38f9d7', 10);
    },
    render(ctx2d, _game, state) {
      ctx2d.strokeStyle = '#38f9d7';
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.arc(state.x, state.y, 44, state.angle - 0.8, state.angle + 0.8);
      ctx2d.stroke();
    },
  },
};

CoreRegistry.bindCombatAnimModule({ COMBAT_ANIMS }, { source: 'combatAnim' });
```

---

### 3. 新增「建筑 / 机器产线」（含帧更新、`[F]` 交互、画布叠层、右侧检视器按钮）
完全无需触碰 `factory.js`、`game.js`、`renderer.js`、`colonyHud.js`（参考 `js/starportIndustry.js` 已落地的干船坞迁移示范）：

```js
// js/spiritCondenserLine.js
import * as CoreRegistry from './coreRegistry.js';

CoreRegistry.registerBuildingBehavior('spirit_dew_condenser', {
  interactPriority: 1.8,

  // 1) 工厂主循环每帧自动回调（仅在已竣工友方建筑上触发）
  onTick(game, { building, tile, dt, power }) {
    if (power && !power.poweredIndustry) {
      building.opStatus = 'no_power';
      return;
    }
    building.opStatus = 'running';
    building.timer = (building.timer || 0) + dt;
    building.workProgress = Math.min(1, building.timer / 20);
    if (building.timer >= 20) {
      building.timer = 0;
      building.readyDew = (building.readyDew || 0) + 1;
    }
  },

  // 2) 掌门靠近时的 [F] 交互提示与触发逻辑
  getInteractPrompt(_game, { building }) {
    const count = building.readyDew || 0;
    return count > 0
      ? `收取 聚灵凝露台（待收纯化灵石 ×${count}）`
      : '查看 聚灵凝露台（凝露聚气中）';
  },
  onInteract(game, { building }) {
    const count = building.readyDew || 0;
    if (count <= 0) {
      game.toast('凝露尚未满盈，请稍候。', 'info');
      return true;
    }
    building.readyDew = 0;
    game.addItem('spirit_stone', count);
    game.toast(`收取纯化灵石 ×${count}！`, 'good');
    return true;
  },

  // 3) 2D 主画布建筑顶层自定义状态绘制（自动包裹 ctx.save / restore 与异常隔离）
  renderOverlay(ctx, _game, { centerX, py, building }) {
    if ((building.readyDew || 0) > 0) {
      ctx.fillStyle = '#38f9d7';
      ctx.beginPath();
      ctx.arc(centerX, py - 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // 4) 殖民地 HUD 右侧检视器声明式状态行与操作按钮（零 DOM 耦合）
  getInspectorInfo(_game, building) {
    const count = building.readyDew || 0;
    return {
      statusText: count > 0 ? `可收取 ×${count}` : '凝露运转中',
      statusTone: count > 0 ? 'ok' : 'running',
      rows: [
        { label: '凝露进度', value: `${Math.round((building.workProgress || 0) * 100)}%`, progress: building.workProgress || 0 },
        { label: '暂存灵石', value: `${count} 枚` },
      ],
      actions: [
        {
          id: 'collect_dew',
          label: '一键收取',
          tone: 'primary',
          onClick(g, b) {
            if ((b.readyDew || 0) > 0) {
              g.addItem('spirit_stone', b.readyDew);
              b.readyDew = 0;
            }
          },
        },
      ],
    };
  },
});
```

---

### 4. 新增「天道奇遇、状态 Buff 与可使用灵丹」
自动接入 `ColonySim.triggerStorytellerIncident`、`Entities.getPlayerStats` 与快捷栏使用逻辑：

```js
// js/mysticEncounters.js
import * as CoreRegistry from './coreRegistry.js';

// 1) 注册可叠加限时状态 Buff（自动参与 getPlayerStats 属性结算与 updatePlayer 倒计时过期）
CoreRegistry.registerBuff('jade_lotus_focus', {
  name: '玉莲澄心',
  maxStacks: 2,
  defaultDuration: 30,
  modifiers: {
    dmgMult: 1.15,
    critBonus: 0.10,
    qiRegenBonus: 3.0,
  },
});

// 2) 注册快捷栏/背包可直接服用的丹药效果
CoreRegistry.registerItemEffect('jade_lotus_elixir', {
  usable: true,
  consumeOnUse: true,
  onUse(game) {
    CoreRegistry.applyEntityBuff(game, game.player, 'jade_lotus_focus', { duration: 30 });
    game.toast('服下玉莲清心露，暴击与回灵大幅提升 30 秒！', 'good');
    return { ok: true };
  },
});

// 3) 注册天道叙事者奇遇事件
CoreRegistry.registerIncident('falling_spirit_meteor', {
  name: '天外灵晶陨星',
  category: 'boon',
  tone: 'good',
  minDay: 3,
  minWealth: 500,
  execute(game) {
    game.addItem('spirit_stone', 18);
    return {
      text: '一道青金流星坠于山门外围，采集队拾回【纯化灵石 ×18】！',
      tone: 'good',
    };
  },
});
```

---

### 5. 新增「妖王 Boss 讨伐追踪 + 事件总线订阅 + 独立存档扩展段」
利用 `game.events` 订阅击杀与跨日事件，并通过 `SaveMigrator.registerModuleState` 无冲突落盘到 `save.ext`：

```js
// js/abyssBossTracker.js
import { STANDARD_GAME_EVENTS } from './eventBus.js';
import * as SaveMigrator from './saveMigrator.js';

// 1) 注册受控存档命名空间 -> 自动落盘至 save.ext["abyss_boss_hunt"]，无需修改 server.py / main.js
SaveMigrator.registerModuleState('abyss_boss_hunt', {
  version: 1,
  defaultState: () => ({ bossSlainCount: 0, lastSlainDay: 0 }),
  serialize: (game) => game._abyssBossHunt || { bossSlainCount: 0, lastSlainDay: 0 },
  hydrate: (game, state) => {
    game._abyssBossHunt = {
      bossSlainCount: Number(state?.bossSlainCount) || 0,
      lastSlainDay: Number(state?.lastSlainDay) || 0,
    };
  },
});

// 2) 在游戏实例上挂载事件监听（任一监听抛错均由 EventBus 隔离，绝不卡死主循环）
export function attachAbyssTracker(game) {
  game.events.on(STANDARD_GAME_EVENTS.COMBAT_KILLED, ({ isBoss, typeId }) => {
    if (!isBoss) return;
    game._abyssBossHunt ??= { bossSlainCount: 0, lastSlainDay: 0 };
    game._abyssBossHunt.bossSlainCount += 1;
    game._abyssBossHunt.lastSlainDay = game.day;
    game.addLog(`讨伐铭刻：已累计斩落镇界妖王 ${game._abyssBossHunt.bossSlainCount} 尊（最近：${typeId}）`, 'gold');
  }, { tag: 'abyss_boss_hunt' });
}
```

---

## 四、标准事件总线清单（`STANDARD_GAME_EVENTS`）

| 事件名 | 触发时机 | 核心载荷字段 (`payload`) |
| --- | --- | --- |
| `combat:damaged` | 敌怪实际扣血时 (`entities.js`) | `{ enemy, amount, hpBefore, hpAfter, fromPlayer, isCrit, killed, layer }` |
| `combat:killed` | 敌怪/Boss 死亡结算完成时 (`entities.js`) | `{ enemy, typeId, isBoss, fromPlayer, layer, totalKills }` |
| `building:placed` | 玩家营造建筑或蓝图落基时 (`game.js`) | `{ buildingId, building, tile, tx, ty, width, height, asBlueprint, layer }` |
| `building:removed` | 玩家拆除建筑时 (`game.js`) | `{ buildingId, building, tx, ty, width, height, layer }` |
| `day:started` | 午夜跨日与节气天气刷新后 (`strategy.js`) | `{ day, year, seasonIdx, seasonId, weatherId }` |
| `save:serialize` | 生成存档对象返回前 (`game.js`) | `{ save, schemaVersion, ext }` |
| `save:hydrate` | 读档/导档全部子系统水合完毕后 (`game.js`) | `{ save, schemaVersion, ext, migrated, stepsApplied }` |
| `item:used` | 触发注册物品效果成功后 (`coreRegistry.js`) | `{ itemId, consumed, result }` |
| `buff:applied` / `buff:expired` | 实体状态 Buff 生效或到期时 (`coreRegistry.js`) | `{ entity, buffId, ... }` |
| `incident:triggered` | 天道叙事者事件执行完毕后 (`coreRegistry.js`) | `{ id, name, category, tone, text, day }` |

---

## 五、双人 Git 分支流与提交前自检清单

```powershell
# 1. 拉取同伴最新主干并变基
git pull --rebase origin main

# 2. 若新增或删除了 js/*.js 模块，一键自动同步全部 5 处发布清单
node scripts/sync_manifest.mjs

# 3. 执行语法检查、清单一致性校验、Steam 资产校验与底层回归测试
node scripts/sync_manifest.mjs --check
npm --prefix desktop run verify:assets
node tests/verify_architecture_foundation.mjs
node tests/verify_pixel_toolchain.mjs
node tests/verify_multiplayer_authority.mjs
node tests/verify_dev_workbench.mjs
node tests/verify_v360_fusion.mjs
node tests/verify_v600_full_overhaul.mjs
node tools/pixel_workbench.mjs --lint "buildings:campfire_*,buildings:workbench,props:spirit_ore_*" --strict
```

### JSDoc 智能补全用法
根目录下已配置 `jsconfig.json` 与 `types/lingshu.d.ts`。在新模块中为函数入参添加一行 JSDoc 注释即可获得完整的 IDE 类型提示：

```js
/**
 * @param {import('../types/lingshu').LingShuGame} game
 * @param {import('../types/lingshu').Disciple} disciple
 */
export function inspectDiscipleMood(game, disciple) {
  // game.events.on(...) / game.player / disciple.needs 均具备完整字段提示
}
```

---

## 六、Hi-Bit 像素美术内核与质检工作台（`js/pixelKernel.js` & `tools/pixel_workbench.mjs`）

为了确保多人与多 Agent 并行绘制新建筑、灵兽、法宝图标与战斗动画时**像素密度、光影方向、描边风格与性能预算 100% 统一**，项目已沉淀标准像素工具链与工作区 Skill：

- **通用 Agent 入口与美术规范**：根目录 [AGENTS.md](../AGENTS.md)、工作区技能 [.agents/skills/lingshu-pixel-art/SKILL.md](../.agents/skills/lingshu-pixel-art/SKILL.md)、完整开发手册 [PIXEL_ART_TOOLCHAIN.md](./PIXEL_ART_TOOLCHAIN.md)。
- **核心绘图模块**：新增或精修精灵请直接复用 `js/pixelKernel.js`（8 导出：`PALETTES`、`MAT`、`ramp`、`PixelSurface`、`createSurface`、`makeHdSprite`、`applySelOutRGBA`、`blitSurfaceToCanvas`），使用模块级 `256×256` 静态复用沙盒，自动产出宋墨色相 `Sel-Out` 与稀疏夜间 `_emissiveCanvas`（`bank.items` 32×32 图标严禁开启自发光与内 `Part-AO`）。
- **无头机械质检与 4× 昼夜联系表**：提交任何新精灵前，必须执行：
  ```powershell
  node tools/pixel_workbench.mjs --lint "<cat:glob>" --strict
  node tools/pixel_workbench.mjs --sheet "<cat:glob>" --out qa_shots/check_4x.png --scale 4 --bg day,night,checker --emissive
  node tests/verify_pixel_toolchain.mjs
  ```
  其中 `qa_shots/` 已纳入 `.gitignore`，仅用于本地高清放大审阅，不会污染仓库。

---

## 七、单联统一开发（`CoreRegistry` 权威命令与状态同步通道）

为了确保任何新玩法在**单人零开销直通**与**多人 Route-A 房主权威联机**下一次编写、双端一致，新增涉及世界变更、机器产线、库存交易或共享进度的功能时，请统一接入 `CoreRegistry.registerNetCommand` 与 `CoreRegistry.registerSyncChannel`，完整协议、双运行时 `CoopRoom` 规格与防复制不变量请参阅 [MULTIPLAYER_AUTHORITY_ARCHITECTURE.md](./MULTIPLAYER_AUTHORITY_ARCHITECTURE.md) 与工作区技能 [.agents/skills/lingshu-netcode-sync/SKILL.md](../.agents/skills/lingshu-netcode-sync/SKILL.md)。

### 1. Tier-0 叶子无环依赖红线
- `js/coreRegistry.js` 仅导入 `./eventBus.js`；**所有玩法模块只允许导入 `coreRegistry.js`，严禁导入 `multiplayer.js` 或 `netAuthority.js`**，杜绝静态 ESM 循环依赖与 TDZ 崩溃。
- `js/netAuthority.js` 在模块加载时自动通过 `CoreRegistry.setNetTransportAdapter(...)` 挂载传输适配器：单人模式同步直通零开销，联机客机自动走 `coop_rpc_req` / `coop_rpc_ack` 分账托管回执，且原有直接传入 `{ isHost: false }` 的底层 `host_only` 单元测试契约保持 100% 不变。

### 2. 15 行单联统一接入范式

```js
// js/spiritAltarLine.js（仅导入 coreRegistry.js，零 multiplayer.js 耦合）
import * as CoreRegistry from './coreRegistry.js';

CoreRegistry.registerNetCommand('altar:charge', {
  domain: 'altar',
  syncChannel: 'spirit_altar',
  rateLimitMs: 120,
  validate(_game, payload) {
    return Number.isSafeInteger(payload?.qty) && payload.qty > 0
      ? { ok: true }
      : { ok: false, reason: 'invalid_quantity' };
  },
  // 客机前置托管扣除行囊材料；若房主拒绝/超时/迁主自动原批退还
  prepareGuestEscrow(_game, payload) {
    return { ok: true, items: { spirit_stone: payload.qty } };
  },
  executeHost(game, payload, ctx) {
    if (!ctx.isRemoteGuest) {
      if ((game.inv.spirit_stone || 0) < payload.qty) return { ok: false, reason: 'insufficient_stock' };
      game.inv.spirit_stone -= payload.qty;
    }
    game.spiritAltarCharge = (game.spiritAltarCharge || 0) + payload.qty;
    return { ok: true, charge: game.spiritAltarCharge };
  },
});

CoreRegistry.registerSyncChannel('spirit_altar', {
  intervalSec: 1.5,
  dirtySig: (game) => String(game.spiritAltarCharge || 0),
  serializeHost: (game) => ({ charge: game.spiritAltarCharge || 0 }),
  hydrateGuest: (game, data) => {
    game.spiritAltarCharge = Math.max(0, Math.floor(Number(data?.charge) || 0));
  },
});

// UI / 快捷键调用入口（单人 / 房主 / 客机完全一致）：
// CoreRegistry.dispatchNetCommand(game, 'altar:charge', { qty: 5 });
```

### 3. 四大分账守恒与提交校验
- **客机输入托管**：消耗材料通过 `prepareGuestEscrow` 预扣，房主在隔离钱包中执行，失败/超时/房主迁移自动退款。
- **房主产出导出**：客机收获/收取产出绝不落入房主背包，通过 `grantedBatches` 在 `coop_rpc_ack` 单播发给请求者。
- **角色私有消耗品**：仙膳、晶簇、炼丹增益在房主端隔离 `game.player`，通过 `applyAck` 回写至客机本人。
- **金库与掉落原子化**：`treasury:withdraw` 同步原子扣减并幂等防重放；地面赠礼由房间服单胜者仲裁 `coop_drop_claim`。
- 提交任何联机或权威同步改动前，必须通过 `node tests/verify_multiplayer_authority.mjs` 与 `node scripts/sync_manifest.mjs --check`。

---

## 八、可扩展全阶段开发者工作台（`F9` / `CoreRegistry.registerDev*` & `js/devBotPeer.js`）

为了让全流程质检、多分支并行开发与单屏联机联调达到「一键直达任意阶段、零硬编码密钥、新模块免改工作台 UI」的工程标准，项目已落地 **6 标签页可扩展开发者工作台**（`js/devconsole.js` v4.0）与 **真实 WebSocket 联机仿真仙友引擎**（`js/devBotPeer.js`）。

### 1. 六标签页工作台与服务端鉴权安全红线
- **全局唤出与标题屏直达**：任意界面按 `F9` 或 `Ctrl+Shift+D` 即可开关工作台（`Esc` 关闭），支持在未开局的标题屏直接执行阶段预设（自动调用 `startNewGame` 建立沙盒并搭建目标阶段）。
- **六大功能标签页**：
  1. **阶段跃迁**：内置 `S0_opening` 至 `S11_space_armada_apex` 共 12 个全周期标准阶段预设，并自动收口所有模块通过 `CoreRegistry.registerDevPreset` 注册的自定义场景。
  2. **世界与笔刷**：昼夜/季节/天气切换、`_devTimeScale` 时间倍速与单帧步进（`_devStepFrames`）、免费建造、Alt 瞬移及地表地形/建筑笔刷。
  3. **战斗与秘境**：境界突破、无敌/一击必杀/无限灵力开关、洪荒词条淬炼、6 层上古秘境跳室（`jumpSecretRealmRoom`）与 360° 深空舰队战直启。
  4. **实体与生成**：门人/灵兽/敌怪/妖王生成、全物资与装备注入、武装战车与义体装配。
  5. **联机仿真**：接入 `js/devBotPeer.js`，单屏召出真实 WebSocket 异裔仙友并一键切换 6 种联机行为或执行房主断线自动迁移演练。
  6. **诊断与复现**：切换 5 大内置画布调试覆层（`tile_grid`、`hitbox_ai`、`mountain_room`、`power_logistics`、`night_emissive`）、查看帧耗时与注册表快照、一键导出/导入 Bug 复现包。
- **本机自动免密 vs 服务端 `LINGSHU_ADMIN_KEY` 鉴权**：
  - `GET /api/dev/status`：仅当请求来自纯本机回环直连（TCP 对端为 `127.0.0.1` / `::1`、`Host` 为 `127.0.0.1` / `localhost` / `::1` 且不含 `CF-Connecting-IP` / `X-Forwarded-For` / `X-Real-IP` / `Forwarded` 任一反代头）时，返回 `{ ok: true, localAutoUnlock: true, requiresAuth: false }` 实现本机零摩擦自动解锁；局域网或反向代理/公网访问一律返回 `localAutoUnlock: false, requiresAuth: true`。
  - `POST /api/dev/auth`：由 `server.py` 使用 `hmac.compare_digest` 校验请求体 `{ key }` 与服务端环境变量 `LINGSHU_ADMIN_KEY`，单 IP 60 秒滑窗连续失败 6 次（`DEV_AUTH_MAX_FAILS = 6`）即触发 `HTTP 429` 限流锁止；校验通过后下发当日 HMAC `token`。
- **零明文密钥铁律**：所有前端 JS 模块（包括 `js/devconsole.js`、`js/devBotPeer.js` 及任意业务/Mod 模块）**严禁**写入明文开发者口令或默认管理员密钥。

### 2. 15 行可扩展工作台注册模板（严格遵守 Tier-0 叶子无环依赖）
任意新玩法模块或 Steam 创意工坊 Mod **只需导入 `./coreRegistry.js`**（严禁导入 `devconsole.js` 或 `renderer.js`），即可把自定义阶段预设、调试指令与画布覆层自动接入工作台（按 `(order, seq)` 确定性排序，且 `renderer.js` 在 `game._devOverlays` 全关时以 `O(1)` 零开销短路，渲染时自动包裹 `ctx.save()/restore()` 与异常隔离）：

```js
// js/frostSectExpansion.js（仅导入 coreRegistry.js，保持 Tier-0 叶子无环 DAG 纯净度）
import * as CoreRegistry from './coreRegistry.js';

CoreRegistry.registerDevPreset('S_mod_frost_trial', {
  title: '霜华剑域联调场', stageCode: 'MOD', category: 'combat', order: 200,
  apply(game) { game.day = 18; game.addItem('spirit_stone', 200); return { ok: true }; },
});
CoreRegistry.registerDevAction('frost:spawn_vanguard', {
  tab: 'entities', group: 'frost_mod', label: '召唤寒渊先锋', order: 210,
  run(game) { game.addLog?.('已生成寒渊先锋试剑队列', 'info'); return { ok: true }; },
});
CoreRegistry.registerDevOverlay('frost_aura_grid', {
  label: '寒渊灵脉范围', order: 220,
  renderWorld(ctx, game) {
    if (!game.player) return;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)'; ctx.beginPath();
    ctx.arc(game.player.x, game.player.y, 96, 0, Math.PI * 2); ctx.stroke();
  },
});
```

### 3. 单屏联机联调（`js/devBotPeer.js`）与 Bug 复现包
- **单屏真实 WebSocket 联机仿真（`js/devBotPeer.js`）**：
  - `spawnDevBotPeer(game, opts)` 最多在同一房间建立 7 条独立 `WebSocket` 客机连接（`transport: 'ws'`，直连 `server.py` 或 Cloudflare Durable Objects；在无房服的离线 / `file:` 环境下自动回退 `synthetic` 本地注入通道），自动分配互不重复的非人族异裔外观 `ap` 并按 20Hz 遵循 Protocol v3.5.0 同步四向 `facingDir` 与动作帧。
  - **6 种实时联机行为（`DEV_BOT_MODES`）**：`orbit_spar`（环绕试剑与敌怪扣血）、`follow_idle`（列队站位与四向立绘检视）、`downed_sos`（倒地求救与 `revive_complete` -> 权威 `revive_ack` 救援握手）、`vehicle_gunner`（双人战车副驾入座 `vehicle_gunner_join` / `gunner_seat_ack` 与 360° 炮塔开火）、`gift_and_treasury`（原子地面赠礼 `coop_drop_spawn` + 共享金库 `treasury:deposit` RPC）、`endgame_companion`（自动响应 6 层上古秘境五行机关协战与 360° 深空星战僚舰护航）。
  - **房主断线自动迁移演练（`simulateHostDisconnectMigration`）**：创建新房间并先由临时 Bot 房主接入拿到 `isHost: true`，本地 `game` 作为客机 `joinRoom` 加入并接收测试 `host_snapshot` 与 `coopTreasury` 物资，随后 Bot 房主正常关闭连接（`1000 / dev_host_migration`）触发服务端真实 `host_changed`，一步验证客机晋升 `isHost: true` 且严格保持 `_coopSaveIsolated === true`（不污染单人主存档）。
  - 联调结束后调用 `removeAllDevBots(game)` 原子回收所有定时器与 WebSocket 连接，零泄漏。
- **Bug 复现包一键导出 / 导入（`exportDevReproBundle` / `importDevReproBundle`）**：
  - 导出单份 JSON 复现包，完整封装当前 Schema v5 存档载荷（`buildSavePayload`）、镜头坐标与缩放（`camera`）、所在层级（`activeLayer`）、时间倍速（`_devTimeScale`）、调试覆层开关（`_devOverlays`）以及性能与注册表诊断元数据（`diagnostics`）。
  - 同伴或自动化测试调用 `importDevReproBundle(game, bundleJson)` 即可 1 秒精确还原现场（含存档状态、镜头位置、层级与调试参数），大幅缩短复杂联机与终局缺陷的定位周期。
- **回归门禁**：提交任何工作台预设、覆层、鉴权或联机 Bot 改动前，必须通过 `node tests/verify_dev_workbench.mjs`。
