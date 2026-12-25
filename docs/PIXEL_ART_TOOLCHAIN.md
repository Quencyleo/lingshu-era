# 《灵枢纪元》Hi-Bit 像素美术内核与质检工作台开发手册

本文档面向项目开发者与各类 AI Coding Agent，系统说明《灵枢纪元》纯代码零构建 **Hi-Bit 像素美术工具链（Spec v2）** 的设计原则、核心 API 与自动化视觉质检闭环。配套工作区 Skill 见 [../.agents/skills/lingshu-pixel-art/SKILL.md](../.agents/skills/lingshu-pixel-art/SKILL.md)。

---

## 一、全游纹素标尺与光影宪章（Texel & Lighting Charter）

| 资产类别 | 艺术像素尺寸 | 世界绘制尺寸 | `hdScale` | 关键规格与落位 |
| :--- | :--- | :--- | :--- | :--- |
| 地表与无缝瓦片 (`tiles`) | `64×64` | `32×32` | `2` | 全不透明 `botPad=0`，禁外描边 (`MAT.NO_OUTLINE`) |
| 建筑与机关 (`buildings`) | `64×64` ~ `192×224` | `32×32` ~ `96×112` | `2` | 向上探顶 12~24px，底边留白 `botPad ∈ [1..4]` |
| 地表物件/灵矿 (`props`) | `64×64` ~ `96×128` | `32×32` ~ `48×64` | `2` | 接地居中对齐，`botPad ∈ [2..8]` |
| 局内 Q 版小人 (`chibi`) | `64×80` | `32×40` | `2` | 四朝向独立绘制 × 4 帧步态，东西向用单眼横颜 |
| 角色半身立绘 (`portrait`) | `128×128` | UI `128×128` | `2` | 四朝向独立绘制，1:1 圆润后颅 + 真手性交领右衽 |
| 物品与工具图标 (`items`) | `32×32` | `16×16` | `2` | 注册至 `bank.items`（含 `tool_*_t0..t3`），留 1px 边距 `[1..30]`，严禁自发光与内 AO |

- **全局唯一主光源**：锁定屏幕左上方向向量 `(-0.6, -0.7)`（归一 `(-0.6508, -0.7593)`）。禁止无方向性的枕头阴影（Pillow Shading），禁止按东西朝向水平翻转光源。
- **零抖动纹素对齐**：WebGL2 渲染器（`js/gpuRenderer.js`）保持 `roundPixels: false`（防止旋转竹影与武器产生梯形切变和半像素闪烁），改为按设备像素步长 `1 / (zoom * dpr)` 对齐镜头，并在 `js/renderer.js` 中对未旋转 `hdScale >= 2` 世界精灵执行 `0.5` 世界单位对齐。

---

## 二、核心架构决策（对抗审查固化原则）

1. **三缓冲 + 静态 `256×256` 沙盒（绝不引入标量 `nz`）**：
   - 标量 `nz` 缺少方位角 `(nx, ny)`，按其着色在几何上等价于枕头阴影；而每精灵单独分配多数组会导致启动 GC 激增。
   - `js/pixelKernel.js` 仅维护 `u32`（RGBA 视图）、`part`（1B 部件 ID）、`mat`（1B 材质位掩码）三缓冲；`makeHdSprite()` 借用模块级可自动扩容的 `256×256`（`65,536` px，完整覆盖 `192×224` 星港建筑）静态沙盒 + 预打包 `0xAABBGGRR` 整型色阶，187 组高密建筑绘制与融合后处理实测 `< 25ms`。
2. **落笔阶段 L-Corner 裁剪 + 标签免疫 De-Orphan**：
   - `1px` 线条/曲线去直角拐角（`pp: true`）**仅在落笔栅格化阶段执行**，绝不在合成画布上做全局 L-Corner 后处理，防止误伤睫毛钩、剑锷与铆钉。
   - 内部 `De-Orphan` 在 `finish()` 最先执行，且永久免疫 `MAT.EMISSIVE | MAT.SPARKLE | MAT.DITHER | MAT.STAMP_LOCK`，确保眼眸星芒、飞溅火星与 `stamp()` 手绘点阵 100% 保留。
3. **材质感知色相 `Sel-Out`（拒绝死黑描边与炭黑火花）**：
   - `MAT.SOLID / ORGANIC / METAL`：统一宋墨色相偏移 `#110c1e`（顶部柔、底部接地深，全 `0..w-1, 0..h-1` 边界不裁边）。
   - `MAT.CRYSTAL`：饱和青靛折射描边 `[10, 46, 68]` + 内部折射亮脊。
   - `MAT.EMISSIVE`：纯暖焰/青灵色相柔晕（零黑墨混入，零右下暗影）。
   - `MAT.NO_OUTLINE | MAT.SPARKLE`：零外描边（防止无缝瓦片网格缝与火星黑圈）。
   - `icon32` 档位：关闭 `Part-AO` 与 `Rim/Anchor`，保留锐利 `Sel-Out`，防止 `32×32` 图标缩放到 `12~16px` 传送带/快捷栏时糊成黑泥。
4. **保色夜间自发光合成法（`source-over` / `normal`，禁用加法 `'lighter'`）**：
   - 篝火与熔炉在 `lightCanvas` 内已挖出径向亮洞；若使用加法叠加会导致亮洞内 RGB 达到 `1.86×` 过曝漂白。
   - 现改为在 `lightCanvas` / `screenContainer._ambientSprite` **之上**（且严格位于 Boss 预警圈与 HUD **之下**）以 `source-over` / `blendMode = 'normal'`（`alpha = Math.min(0.92, darkness * 1.18)`）绘制稀疏 `_emissiveCanvas`——亮洞内 100% 幂等保色，暗区外灵矿/符纹清晰发光。非发光精灵的 `_emissiveCanvas` 严格为 `null`（零额外显存）。

---

## 三、`js/pixelKernel.js` 核心 API（精简 8 导出）

```js
import {
  PALETTES,            // 13 套宋韵国风 5 阶色相偏移色盘 (hi/lt/b/md/dk, 预打包 uint32)
  MAT,                 // 1B 位掩码: SOLID=0, EMISSIVE=1, SPARKLE=2, NO_OUTLINE=4, ORGANIC=8, CRYSTAL=16, METAL=32, DITHER=64, STAMP_LOCK=128
  ramp,                // ramp('#3a8d7a') -> 动态生成 5 阶色相偏移 uint32 色盘
  PixelSurface,        // 核心像素画布类
  createSurface,       // 独立持有缓冲画布工厂 (可选 { pooled: true })
  makeHdSprite,        // 同步借池精灵工厂: makeHdSprite(pxW, pxH, drawW, drawH, drawFn, finishOpts)
  applySelOutRGBA,     // 原地升级旧版 RGBA 像素画布至宋墨色相 Sel-Out
  blitSurfaceToCanvas, // 唯一 DOM 触点：输出 Canvas + 稀疏 _emissiveCanvas + 无头质检 _meta
} from './pixelKernel.js';
```

### 示范：绘制一座带夜间灵焰的 2.5D 建筑与一枚 `32×32` 图标

```js
// 1) 64x68 2.5D 建筑（自动池化、零 GC、带稀疏夜间自发光）
bank.buildings.spirit_brazier = makeHdSprite(64, 68, 32, 34, (s) => {
  s.box25D(14, 42, 36, 18, 8, PALETTES.stone, 1, MAT.SOLID, { rivets: true });
  s.disc(32, 34, 9, 10, PALETTES.ember.b, 2, MAT.EMISSIVE);
  s.disc(31, 32, 5, 6, PALETTES.ember.hi, 2, MAT.EMISSIVE);
  s.px(28, 18, PALETTES.gold.hi, 3, MAT.SPARKLE);
}, { profile: 'building' });

// 2) 32x32 物品图标（落位 bank.items，1px 留白，零自发光，零内 AO）
bank.items.spirit_jade = makeHdSprite(32, 32, 16, 16, (s) => {
  s.stamp([
    '....hh....',
    '...hllh...',
    '..hllllb..',
    '..hllbbm..',
    '...lbbm...',
    '....md....',
  ], { h: PALETTES.jade.hi, l: PALETTES.jade.lt, b: PALETTES.jade.b, m: PALETTES.jade.md, d: PALETTES.jade.dk }, 11, 13, 1, MAT.CRYSTAL);
}, { profile: 'icon32' });
```

---

## 四、`tools/pixel_workbench.mjs` 无头质检与视觉闭环 CLI

无需安装任何 npm 依赖，纯 Node 内置模块直接运行：

```powershell
# 1. 列出匹配资产的 bank 键、像素尺寸、绘制尺寸与自发光像素数
node tools/pixel_workbench.mjs --list "buildings:campfire_*,items:tool_*"

# 2. 机械像素 Linter（输出精确 (x,y) 坐标、色值、指标与修复提示）
node tools/pixel_workbench.mjs --lint "buildings:campfire_*,buildings:workbench,props:spirit_ore_*" --strict

# 3. 粘贴 Linter 报错坐标，导出 13x13 带坐标尺 ASCII 色盘网格精准定位 1px 瑕疵
node tools/pixel_workbench.mjs --grid "buildings:workbench" --at 32,20 --radius 6 --mark

# 4. 生成日间草地 + 夜间暗幕(含 source-over 自发光) + 棋盘格 1x+4x 高清对比联系表（写入被 gitignore 的 qa_shots/）
node tools/pixel_workbench.mjs --sheet "buildings:campfire_*,buildings:workbench,props:spirit_ore_*" --out qa_shots/world_4x.png --scale 4 --bg day,night,checker --emissive
```

### 机械 Linter 规则清单
- `ORPHAN_PX`：剔除 `Sel-Out` 外圈、`MAT` 免疫标签与棋盘格抖动后的内层孤立杂点率。
- `L_CORNER`：严格凸顶角 `TrueExteriorLDouble` 检测（自动豁免腋下/腿缝等内凹折角与 90 度直角砖墙）。
- `LIGHT_DIR` / `PILLOW_SHADING`：同明度团簇内亮度偶极子与左上主光夹角检测 + 核/边对称枕头阴影检测。
- `BASELINE` / `BORDER_CLIP`：按 `tile | building | prop | character | icon32` 自动推断接地留白与边框裁切校验。
- `LOOP_COG`：多帧循环动画底座静态防抖（`baseDrift <= 0.35px`）与首尾回环加速度检测。
- `EMISSIVE_FORBIDDEN` / `EMISSIVE_BUDGET`：强制禁止 `items:*` / `tiles:*` 产生自发光，并严控全局自发光显存预算（`<= 32` 帧 / `0.4 MB`）。
