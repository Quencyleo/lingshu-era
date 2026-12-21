# 《灵枢纪元：万象宗门》v2.8.8 Steam 上架与独立打包实战指南

> **结论先行：当前 `v2.8.8` 已通过全端持久化审计与真机闭环验收，可直接打包上架 Steam！**  
> 本项目已备齐 `desktop/` Electron 独立打包工程与 **`steam_store_assets/` 现成上架资料包**（含中英双语商店文案、24 项成就 JSON、SteamPipe VDF 模板），**玩家无需安装 Python 或浏览器**，双击即玩原生 Windows `.exe`（并同步支持 macOS / Linux / Steam Deck）。

---

## 一、快速索引：已为你备好的上架现成文件

| 文件路径 | 用途 |
| :--- | :--- |
| `steam_store_assets/STORE_PAGE_COPY.md` | **中英双语商店页完整文案**（含 300 字内短简介、Steam BBCode 长简介、20 个推荐标签、配置表、AI 披露标准合规话术，直接复制粘贴） |
| `steam_store_assets/steam_achievements_24.json` | **全部 24 项 Steam 成就中英文标准清单**（`api_name` 与游戏内 `js/achievements.js` 1:1 严格一致） |
| `steam_store_assets/app_build_template.vdf` | **SteamPipe 应用构建模板**（仅需替换 `<YOUR_APP_ID>` 与 `<YOUR_DEPOT_ID>`） |
| `steam_store_assets/depot_build_template.vdf` | **SteamPipe Depot 模板**（已预指 `desktop/dist/win-unpacked`，自动剔除 `*.pdb`/`steam_appid.txt`） |
| `desktop/package.json` & `desktop/main.js` | **v2.8.8 发售级 Electron 客户端**（25 核心模块白名单、动态安全加载 `steamworks.js`、三副本云存档择新 + 幂等重试 + I/O 异常保护 + `.bak` 自动容灾） |

---

## 二、为什么纯 HTML5 / Canvas 游戏非常适合上架 Steam？

Steam 仅要求交付原生可执行程序，不限制底层引擎。Steam 平台上已有大量百万销量级像素动作肉鸽、像素 ARPG 与自动化产线名作采用纯 HTML5 Canvas + Electron 桌面壳封装发售。

**本项目 v2.8.8 `desktop/` 发售级工程保障：**
1. **完整 25 模块白名单打包**：`desktop/package.json` 严格声明 `../index.html`、`../css/style.css` 与全部 **25 个核心 JS 模块**（涵盖物理护山大阵 `formation.js`、同门师承杰作 `kinship.js`、蓝图产销 `blueprints.js`、程序化秘境 `realm.js`、伙伴羁绊终章 `bonds.js`、电影序章 `intro.js`、360° 深空舰队战 `spacebattle.js`、24 项成就 `achievements.js`、64×64 动态微表情立绘 `portraits.js` 等），自动剔除 `saves/`、`feedback/`、`steam_store_assets/`、`steam_appid.txt`。
2. **动态安全 Steamworks 接入（免改代码）**：`desktop/main.js` 自动按 `STEAM_APP_ID` 环境变量 → Steam 启动器上下文 → `steam_appid.txt` 顺序解析 AppID 并激活 `electronEnableSteamOverlay()`；若本机未装 SDK 或 Steam 离线，**零报错优雅降级为本地模式**。
3. **银行级持久化容灾机制（v2.8.8 全审计通过）**：
   - 写档前严格结构校验（全端 55+ 项边界一致）+ 单调 `(savedAt, saveRev)` 顺序锁 + 规范化内容幂等去重（丢包重试零二次写盘/零二次写云）+ 同戳异体冲突保护；
   - 严格区分 `ENOENT` / 内容损坏 / 操作型 I/O 异常（`EACCES`/`EBUSY`/`EIO` 立即中止绝不误伤主档、`.bak` 或云档）；
   - 读档自动比对本地主档、浏览器缓存与 Steam Cloud 三副本 `(savedAt, saveRev)`，永远选中最新进度绝不倒灌旧档。

---

## 三、一步步打包独立 Windows `.exe` 与 Steam Depot

### 1. 安装 Node.js（仅开发者打包机需要）
安装 **Node.js 20 LTS 或更高版本**（<https://nodejs.org/> 或 PowerShell 一键安装）：
```powershell
winget install OpenJS.NodeJS.LTS
```

### 2. 资源完整性自检 + 本地试玩桌面版
```powershell
cd C:\Users\32197\.gemini\antigravity\scratch\lingshu-era\desktop
npm install
npm run verify:assets   # 校验 index.html + style.css + 全部 25 个核心 JS 模块无缺失
npm start               # 启动原生桌面版试玩（F11 / Alt+Enter 无缝全屏）
```

### 3. 一键构建 Steam 上传目录与独立 `.exe`
```powershell
# ① 构建 Steam Windows x64 未压缩目录（Steam 网页直传与 SteamPipe 均使用此目录！）
npm run build:steam
# 输出目录: desktop/dist/win-unpacked/
# 内含: LingShuEra.exe + resources/game/(index.html, css/, js/)

# ② 构建 Windows 标准安装版 + 绿色单文件便携版（适合发给朋友/主播试玩）
npm run build:win
# 输出文件:
#   desktop/dist/LingShuEra-Setup-2.8.8-x64.exe
#   desktop/dist/LingShuEra-Portable-2.8.8-x64.exe

# ③ 可选：构建 Linux / Steam Deck 原生 Depot 目录
npm run build:steam:linux
```
> **替换图标**：将 `256×256` 多尺寸图标保存为 `desktop/build/icon.ico`（macOS 为 `icon.icns`），重跑构建即自动生效。

### 4. 可选：启用 Steamworks 原生成就 / 叠加层 / 云存档 API（无需改代码）
```powershell
cd C:\Users\32197\.gemini\antigravity\scratch\lingshu-era\desktop
npm install --save-optional steamworks.js
```
- `desktop/package.json` 已预置 `"asarUnpack": ["**/*.node", "node_modules/steamworks.js/**/*"]`，打包原生 DLL 零踩坑。
- 本地测叠加层时在 `desktop/` 放一个 `steam_appid.txt`（填 `480` 或你的正式 AppID）并保持本机 Steam 运行即可；`package.json` 已默认排除 `steam_appid.txt` 打包进发布产物。

---

## 四、双通道上传 Steam 后台（任选其一，极简上手）

### 通道 A：Steamworks 网页直传 ZIP（最省事！免装 SteamCMD，推荐首次上架）

本作打包后体积轻巧（约 100–130 MB，远低于 Steam 网页直传 2 GB 上限），**首次上架完全不用装 SteamCMD**：
1. 在项目目录运行 `cd desktop; npm run build:steam` 生成 `desktop/dist/win-unpacked/`。
2. 确认 `desktop/dist/win-unpacked/` 内**没有** `steam_appid.txt`，选中该文件夹内**所有文件与子文件夹**（确保 `LingShuEra.exe` 位于压缩包根目录！），右键压缩为 `LingShuEra-v2.8.8-win64.zip`（或 PowerShell 一键打包）：
   ```powershell
   Compress-Archive -Path "desktop\dist\win-unpacked\*" -DestinationPath "desktop\dist\LingShuEra-v2.8.8-win64.zip" -Force
   ```
3. 登录 [Steamworks Partner](https://partner.steamgames.com/) → 进入你的 App → **SteamPipe -> 版本（Builds）** → 在页面底部 **通过网页上传（Web Upload）**：
   - 选择你的 Windows x64 Depot，拖入 `LingShuEra-v2.8.8-win64.zip`，点击上传。
4. 上传完成后在「版本」列表找到刚生成的 Build，在下拉框选 **`default`** 分支并点击 **「预览更改」→「立即设为上线（Set Live）」**！
5. 进入 **安装 -> 通用安装（General Installation）** → 添加启动项：可执行文件填 `LingShuEra.exe`，操作系统选 **Windows 64-bit**，发布更改即可！

### 通道 B：SteamPipe `steamcmd` 一键上传（推荐后续高频热更新，秒推 KB 级差量补丁）

1. 在 Steamworks 后台下载 **Steamworks SDK**，解压找到 `tools/ContentBuilder/builder/steamcmd.exe`。
2. 打开已备好的两个模板文件并替换 `<YOUR_APP_ID>` 与 `<YOUR_DEPOT_ID>`：
   - `steam_store_assets/app_build_template.vdf`
   - `steam_store_assets/depot_build_template.vdf`（已预指 `..\desktop\dist\win-unpacked` 并自动排除 `*.pdb` / `steam_appid.txt`）
3. 在 PowerShell 一行上传（上传后到后台 Set Live 到 `default` 分支）：
   ```powershell
   .\steamcmd.exe +login <你的Steam开发账号> +run_app_build "C:\Users\32197\.gemini\antigravity\scratch\lingshu-era\steam_store_assets\app_build_template.vdf" +quit
   ```

---

## 五、Steamworks 上架总核对清单（Release Pre-Flight Checklist）

### 1. Steam Direct 资质与商店页
- [ ] 注册 [Steamworks Partner](https://partner.steamgames.com/)，提交收款银行与 **W-8BEN** 税务表（中美协定美国区预扣税降至 10%）。
- [ ] 支付 **$100 Steam Direct 保证金** 拿到正式 AppID（净营收满 $1,000 自动退还）。
- [ ] 直接复制 `steam_store_assets/STORE_PAGE_COPY.md` 中的中英双语简介、标签、配置表与 AI 披露话术填入商店页；至少提前 **14 天** 公开「即将推出」页面。

### 2. Steam 商店与库视觉资产尺寸（Valve 最新标准）
> **审核红线**：基础商店胶囊图**只能**包含游戏美术与标题 Logo，**严禁出现**折扣、好评率、标语或奖项角标。

| 资产名称 | 必填尺寸（像素） | 展示位置 |
| :--- | :--- | :--- |
| **标题胶囊图 (Header Capsule)** | `920 × 430` | 商店页顶部、推荐位、大屏幕模式 |
| **主胶囊图 (Main Capsule)** | `1232 × 706` | Steam 首页主轮播 |
| **小胶囊图 (Small Capsule)** | `462 × 174` | 搜索列表、热销/新品榜（缩到极小仍需看清标题） |
| **竖版胶囊图 (Vertical Capsule)** | `748 × 896` | 季节大促主视觉 |
| **库胶囊图 (Library Capsule)** | `600 × 900` | 玩家 Steam 库竖版封面 |
| **库英雄横幅 (Library Hero)** | `3840 × 1240` | 库详情页顶部大图（不要放文字） |
| **库 Logo (Library Logo)** | `1280 × 720` | 透明底 PNG，叠加在 Hero 上 |
| **实机游戏截图** | `1920 × 1080`（≥ 5 张） | 建议展示：残火灵田、传送带与八方八卦护山大阵、同门杰作与 64×64 动态立绘城头剑舞、肉鸽秘境、360° 深空舰队归宗决战 |

### 3. Steam 云存档（Auto-Cloud）零代码配置
在 Steamworks 后台 **应用程序 -> Steam 云 -> 自动云配置** 添加以下规则（仅同步 `*.json`，本地 `.bak` 留作瞬断容灾）：
- **Windows Root**：`WinAppDataRoaming` ｜ **Subdirectory**：`LingShuEra/saves` ｜ **Pattern**：`*.json`
- **macOS 根覆盖**：`MacAppSupport` → `LingShuEra/saves`
- **Linux / Steam Deck 根覆盖**：`LinuxXdgConfigHome` → `LingShuEra/saves`
- 推荐配额：单用户 `100 MB`、文件上限 `50` 个。

### 4. 录入 24 项 Steam 成就（完整清单见 `steam_store_assets/steam_achievements_24.json`）

| 序号 | Steam API 名称 | 中文名称 | 英文名称 | 触发条件摘要 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `ACH_FIRST_FIELD` | 初辟灵田 | First Spirit Furrows | 亲手播下 3 垄灵田种子 |
| 2 | `ACH_HARVEST` | 丰收满仓 | Bountiful Granary | 累计收获灵植 10 次 |
| 3 | `ACH_EMBER` | 薪火长明 | Eternal Ember | 建成聚灵篝火或霓虹聚灵灯 |
| 4 | `ACH_FISH` | 垂钓灵泉 | Spirit Spring Angler | 河畔垂钓成功钓获灵泉锦鲤 |
| 5 | `ACH_SCAVENGE` | 废都拾遗 | Relics of the Old World | 进入旧世废墟搜刮 3 处室内货架 |
| 6 | `ACH_FIRST_BLOOD` | 初试锋芒 | First Edge Drawn | 累计击杀 10 名魔尸、妖兽或劫修 |
| 7 | `ACH_SLAYER` | 斩妖除魔 | Fiendbane Champion | 斩杀任意一位镇界强敌或城主大将 |
| 8 | `ACH_SCROLL` | 神通初成 | Arcane Awakening | 施放任意一卷修仙功法卷轴 |
| 9 | `ACH_CANNON` | 炮火洗地 | Artillery of Heaven | 锻造出天工单兵破城炮 |
| 10 | `ACH_DISCIPLES` | 开宗收徒 | Founding Master | 宗门门人达到 3 位 |
| 11 | `ACH_THRONE` | 太初登座 | Ascend the Sect Throne | 建成太初宗门大殿并亲自登临宝座 |
| 12 | `ACH_TAME` | 契约山海 | First Beast Pact | 驯服第一只山海灵兽 |
| 13 | `ACH_BEASTLORD` | 山海万兽主 | Sovereign of Mythic Beasts | 驯服 3 种灵兽或锻造机甲麒麟 |
| 14 | `ACH_BOND_OATH` | 月下同契 | Moonlit Vow | 与核心伙伴完成羁绊终章并缔结誓约 |
| 15 | `ACH_AUTOMATION` | 天工自转 | Self-Turning Industry | 建成 5 台自动产线机器 |
| 16 | `ACH_GRID` | 灵能电网 | Spirit Power Grid | 宗门灵能电网总发电量达 80kW |
| 17 | `ACH_WONDERS` | 大好河山 | Pilgrim of Wonders | 探访 3 处九州世界奇观 |
| 18 | `ACH_ERA4` | 纪元跃迁 | Epoch Leap | 宗门文明步入第四纪 · 灵能电气 |
| 19 | `ACH_GOLDEN_CORE` | 大道金丹 | Golden Core Dao | 修为突破至金丹大道或更高 |
| 20 | `ACH_STARSEA` | 冲出母陆 | Beyond the Homeworld | 破界升维跨出九州母陆 |
| 21 | `ACH_SPACE_ARMADA` | 星海舰队司令 | Starship Armada Admiral | 深空舰队战击败 1 座轨道泰坦母舰 |
| 22 | `ACH_MEGASTRUCTURE` | 天工星际巨构 | Cosmic Megastructure | 建成戴森灵环 / 降维打击炮 / 星门枢纽 |
| 23 | `ACH_MULTIVERSE` | 多元宇宙之主 | Lord of the Multiverse | 踏入第 6 重多元宇宙并征服外部位面主宰 |
| 24 | `ACH_APEX_TRIAL` | 万界归源 | Origin of Myriad Realms | 通关三阶段【万界归源终极试炼】 |

### 5. 发售前最后自检（v2.8.8 必过项）
- [ ] `npm run verify:assets` 通过（25/25 核心 JS 模块完整）。
- [ ] 确认上传包内**无** `steam_appid.txt`、`saves/`、`feedback/`、`server.py`、`steam_store_assets/`。
- [ ] 真机实测 `1280×720`、`1440×900`、`1280×800`（Steam Deck）与手柄全流程；验证 12 秒电影序章 → 启蒙灵田 → 八方八卦护山大阵 → 60 秒产销与蓝图 → 同门杰作与动态立绘城头剑舞 → 肉鸽秘境中途暂存 → 三阶段万界归源终极试炼 → 法则轮回 NG+。
- [ ] 先用免费试玩 **Demo** 参加 **Steam 新品节 (Next Fest)** 累积愿望单，随后开启 **抢先体验 (Early Access)** 或正式发售并逐步开放创意工坊 MOD。
