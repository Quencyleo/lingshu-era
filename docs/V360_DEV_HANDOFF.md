# 《灵枢纪元：万象宗门》v3.6.0 开发交接与五象融合架构说明（供 Codex 衔接开发）

- **基线提交**：`main@e750ec7` (v3.5.0) → 本次提交 **v3.6.0**
- **核心模块数**：`52` 个核心 JS（新增 `js/sandboxFusion.js`）+ `2` 份 CSS + `js/vendor/pixi.min.mjs`
- **资源版本标记**：`index.html` 统一 `?v=360`；`schemaVersion: 5`（100% 向下兼容旧档）
- **配套设计手册**：[docs/FIVE_SANDBOX_ARCHITECTURE_GUIDE.md](FIVE_SANDBOX_ARCHITECTURE_GUIDE.md)

---

## 一、v3.6.0 新增模块与核心改动总览

### 1. 新增核心引擎：`js/sandboxFusion.js`
纯 ES 模块、零外部依赖、严格单账本（`game.inv` + `FarmEconomy`）与 Schema v5 严校验：
1. **宗门原子任务预定锁 (`TaskReservationManager`)**
   - `reserveTaskTarget` / `isTargetReservedByOther` / `releaseOwnerReservations` / `pruneTaskReservations`
   - 已接入 `js/colonyZones.js`（`getNextZoneTaskForDisciple`）与 `js/entities.js`（`updateDisciples`），杜绝多名门人扎堆抢同一地块或同一掉落物。
2. **储存区优先级梯度 (1~4：低 / 普通 / 优先 / 紧急)**
   - 状态存于 `sandboxFusion.stockpilePriorities[zoneId]`（不破坏原 `colony` 存档结构）。
   - 已接入 `js/colonyZones.js` 搬运排序与 `js/colonyHud.js` 非模态划区面板一键循环按钮。
3. **宗门工坊智能工单 (`Work Bills`)**
   - 支持 `until`（维持库存至 X）与 `count`（限量炼制 X 次），每 5s 由空闲 `craft > 0` 门人 + 宗门工坊自动按单原子生产，提供 `getWorkBillStatus(game, bill)` 实时中文诊断（缺料/缺工坊/无炼造门人/已达标/排产就绪）。
4. **灵器工具淬炼阶梯 (`1×1 → 1×3 → 3×3`) 与三大灵纹附魔**
   - `tool_hoe` / `tool_pick` / `tool_axe` 支持升阶 T1 青铜 `1×1` → T2 玄铁 `1×3` → T3 紫金 `3×3`，并可铭刻 `fortune`（时运 +35% 额外产出）、`efficiency`（神速 +45% 威力）、`mending`（聚灵回元 +3 灵气）。
   - 已接入 `js/game.js`（范围执行）、`js/entities.js`（威力/掉落/回灵）与 `js/renderer.js`（世界地图实时 `1×3 / 3×3` 悬停范围高亮框）。
5. **万象宗门供奉册 · 六殿复兴 (`OFFERING_BUNDLES`)**
   - 6 殿 24 项广度收集（`pastoral` / `river` / `artisan` / `alchemy` / `tech` / `combat`），已接入 `farming.js`（+25% 作物生长与反季减衰）、`strategy.js`（晨露自动润田）、`ui.js`（20% 双倍合成暴击）、`game.js`（+20% 丹膳疗效）、`entities.js`（攻防暴击与全殿圆满 +8%）。
6. **天工百味丹鼎 (`evaluateAlchemyPot` / `brewAlchemyPot`)**
   - 四格自由投料标签求值引擎（12 种优先级配方 + 秘录图谱 + 杂料自动转【聚灵草木灰肥】）。
   - 左键点击世界中的 `alchemy_stove` / `alchemy_hall` 可直达丹鼎页。
7. **灵粮保鲜堆肥循环 & 斩魔淬魂（低道心风险反哺）**
   - 接入 `strategy.js` `onNewDay` 日结保鲜衰减（寒冬/保鲜仓储/丹灶殿大幅减衰），低鲜度余粮温和自动沤肥，新入库灵粮经 `blendFreshnessOnGain` 加权补鲜。
   - 道心 `< 45` 激活【心魔淬锋】（+8% 暴击率 / +25% 暴伤），击杀 `shadow_fiend` 或低道心斩强敌触发 `onEnemyKilledInFusion` 掉落纯化灵石与概率虚空结晶/秘境阵芯并回稳道心。
8. **天工法宝熔合 + 动态砖块微群系共鸣 + 灵脉锚点传送 + 一键扫掠归仓 + 天工问材 + 原型初炼顿悟**
   - 法宝合炼（`azure_gale_pendant` / `pure_bagua_seal` / `myriad_armillary`）在 `getPlayerStats` 每帧无残留重算。
   - 11×11 砖块计数实时激活五大环境灵脉共鸣并在右下 `#chResonancePill` 展示。
   - 建筑自动注册灵脉锚点，在 `九州星图 [M]` 顶部支持一键缩地传送。
   - 背包新增「扫掠归仓」与「天工问材 · 可用于」中文逆向查表（带一键跳转 `合成 / 丹鼎 / 供奉`）。
   - 首次炼制配方或竣工建筑触发 `recordPrototypeDiscovery`（+科研/+12 道心）。

---

## 二、Schema v5 三端同源校验文件

- 浏览器端：`js/sandboxFusion.js` (`validateSandboxFusionPayload`) + `js/game.js` (`buildSavePayload` / `v30Sections` / `hydrate`)
- Python 服务端：`server.py` (`CORE_JS_MODULES` 52 项 + `_is_valid_sandbox_fusion_section` + `/api/health` v3.6.0)
- Electron 桌面端：`desktop/main.js` (`CORE_JS_MODULE_COUNT = 52` + `isValidSandboxFusionSection`) + `desktop/package.json` (`verify:assets` 56 项)
- 多端发布脚本：`index.html` (`?v=360`)、`deploy_cloudflare.ps1` (52 JS)、`pack_server_release.ps1` (52 JS)

---

## 三、已完成的两轮实机试玩修复记录

1. `1280×800` 下 `#bottomHud` 与 `#chFunctionBar` 重叠（`8776 px²` → `0 px²`，留出 `116.7 px` 间距）。
2. 消除打开划区抽屉时的重复浮条；新划区自动选中为 `储存区 #1 · N格` 并按区域类型显隐控件。
3. 顶部 Toast 下移至 `y=86px` 避开常驻门人头像，弹窗态置顶 `z-index: 240`。
4. 百味丹鼎成丹后自动清空 4 槽（附「重装上炉」按钮）保证上下库存 100% 同步，新增 12 项「丹鼎秘录图谱」。
5. 淬炼熔合页面三大灵纹明码标出材料消耗；世界渲染新增 `1×3 / 3×3` 悬停范围绿/金框。
6. 宗门工单新增实时中文阻塞诊断并过滤 `study_` 科研兑换项；全面中文化 `地表 mountain`、`grain:1`、`zone_stockpile_1`。

---

## 四、快速验证命令与建议后续方向（给 Codex）

```powershell
# 1. 运行五象融合 8 组仿真单元测试
node tests/verify_v360_fusion.mjs

# 2. 验证桌面/Steam 56 项运行资产清单
npm --prefix desktop run verify:assets

# 3. 打包并执行 63/63 SHA-256 逐文件验真（可指定临时输出路径）
powershell -ExecutionPolicy Bypass -File .\pack_server_release.ps1 -OutFile .\lingshu-v360-test.zip

# 4. 启动本地热更新服务器
python server.py --host 127.0.0.1 --port 8765
```

### 建议 Codex 下一阶段优先打磨点
1. **采伐工具宽容命中判定**：点击竹林/矿脉边缘 1 格内时，自动吸附最近可采目标（减少“必须严丝合缝点中中心点”的挫败提示）。
2. **开局/中后期节奏与非阻塞里程碑提示**：把 `终极大道` 自动达成时的弹窗改为角落可点击卷轴通知，避免打断玩家 WASD 移动。
3. **工具高阶像素图标与锻造特效**：为 T2 玄铁、T3 紫金工具增加专属色阶像素图标和紫金挥击刀光。
4. **更多灵脉锚点与地宫 1:4 折跃通道视觉化**：在地下洞窟与地表之间标示对应折跃坐标，强化多维交通工程乐趣。
5. **1024×768 极窄屏与 `九州星图` 右侧势力面板滚动优化**。
