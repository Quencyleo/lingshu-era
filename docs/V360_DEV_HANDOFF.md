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
# 1. 运行五象融合仿真单元测试（v3.6.1 共 18 组）
node tests/verify_v360_fusion.mjs

# 2. 验证桌面/Steam 56 项运行资产清单
npm --prefix desktop run verify:assets

# 3. 打包并执行 63/63 SHA-256 逐文件验真（可指定临时输出路径）
powershell -ExecutionPolicy Bypass -File .\pack_server_release.ps1 -OutFile $env:TEMP\lingshu-verify.zip

# 4. 启动本地热更新服务器
python server.py --host 127.0.0.1 --port 8765
```

### 建议 Codex 下一阶段优先打磨点
1. **采伐工具宽容命中判定**：点击竹林/矿脉边缘 1 格内时，自动吸附最近可采目标（减少“必须严丝合缝点中中心点”的挫败提示）。
2. **开局/中后期节奏与非阻塞里程碑提示**：把 `终极大道` 自动达成时的弹窗改为角落可点击卷轴通知，避免打断玩家 WASD 移动。
3. **工具高阶像素图标与锻造特效**：为 T2 玄铁、T3 紫金工具增加专属色阶像素图标和紫金挥击刀光。
4. **更多灵脉锚点与地宫 1:4 折跃通道视觉化**：在地下洞窟与地表之间标示对应折跃坐标，强化多维交通工程乐趣。
5. **1024×768 极窄屏与 `九州星图` 右侧势力面板滚动优化**。

---

## 五、v3.6.1 实机回归与交接（基线 aac20b8）

### 玩法和入口

- **采伐**：`sandboxFusion.resolveHarvestTarget` 在已加载 3×3 内先选正中，再按鼠标到目标格中心的距离选最近同类目标。蓝图和建筑交互优先，排除无效矿脉，不延长 118 像素采伐距离。只吸附一次，再按 1×1 / 1×3 / 3×3 逐格校验和结算。空挥只出轻尘，错类与过远提示节流。玄铁冷蓝、紫金双色刃光；多格合并飘字，非中心格不重复播放击打音效。渲染只查询，不生成区块或写入工具状态。
- **卷轴**：`landmarks.js` 与 `strategy.js` 先完成奖励、进度和日志，再通过 `ui.showMilestone` 投递右侧短卷。每卷 9 秒游戏时间，只有主动点击才展开。与三封事件信函分离，新开局/读档清空会话队列，错过加冕卷轴仍进永恒自由纪元。
- **天工与折跃**：丹灶、丹坊和出货箱可以直接点击；持剑遇敌优先攻击，门人抢先击退或击杀近敌后保留半秒出剑意图。殿前 F 不再被游商截走，起身避开大殿碰撞。地宫以井口和地宫出生格为相对锚点，地表目标 = 井口格 + 4 × 地宫位移；可原路回返或主动折跃，阻挡时就近找两圈安全格，无落点留在地宫。预览不生成地块。星图两种视图共用右栏滚动；任务、资源栏、卷轴、门人与首领提示避让。
- **日序调校**：晴天灵稻 78%→60% 保水约 12 秒，灵芝排水不变。玄铁工具升阶 6 铁、4 石、100 灵币；紫金成本不变。两稻两芝能炼 2 酒，百谷灵田殿需 6 稻、百工冶炼殿需 2 星辰合金板，其余殿仍保留进阶门槛。巨仓识别实际建筑 `grand_warehouse` 与原别名，竣工才可保鲜与作锚点。
- **生存**：饱食跌过 25 时提示 I → 服用，不自动扣粮。致命伤不再被流血/饥饿的下限抬回 1 点，联机倒地等待仍独立。平时回宗护身 2 秒、扣至多 35；血月或出生点 8 格内有活敌时护身 8 秒、扣现钱 5% 向下取整且至多 35。避免被围时连续扣空钱袋。

### 账本与兼容性

- 手动炼制、工单、丹鼎、沤肥、工具升阶与铭刻共用 `farmEconomy.exchangeStock`，仍在 `game.inv` 上调用 `consumeLedgerStock` / `recordProduction`，出错撤销库存、批次和批次序号；市购来源不洗成自产。供奉与服食直接核销对应批次，混合保鲜按实际数量加权。未改军械在途归属。
- 仍为 Schema v5，未新增存档字段、物品 ID 或核心模块。桌面端沿用原校验器与 `app.getVersion()`，更新版本元数据、服务健康接口及资源 `?v=361`。自动测试比对 Python、Electron 的打包/验资、两个发布脚本与 52 个实际模块。

### 实测与限制

- Chrome 无头实机，两个视口 1280×800、1024×768。引导长测使用真实按键、点击及游戏内 1×/2×，未直接改日期、库存、任务；均领一次启蒙补给。第 2 日达成五章并交付 3 件，第 10 日分别记录 16 / 20 次收获，产线均交付 80 件，采样未出现负库存。长测先于末轮守城费用与采伐飘字调整；**不是无加速自然通关**。
- 1280 档第 9 日曾被连续回宗扣空。以其第 10 日快存作独立压力复测，仅在内存统一起始 300 灵币，约 18 秒模拟时间不操作：改前 4 次回宗余 160，改后两个视口各 2 次余 271。敌人压制未移除，非固定随机种子的平衡统计。
- 隔离专项档布置材料、资源、建筑与近敌，实点淬炼、丹鼎重装、供奉、工单、折跃和星图。玄铁斧一次 13 木，紫金镐六处合计 18 原矿且只有一条总量飘字。两种视口各做 16 次战斗覆盖丹灶的点击回归。设定境界、电力并调用升维、占领逻辑加速至第六重，结算 +100000 灵币一次，展卷、回顾、保存再读、缺失五象段水合均未重复发奖。联机只测倒地计时和客机权限，未开真实双人房。
- 两轮共 80 个 HUD 采样，所测可见控件相交面积 0 px²；控制台异常及 HTTP 4xx/5xx 为 0。工具场景 120 帧采样约 59.95 FPS，P95 16.8 ms；不能据此保证全程 120 Hz。CLI：变更 JS/MJS 语法、Python 编译、18 组仿真、56 项桌面资产、63/63 发布文件 SHA-256 一致。浏览器样本另经 Python 与提取的 Electron 校验函数检查；未运行 Electron 窗口或上线部署。
- 8765 被另一服务占用，未中断对端。原版用 8766，修改版用 8767，**指定端口 8765 仍需复核**。开工已同步 aac20b8，之后远端复核需要 GitHub 重新认证。本轮只本地提交，未推送。

### 下一棒

1. 恢复仓库身份后先核对远端 main；若 Antigravity 已推进，保留本地提交再变基并重跑全部验收。端口释放后用上节 8765 命令复测。勿共享或提交测试存档、压缩包、自动化截图。
2. 以不同世界种子分别走耕作、商贸与守城路线，观察第 5–10 日首领压营、矿脉耗尽后的再投产和紫金首件时点。补跑真实多人、120 Hz 及后期密集实体长时帧耗。
3. 回退使用 `git revert <本次提交号>`，无需降级存档格式。操作前单独备份个人存档。
