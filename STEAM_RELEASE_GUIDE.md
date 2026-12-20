# 《灵枢纪元：万象宗门》v2.7.0 Steam 上架与独立打包实战指南

> **结论先行：已就绪，可直接封装上架 Steam！**  
> 本项目 `desktop/` 已升级至 **v2.7.0 发售级工程配置**：内嵌零依赖 Node.js 本地服务与**原子刷盘 + `.bak` 自动容灾恢复存档引擎**，**无需玩家安装 Python 或浏览器**，双击即玩独立 Windows `.exe`（并原生支持 macOS / Linux / Steam Deck），同时内置 **动态安全加载 `steamworks.js`** 桥接（成就 / 叠加层 / 云存档，离线零崩溃自动降级）。

---

## 一、为什么纯 HTML5 / Canvas 游戏适合直接上架 Steam？

Steam 仅要求交付原生可执行文件，不限制底层引擎。Steam 上已有大量百万销量级像素动作肉鸽、像素 ARPG 与传送带自动化名作采用纯 HTML5 Canvas + Electron / Web 桌面壳封装发售。

**本项目 v2.7.0 `desktop/` 发售级工程保障：**
1. **完整 22 模块白名单打包**：`desktop/package.json` 严格声明 `../index.html`、`../css/style.css` 与全部 **22 个核心 JS 模块**（含 `js/realm.js` 程序化秘境、`js/bonds.js` 伙伴羁绊终章、`js/intro.js` 电影感序章、`js/spacebattle.js` 360° 太空舰队战、`js/achievements.js` 24 项成就、`js/portraits.js` 64×64 像素立绘、`js/landmarks.js` 大世界奇观、`js/cosmos.js` 诸天星图与轮回 NG+、`js/factions.js` 六大势力外交等），自动剔除 `saves/`、`feedback/`、`*.map`、`*.bak`、`steam_appid.txt`。
2. **动态安全 Steamworks 接入（免改代码）**：`desktop/main.js` 已内置动态 `require('steamworks.js')` 加载器，自动按 `环境变量 STEAM_APP_ID` → `Steam 启动器上下文` → `steam_appid.txt` 顺序解析 AppID 并激活 `electronEnableSteamOverlay()`；若本机未安装 SDK 或 Steam 客户端离线，**零报错自动降级为本地存档模式**，绝不闪退。
3. **发售级存档容灾机制**：每次保存前校验现有主存档完整后先滚动写入 `<slot>.json.bak`，再通过 `fsync` 刷盘 + 临时文件原子 `rename` 替换 `<slot>.json`；若遭遇断电/异常导致主存档损坏，下次读档自动隔离坏档现场并无缝从 `.bak`（或 Steam Cloud）无损恢复！
4. **原生桌面游戏体验**：单实例防多开、`1280×720+` 高清像素自适应窗口、`F11` / `Alt+Enter` 无缝全屏、正式包禁用 `F5`/`Ctrl+R` 防误触丢进度、原生支持手柄与 Steam Deck。

---

## 二、一步步打包独立 Windows `.exe` 与 Steam Depot

### 1. 安装 Node.js（仅开发者打包机需要）
安装 **Node.js 20 LTS 或更高版本**：
- 官网下载：<https://nodejs.org/>
- 或在 PowerShell 一键安装：
  ```powershell
  winget install OpenJS.NodeJS.LTS
  ```

### 2. 资源完整性自检 + 本地试玩桌面版
```powershell
cd C:\Users\32197\.gemini\antigravity\scratch\lingshu-era\desktop
npm install
npm run verify:assets   # 校验 index.html + style.css + 全部 22 个核心 JS 模块无缺失
npm start               # 启动原生桌面版试玩（F11 / Alt+Enter 全屏）
```
> 调试模式可运行 `npm run start:dev` 附带独立 DevTools。

### 3. 一键构建 Steam 上传目录与独立 `.exe`
```powershell
# ① 构建 Steam Windows x64 Depot 目录（强烈推荐用于 SteamPipe，支持 KB 级差量热更新！）
npm run build:steam
# 输出目录: desktop/dist/win-unpacked/
# 内含: LingShuEra.exe + resources/game/(index.html, css/, js/)

# ② 构建 Windows 标准安装版 + 单文件绿色便携版（适合发给主播/玩家提前试玩）
npm run build:win
# 输出文件:
#   desktop/dist/LingShuEra-Setup-2.7.0-x64.exe
#   desktop/dist/LingShuEra-Portable-2.7.0-x64.exe

# ③ 可选：构建 Linux / Steam Deck 原生 Depot 目录
npm run build:steam:linux
```
> **替换图标**：将 `256×256` 多尺寸图标保存为 `desktop/build/icon.ico`（macOS 为 `icon.icns`），重新构建即自动生效。

---

## 三、启用 Steamworks 原生成就 / 叠加层 / 云存档（无需改代码！）

`desktop/main.js` 与 `js/achievements.js` 已经完整打通 `window.lingshuDesktop.steam.*`，只需 2 步即可开启原生 Steam 集成：

1. 在 `desktop/` 目录安装 `steamworks.js`：
   ```powershell
   npm install --save-optional steamworks.js
   ```
   > `desktop/package.json` 已预置 `"asarUnpack": ["**/*.node", "node_modules/steamworks.js/**/*"]`，原生 `.node` 与 `steam_api64.dll` 打包零踩坑。
2. 本地开发测试叠加层与成就时，在 `desktop/` 新建 `steam_appid.txt`（仅填测试 ID `480` 或你的正式 AppID），保持本机 Steam 客户端登录运行，执行 `npm start` 即可测试 `Shift+Tab` 叠加层与原生成就弹窗。
   - **重要**：`desktop/package.json` 已默认排除 `steam_appid.txt` 打包进发布产物，正式从 Steam 客户端启动游戏时由 Steam 自动注入你的正式 AppID。

### 24 项 Steam 成就 API ID 完整对照表（直接录入 Steamworks 后台）

游戏内 `js/achievements.js` 达成任一成就时，已自动调用 `window.lingshuDesktop.steam.unlockAchievement(id)`。在 Steamworks 后台「统计与成就 -> 成就」中录入以下 24 个 **API 名称**即可 1:1 对应触发：

| 序号 | Steam 成就 API 名称 | 中文名称 | 触发条件摘要 |
| :---: | :--- | :--- | :--- |
| 1 | `ACH_FIRST_FIELD` | 初辟灵田 | 首次开垦并种下灵田作物 |
| 2 | `ACH_HARVEST` | 仓廪实兮 | 累计收获灵植达成里程碑 |
| 3 | `ACH_EMBER` | 残火重燃 | 点燃宗门起家第一簇灯火 |
| 4 | `ACH_FISH` | 灵泉垂钓 | 首次灵泉垂钓成功 |
| 5 | `ACH_SCAVENGE` | 拾遗旧世 | 深入现代废墟完成首次搜刮 |
| 6 | `ACH_FIRST_BLOOD` | 斩妖初试 | 首次击败野外敌怪或尸煞 |
| 7 | `ACH_SLAYER` | 荡魔尊者 | 累计斩杀妖魔达成百斩里程碑 |
| 8 | `ACH_SCROLL` | 功法初成 | 研习并掌握宗门流派功法卷轴 |
| 9 | `ACH_CANNON` | 破城雷威 | 投入攻城器械与军团破城 |
| 10 | `ACH_DISCIPLES` | 桃李满门 | 招募门人壮大宗门规模 |
| 11 | `ACH_THRONE` | 九州共主 | 攻克并统御九州城池势力 |
| 12 | `ACH_TAME` | 山海初契 | 首次成功驯服山海异兽 |
| 13 | `ACH_BEASTLORD` | 万兽朝宗 | 拥有多头神兽并形成兽群战力 |
| 14 | `ACH_AUTOMATION` | 天工产线 | 搭建传送带自动化工业产线 |
| 15 | `ACH_GRID` | 灵能电网 | 建成高功率宗门灵能发电网络 |
| 16 | `ACH_WONDERS` | 奇观铸世 | 探索或建成本土奇观地标 |
| 17 | `ACH_ERA4` | 赛博飞升 | 推动文明演进至高阶工业/赛博纪元 |
| 18 | `ACH_GOLDEN_CORE` | 金丹大道 | 渡劫突破踏入高阶修仙境界 |
| 19 | `ACH_STARSEA` | 踏足星海 | 晋升宇宙尺度开启诸天星图 |
| 20 | `ACH_SPACE_ARMADA` | 星海舰队司令 | 深空舰队战击毁敌方轨道泰坦母舰 |
| 21 | `ACH_MEGASTRUCTURE` | 天工星际巨构 | 建成戴森灵环/降维打击炮/星门枢纽 |
| 22 | `ACH_MULTIVERSE` | 万界至尊 | 登临最高宇宙维度统治诸天 |
| 23 | `ACH_BOND_OATH` | 月下同契 | 完成核心伙伴羁绊终章并缔结誓约 |
| 24 | `ACH_APEX_TRIAL` | 万界归源 | 通关三阶段【万界归源终极试炼】 |

---

## 四、Steamworks 发售前总核对清单（Release Pre-Flight Checklist）

### 1. Steam Direct 资质与商店页
- [ ] 注册 [Steamworks Partner](https://partner.steamgames.com/) 账号，提交银行收款与 **W-8BEN** 税务表（中美协定预扣税降至 10%）。
- [ ] 支付 **$100 Steam Direct 保证金** 获取正式 AppID（净营收满 $1,000 后退还）。
- [ ] 至少在发售前 **14 天** 公开「即将推出」中英文商店页，并如实勾选 AI 披露表：**本体玩法/像素美术 100% 确定性离线实现，仅提供玩家自选接入本地大模型接口（默认关闭、断网完整可玩）**。

### 2. Steam 商店与库视觉资产尺寸（Valve 最新标准）
> **审核红线**：基础商店胶囊图**只能**包含游戏美术与标题 Logo，**严禁**放折扣、好评、标语或角标，否则打回。

| 资产名称 | 必填尺寸（像素） | 展示位置 |
| :--- | :--- | :--- |
| **标题胶囊图 (Header Capsule)** | `920 × 430` | 商店页顶部、推荐位、大屏幕模式 |
| **主胶囊图 (Main Capsule)** | `1232 × 706` | Steam 首页主轮播 |
| **小胶囊图 (Small Capsule)** | `462 × 174` | 搜索列表、热销/新品榜（缩到极小仍需看清标题） |
| **竖版胶囊图 (Vertical Capsule)** | `748 × 896` | 季节大促主视觉 |
| **库胶囊图 (Library Capsule)** | `600 × 900` | 玩家 Steam 库竖版封面 |
| **库英雄横幅 (Library Hero)** | `3840 × 1240` | 库详情页顶部大图（不放文字） |
| **库 Logo (Library Logo)** | `1280 × 720` | 透明底 PNG，叠加在 Hero 上 |
| **实机游戏截图** | `1920 × 1080`（≥ 5 张） | 建议展示：残火灵田、传送带产线、山海灵兽与肉鸽秘境、城头剑舞羁绊、360° 深空舰队决战 |

### 3. 发售前技术自检（v2.7.0 必验项）
- [ ] 运行 `npm run verify:assets` 确认全部 **22 个核心 JS 模块**无缺失。
- [ ] 验证 `desktop/dist/win-unpacked/` 中**不含** `steam_appid.txt`、`saves/`、`feedback/`、`server.py`。
- [ ] 真机实测分辨率：`1280×720`（标准）、`1440×900`（宽屏）、`1280×800`（Steam Deck），以及手柄（左摇杆移动 + 右摇杆太空瞄准 + 秘境无软锁）。
- [ ] 真机实测完整闭环：电影感 12 秒开场序章（可跳过）→ 启蒙漫游 → 矿洞存档/读档层坐标还原 → 秘境中途存读档残血保真 → 伙伴城头剑舞终章 → 三阶段万界归源终极试炼 → 轮回转生 NG+。
- [ ] 真机实测无障碍设置（关闭震屏 / 减弱闪光 / 低特效 / 字体缩放）与存档损坏 `.bak` 自动恢复。

### 4. SteamPipe 上传配置（VDF 模板）
1. 在 Steamworks SDK 中找到 `tools/ContentBuilder/builder/steamcmd.exe`。
2. `depot_build_<DepotID>.vdf`：
   ```vdf
   "DepotBuildConfig"
   {
     "DepotID" "<你的DepotID>"
     "ContentRoot" "C:\Users\32197\.gemini\antigravity\scratch\lingshu-era\desktop\dist\win-unpacked"
     "FileMapping"
     {
       "LocalPath" "*"
       "DepotPath" "."
       "recursive" "1"
     }
     "FileExclusion" "*.pdb"
     "FileExclusion" "steam_appid.txt"
   }
   ```
3. `app_build_<AppID>.vdf`：
   ```vdf
   "AppBuild"
   {
     "AppID" "<你的AppID>"
     "Desc" "LingShu Era v2.7.0 Windows x64"
     "BuildOutput" ".\output\"
     "ContentRoot" "."
     "Depots"
     {
       "<你的DepotID>" "depot_build_<DepotID>.vdf"
     }
   }
   ```
4. 上传并在 Steamworks 后台 **SteamPipe -> 版本** 中点击「设为上线（Set Live）」：
   ```powershell
   .\steamcmd.exe +login <你的Steam开发账号> +run_app_build "app_build_<AppID>.vdf" +quit
   ```
5. 在 **安装 -> 通用安装** 中将启动可执行文件设为 `LingShuEra.exe`（Windows 64-bit）。

### 5. Steam 云存档（Auto-Cloud）零代码配置
在 Steamworks 后台 **应用程序 -> Steam 云 -> 自动云配置** 中新增规则（推荐仅同步 `*.json`，本地 `.bak` 留作本机瞬断容灾）：
- **Windows Root**：`WinAppDataRoaming` ｜ **Subdirectory**：`LingShuEra/saves` ｜ **Pattern**：`*.json`
- **macOS 根覆盖**：`MacAppSupport` → `LingShuEra/saves`
- **Linux / Steam Deck 根覆盖**：`LinuxXdgConfigHome` → `LingShuEra/saves`
- 推荐配额：单用户 `100 MB`、文件上限 `50` 个。

### 6. 宣发与长尾增长建议
- **首 15 秒反差剪辑**：荒原残火种下第一粒灵稻 → 自动化灵能传送带与电网 → 山海神兽与肉鸽秘境 → 月下城头剑舞誓约 → 360° 深空舰队决战归源星主。
- **免费 Demo + Steam 新品节 (Next Fest)**：直接用 `npm run build:steam` 打出 Demo 参加新品节攒愿望单，正式发售采用亲民定价 + 创意工坊 MOD 拓展（外置 `resources/game/js/` 天然便于开放 MOD）。
