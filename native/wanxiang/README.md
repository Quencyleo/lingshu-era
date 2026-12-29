# 万象宗门 · 立体地表（单机内测）

这是原版 v6.2.3 的本机视图，不是另一份用不同规则运行的战役。原页面、原服务和原存档不是它的启动依赖。地表、人物、工位、投影及镜头由桌面端绘制；运行时仍需要浏览器环境和原版模拟，不能当作纯 C# 发行版。

## 从 `unity` 分支构建（Windows）

预览标签 `unity-wanxiang-preview.1` 是源码快照，不包含安装包、编辑器、个人存档和测试档。请检出完整分支，不要只复制场景和 Assets。使用 .NET 10 SDK、工程指定的 6000.7.1f1 编辑器及 Windows 构建模块、Node.js、Python 3。在仓库根目录用 PowerShell 执行，按实际安装位置修改编辑器路径，选择仓库外**尚不存在**的输出目录：

```powershell
git branch --show-current
node tests/verify_wanxiang_rooms.mjs
.\native\unity-link\build.ps1 -Player -Editor 'E:\Unity\Hub\Editor\6000.7.1f1\Editor\Unity.exe'
$out = Join-Path (Split-Path $PWD.Path -Parent) 'WanxiangPreview'
.\native\wanxiang\stage.ps1 -Destination $out
Push-Location $out
npm install --no-save --package-lock=false playwright sharp
# 若没有可用的 Chrome，则为本机准备浏览器：
# npx playwright install chromium
Pop-Location
```

首次构建不要加 `-Offline`：要先还原依赖、构建并测试规则库，随后导出玩家程序。构建成功且依赖已还原后才可用 `-Offline` 跳过还原。打包脚本只拷贝程序和原版规则，生成的 `python-path.txt` 对应当前机器，不可跨机照搬。运行时需要从输出目录或上级目录解析 `playwright`；`sharp` 为可选的预解码加速，未安装则回退。不要把输出目录和依赖提交进仓库。

## 启动和操作

1. 无存档时运行输出目录中的 `03-独立新局.cmd`。续玩用 `01-继续我的宗门.cmd`；`02-参观已完工双坊.cmd` 另需自备对应副本。
2. 首次等待时按 WASD、方向键、空格或点击开始；主动暂停后不会因方向键自行解除。Pause 暂停，E 行囊，I 制作，F7 同一局切换原画，F5 存入独立进度，看到存档成功再退出。
3. 将原游戏导出的 **副本** 放在程序文件夹旁边的 `万象宗门-独立进度/original.json`，不要移动原档。双坊入口需要自备该目录下的 `Rooms/original.json`。也可用 `-ls-data <独立目录>`。没有副本可选 `-ls-new` 新开；没有输入文件时不重置存档。
4. 直接启动主程序。默认进原版续玩。附带的旧演示需显式 `-ls-valley`、`-ls-plots` 或 `-ls-rooms`。未打包的编辑器和构建目录可用 `-ls-rules <项目下 native/wanxiang 的绝对路径>` 指定源。

## 边界和恢复

- 桌面端通过本地管道输入操作、接收地表和人物增量；原版在独立页面、临时本地服务及独立档案目录运行。点击流程是屏幕坐标 → 射线拾取 → 原版地图输入/原版界面输入，既有库存、科技、门人派工及工单结算保持在原版侧。常驻地表界面由客户端按状态和图标绘制，复杂菜单和原画仍通过桥接传输；暂停菜单可复用静态场景，后台减少刷新。未逐一验证所有界面和长时间游玩。
- F7 切换同一会话的原画。地表以外、秘境、星战等回到原画。非所有工位都有专属模型，未做联机或纯离线免依赖分发。
- F5 保存独立进度；临时文件校验后替换，保留上次 .bak。关闭游戏后，将 continue.json 另存改名，从 original.json 重新开始；或将 continue.json.bak **复制** 回 continue.json 恢复上次存盘。独立新局使用 new-game.json。
- Insert 开启营造，先清障与安置家具，留出可达工位和门，再围合。房间沿用原版连通性与完工判定，室内按地格自动封顶，End 切换剖面。石砖仍在原版空地上逐格铺设。工业车间沿用生产倍率，独立炼丹房只加速丹药工单，不复制灶台产物，混合工位保持普通工坊。
- `node tests/verify_wanxiang_rooms.mjs` 检查同料工单、装配实际进度、拆墙及完工时人员占格。桌面 `-ls-wanxiang-check <输出路径>` 仅用于指定验收副本，需配套第 40 天原档副本或已建双坊副本；此参数禁写续玩档，测试素材不进仓库。
