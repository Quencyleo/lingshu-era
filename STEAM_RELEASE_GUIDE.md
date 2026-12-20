# 《灵枢纪元：万象宗门》Steam 上架与独立打包实战指南

> **结论先行：完全可以上架 Steam！**  
> 本项目已配置好完整的 `desktop/` Electron 打包工程，内置 Node.js 本地服务与存档/本地 GPT 代理，**玩家无需安装 Python 或浏览器**，双击即可运行独立 Windows `.exe`（并同步支持 macOS / Linux / Steam Deck）。

---

## 一、为什么 HTML5 / Canvas 游戏可以顺利上架 Steam？

Steam 并不限制游戏引擎，只要求交付可执行的桌面程序。像本作这样 **纯 HTML5 Canvas + WebAudio + 原生 JS（零外部运行时依赖）** 的像素游戏，用 Electron 封装后与原生客户端体验一致，反而具备跨平台成本低、更新包极小、天然适配 MOD/创意工坊的优势。

**Steam 真实成功案例：**
- **《吸血鬼幸存者 (Vampire Survivors)》**：早期爆火版本即使用 HTML5/Phaser + Electron（Web 技术栈封装）上架 Steam，销量突破数百万份。
- **《远星物语 (CrossCode)》**：纯 HTML5 Canvas + JavaScript（Impact.js）配合 NW.js 上架 Steam，像素画面与 60FPS 动作手感广受好评。
- **《异形工厂 (shapez)》**：纯 HTML5 Canvas + Electron 打包上架 Steam 的自动化产线名作（与本作传送带产线机制高度同源）。
- **《OMORI》/ 大量独立像素 RPG**：同样采用 Web 渲染壳 + 桌面封装登陆 Steam 并支持成就与云存档。

**本项目 `desktop/` 的架构优势：**
- `desktop/main.js` 内嵌零依赖 Node.js HTTP 服务，完整接管静态资源加载、`/api/save`、`/api/load/:slot`、`/api/saves` 和 `/api/llm` 本地大模型代理，**彻底移除 Python 依赖**。
- 存档使用原子写入（先写 `.tmp` 再重命名），保存到标准系统用户目录 `%APPDATA%\LingShuEra\saves`，杜绝意外断电坏档，且天然支持 Steam 自动云存档。
- 支持 `F11` / `Alt+Enter` 无缝全屏切换、单实例防多开、`1280×720+` 高清像素窗口与干净退出。

---

## 二、一步步打包独立 Windows `.exe` 与 Steam Depot

### 1. 安装 Node.js（仅开发者本机打包时需要）
安装 **Node.js 20 LTS 或更高版本**：
- 官网下载：<https://nodejs.org/>
- 或在 PowerShell 一键安装：
  ```powershell
  winget install OpenJS.NodeJS.LTS
  ```
安装完成后重开终端，确认 `node -v` 与 `npm -v` 正常输出。

### 2. 安装依赖并本地试玩桌面版
```powershell
cd C:\Users\32197\.gemini\antigravity\scratch\lingshu-era\desktop
npm install
npm start
```
> 提示：开发调试时可运行 `npm run start:dev` 打开独立 DevTools；游戏中按 `F11` 或 `Alt+Enter` 切换全屏。

### 3. 生成 Steam 专用上传目录（推荐）与独立 `.exe`
```powershell
# ① 生成 Steam Depot 未压缩目录（SteamPipe 差量更新最快，强烈推荐用于 Steam 上传！）
npm run build:steam
# 输出目录: desktop/dist/win-unpacked/
# 内含: LingShuEra.exe + resources/game/(index.html, css/, js/)

# ② 生成独立 Windows 安装包 + 绿色单文件便携版（适合发给朋友/主播/QQ群试玩）
npm run build:win
# 输出文件:
#   desktop/dist/LingShuEra-Setup-1.0.0-x64.exe      (标准安装版)
#   desktop/dist/LingShuEra-Portable-1.0.0-x64.exe   (免安装单文件版)
```
> **替换游戏图标**：在 `desktop/build/` 下放入 `icon.ico`（256×256 多尺寸 ICO），重新构建即自动生效。  
> **为什么 Steam 用 `win-unpacked` 而不是安装包？** Steam 客户端本身就是安装器，直接上传散装目录后，后续你每次更新几 KB 的 `js/config.js` 或 `js/sprites.js`，SteamPipe 仅会推送几 KB 的差量补丁，玩家秒更新！

---

## 三、可选：接入 Steamworks SDK（叠加层 / 成就 / 云存档 API）

如果只需要上架 + 自动云存档，**不装任何 Steam 插件也能直接通过审核**。如需 **Steam 成就** 与 **Shift+Tab 叠加层**，只需 3 步：

1. 在 `desktop/` 安装社区最成熟的原生绑定库：
   ```powershell
   npm install steamworks.js
   ```
2. 本地开发测试时，在 `desktop/` 新建 `steam_appid.txt`，内容仅填一行 `480`（Valve 测试用 Spacewar ID；正式上架前务必删掉该文件，由 Steam 启动器注入你的正式 AppID）。
3. 打开 `desktop/main.js`，取消顶部 `Steamworks SDK 集成钩子` 注释块，将 `STEAM_APP_ID` 改为你的正式 AppID。
   - `steamworks.electronEnableSteamOverlay()` 会自动激活 Electron 中的 `Shift+Tab` 叠加层。
   - `desktop/package.json` 已预配置 `"asarUnpack": ["**/*.node"]`，打包不会损坏原生 `.node` 模块。
   - 前端可通过 `window.lingshuDesktop.steam.unlockAchievement('ACH_FIRST_REALM')` 直接触发原生成就弹窗。

---

## 四、Steamworks 上架实战 Checklist（避坑清单）

### 1. Steam Direct 资质与 $100 保证金
- [ ] 注册 [Steamworks Partner](https://partner.steamgames.com/) 开发者账号（个人或企业均可）。
- [ ] 填写银行收款信息与美国税务表（中国大陆开发者填 **W-8BEN**，依中美税收协定可将美国区预扣税降至 10%）。
- [ ] 支付 **$100 Steam Direct 保证金** 获得专属 **AppID**（单款游戏净营收满 $1,000 后 Valve 自动全额退还）。
- [ ] 准备英文 + 简体中文商店页文案，至少在正式发售前 **14 天** 公开“即将推出”商店页。

### 2. Steam 商店胶囊图最新尺寸清单（2024–2026 官方标准）
> **审核红线**：基础商店胶囊图**只能**包含游戏美术与标题 Logo，**严禁出现**折扣、好评率、获奖角标或营销标语（如“十合一爽游”“抢先体验”），否则会被人工审核打回。

| 资产名称 | 必填尺寸（像素） | 展示位置 |
| :--- | :--- | :--- |
| **标题胶囊图 (Header Capsule)** | `920 × 430` | 商店页顶部、推荐位、大屏幕模式 |
| **主胶囊图 (Main Capsule)** | `1232 × 706` | Steam 首页主轮播推荐 |
| **小胶囊图 (Small Capsule)** | `462 × 174` | 搜索列表、热销榜、新品榜（Logo 必须缩到极小仍清晰！） |
| **竖版胶囊图 (Vertical Capsule)** | `748 × 896` | 季节大促主视觉位 |
| **库胶囊图 (Library Capsule)** | `600 × 900` | 玩家 Steam 库封面（竖版） |
| **库英雄横幅 (Library Hero)** | `3840 × 1240` | 玩家库内游戏详情页顶部大图（不要放文字） |
| **库 Logo (Library Logo)** | `1280 × 720` | 透明底 PNG，叠加在 Library Hero 上 |
| **实机游戏截图** | `1920 × 1080`（至少 5 张） | 纯游戏画面，16:9 无黑边，建议展示种田/产线/攻城/九州大地图/山海灵兽 |

### 3. SteamPipe 上传流程（附 VDF 模板）
1. 在 Steamworks 后台下载 **Steamworks SDK**，解压后找到 `tools/ContentBuilder/builder/steamcmd.exe`。
2. 创建 `depot_build_<DepotID>.vdf`：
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
3. 创建 `app_build_<AppID>.vdf`：
   ```vdf
   "AppBuild"
   {
     "AppID" "<你的AppID>"
     "Desc" "LingShu Era v1.0.0 Windows x64"
     "BuildOutput" ".\output\"
     "ContentRoot" "."
     "Depots"
     {
       "<你的DepotID>" "depot_build_<DepotID>.vdf"
     }
   }
   ```
4. 执行上传并在 Steamworks 后台 **SteamPipe -> 版本** 中点击「设为上线（Set Live）」到 `default` 分支：
   ```powershell
   .\steamcmd.exe +login <你的Steam开发账号> +run_app_build "app_build_<AppID>.vdf" +quit
   ```
5. 在 Steamworks **安装 -> 通用安装** 中配置启动项：可执行文件填 `LingShuEra.exe`，操作系统选 Windows 64-bit。

### 4. Steam 云存档（Auto-Cloud）零代码配置
无需写任何云同步代码！在 Steamworks 后台 **应用程序 -> Steam 云 -> 自动云配置** 添加以下规则，即可跨电脑自动同步：
- **Windows 根目录 (Root)**：`WinAppDataRoaming`
- **子目录 (Subdirectory)**：`LingShuEra/saves`
- **文件匹配 (Pattern)**：`*.json`
- *(可选跨平台覆盖)*：macOS 根覆盖 `MacAppSupport` → `LingShuEra/saves`；Linux / Steam Deck 根覆盖 `LinuxXdgConfigHome` → `LingShuEra/saves`。
- 配额建议：单用户 `100 MB`、文件上限 `50` 个（单份存档约 2–5 MB，非常充裕）。

### 5. 差异化卖点包装与长尾运营建议
- **核心亮点 1：「十合一融合玩法 × 国风赛博像素」**  
  商店简介与预告片前 15 秒务必快速剪辑高反差画面：**清晨种灵稻 → 搭建传送带/灵能电网 → 骑乘山海神兽打尸潮 → 御剑率军攻打九州城池**，这种视觉密度极易在 B 站 / Steam 发现队列出圈。
- **核心亮点 2：「可选本地免费 GPT 天道智脑」**  
  - 主打卖点：**零月费、保护隐私、支持玩家自连本地 Ollama / LM Studio**，为门人与天道奇遇注入动态 AI 灵魂；**即使完全断网不装模型，内置离线推演引擎也能 100% 完整游玩**。
  - **Steam AI 合规提示**：提交审核时在「AI 生成内容披露」中如实说明：游戏本体核心玩法与美术为确定性离线实现，仅提供“玩家自行配置本地/外部大模型接口”的可选交互功能，不强制联网、不含违规内容生成，审核更顺畅。
- **核心亮点 3：天然适配 Steam 创意工坊（Workshop）**  
  - 因为 `resources/game/js/` 外置且结构清晰（`config.js` 集中定义作物/建筑/灵兽/丹药/科技），后续只需在启动时扫描指定 `mods/` 目录加载玩家 JSON 补丁，即可低成本上线 **Steam 创意工坊**——沙盒/修仙类游戏一旦开放 MOD，好评率与长尾销量通常能翻倍！
- **发售节奏建议**：
  1. 尽快建好商店页积累愿望单（配合 B 站开发日志短视频 + 像素动图）。
  2. 用 `npm run build:steam` 打出免费 **Demo** 报名参加 **Steam 新品节 (Next Fest)**（新品节是独立游戏免费获取上万愿望单的最大流量入口）。
  3. 首发建议选 **抢先体验 (Early Access)**，定价亲民（例如国区 ¥28–¥38 / 美区 $7.99–$9.99），边听玩家反馈边扩充九州剧本与创意工坊。
