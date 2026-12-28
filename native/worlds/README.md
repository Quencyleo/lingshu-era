# 地球 · 可选地貌包

在 0.1.3 的发布目录中，地图包位于 LingShu.exe 旁的 worlds/earth-v1.map。保留原相对路径即可离线运行。选址页点“地球地图包”，或启动 LingShu.exe --earth。关闭游戏后移走该文件即可停用；如有地球存档，应先恢复同版地图包再读档。它是可替换的数据文件，不是支持任意星球插件的通用加载器，不执行任何脚本。

地球的天然卫星仅有月球。星图上的月球是示意标记，尺寸与轨道不按真实比例绘制，目前不能登月。人造设施不计入天然卫星。

## 坐标与地形

- 格网 240 列、120 行，每格 1.5 度，西北角起，向东再向南编号。球面、平面、走商、存档共用同一编号。程序生成星图仍是原来的 68 × 42。
- 首行 LS-EARTH-1 240 120。每行 240 个 ASCII 码：~ 水面、. 沃野、f 林地、^ 山地、d 干旱、i 冰原、r 河谷。干旱区使用偏干平地规则，冰原沿用山地规则。河谷首先要有陆地；湖泊和海洋不是可用落点。水系会因格网简化而合并或断开，小岛也可能消失。
- 全球陆地和湖泊按矢量面取样；山系、高原、荒漠取自地形区范围，河谷按主要河流的线段经过哪些陆地格选定。植被、温湿、地势数值、势力及对应港口为游戏化推断。这里没有使用现代国家边界、实测高程或实时气象。
- 真实地形只用于选择地貌。落地和停靠时的 42 × 30 地块由星图种子和格号、地貌派生；不复刻现实街道及精确河道方向，地图不能用于导航。五处地标均就近选取符合地貌的格子。

## 数据与重建

Made with Natural Earth. [Natural Earth 使用条款](https://www.naturalearthdata.com/about/terms-of-use/)；[公共领域矢量数据](https://github.com/nvkelso/natural-earth-vector/tree/master/geojson)。仅需下列四份 GeoJSON，下载后放入 qa/geo 目录。源文件不随游戏分发。

| 数据文件 | 输入文件 SHA256 |
| --- | --- |
| ne_110m_land.geojson | 9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9 |
| ne_110m_lakes.geojson | eb02ecc86c82004fccbf979058bfabbbd6c2d07968c7844d38eb1c9152d2ffc9 |
| ne_50m_geography_regions_polys.geojson | 33396643d8f0eed408e80bf5ca43dcdb7993f790fdc4eadae311660f8b91fe76 |
| ne_50m_rivers_lake_centerlines.geojson | f286e0ce978fde999ca2d7a78c764be08542e19b63cded52b05c12d5173ccc51 |

在 native 目录中执行：`python tools/earth_grid.py qa/geo worlds/earth-v1.map`。仅重建时需要 Python、NumPy 与 Shapely 2。程序不联网，优先使用已提交的数据文件。原始 LF 格网 SHA256：c5e07806190b0d93d28c609641eaa8f54342c07e7be75a9cf8bdee6593e28d58。
