# 《灵枢纪元：万象宗门》3 分钟公网服务器部署手册

本游戏后端采用 **Python 3 标准库零依赖** 架构，自带：
- ✅ **多好友独立存档隔离**：每位好友浏览器自动生成唯一 `X-Player-Id`，互不覆盖存档（单槽上限 5MB）
- ✅ **内置试玩意见系统**：游戏内右上角 `📝 提意见` 一键提交（自动抓当前纪元/境界/FPS/JS 报错），开发者在 `/feedback.html` 随时查看与导出 CSV/JSON
- ✅ **生产级安全防护**：静态白名单（严防泄露源码/存档/反馈数据），公网及 Cloudflare/Nginx 反代流量自动禁用 `/api/llm`（防止 SSRF 与本机命令调用，自动优雅切换离线天道智脑）
- ✅ **小水管秒开优化**：内置 Gzip 压缩（体积缩小约 75%）+ `ETag` + `no-cache` 热更新（你随时更新代码，好友刷新立刻生效）

---

## 方式零：最快 10 秒临时公网链接（无需买服务器，Cloudflare Tunnel）

如果你只想现在立刻发一个临时网址给好友试玩：
1. 在本机启动服务器：
   ```powershell
   python server.py 8765
   ```
2. 使用 Cloudflare 官方免费隧道 `cloudflared`：
   ```powershell
   cloudflared tunnel --url http://127.0.0.1:8765
   ```
3. 把终端输出的 `https://xxxx.trycloudflare.com` 直接发给好友即可！
> 安全已自动生效：`server.py` 会识别 `CF-Connecting-IP` 与公网 `Host`，自动将好友存档隔离到 `saves/players/<player_id>/` 并锁定 `/api/llm`。

---

## 方式一：Linux VPS / 云服务器直接部署（最简单，推荐）

1. 在你本机双击或 PowerShell 运行打包脚本，生成干净发布包 `lingshu-server-bundle.zip`：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\pack_server_release.ps1
   ```
2. 上传 `lingshu-server-bundle.zip` 到云服务器（例如 `/opt/lingshu-era/`），解压并一键启动：
   ```bash
   mkdir -p /opt/lingshu-era && cd /opt/lingshu-era
   unzip -o lingshu-server-bundle.zip
   chmod +x deploy/deploy_linux.sh
   read -rs -p 'Admin key ' LINGSHU_ADMIN_KEY
   export LINGSHU_ADMIN_KEY
   sudo --preserve-env=LINGSHU_ADMIN_KEY ./deploy/deploy_linux.sh --port 8765
   unset LINGSHU_ADMIN_KEY
   ```
   > 非 root 用户请加 `--mode nohup`：`./deploy/deploy_linux.sh --mode nohup --port 8765`
3. 在云厂商控制台（阿里云/腾讯云/AWS）的 **安全组 / 防火墙** 放行 **TCP `8765`** 端口。
4. 完成！
   - 好友试玩地址：`http://你的公网IP:8765/`
   - 开发者意见看板：`http://你的公网IP:8765/feedback.html`（使用环境变量中的口令）

---

## 方式二：宝塔面板（域名 + 一键 HTTPS 推荐）

1. 在宝塔「文件」中新建目录 `/www/wwwroot/lingshu-era`，上传并解压 `lingshu-server-bundle.zip`。
2. 在宝塔终端执行一键部署（让游戏服务常驻本机 8765 端口）：
   ```bash
   cd /www/wwwroot/lingshu-era
   chmod +x deploy/deploy_linux.sh
   read -rs -p 'Admin key ' LINGSHU_ADMIN_KEY
   export LINGSHU_ADMIN_KEY
   sudo --preserve-env=LINGSHU_ADMIN_KEY ./deploy/deploy_linux.sh --port 8765
   unset LINGSHU_ADMIN_KEY
   ```
3. 宝塔左侧「网站」→「添加站点」→ 输入你的域名（纯静态即可，无需 PHP/数据库）。
4. 点进该站点设置 →「反向代理」→「添加反向代理」→ 目标 URL 填 `http://127.0.0.1:8765`（完整参考见 `deploy/nginx.conf`）。
5. 站点设置 →「SSL」→ 申请免费 Let's Encrypt 证书并开启「强制 HTTPS」。
6. 直接把 `https://你的域名/` 发给好友试玩！

---

## 方式三：Docker / Docker Compose（极简 60MB 容器）

解压 `lingshu-server-bundle.zip` 后，进入 `deploy/` 目录一行启动：
```bash
cd deploy
docker compose up -d --build
```
- 存档目录 `../saves` 与意见目录 `../feedback` 已持久化挂载到宿主机，重建镜像绝不丢档。
- 修改管理员口令：在部署环境中设置 `LINGSHU_ADMIN_KEY` 后执行 `docker compose up -d`。
- 查看日志：`docker logs -f lingshu-era-server`。

---

## 方式四：Windows Server 云主机

1. 安装 Python 3.10+（勾选 Add Python to PATH）。
2. 解压 `lingshu-server-bundle.zip`，在 PowerShell 中运行：
   ```powershell
   $env:LINGSHU_ADMIN_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Admin key' -AsSecureString)).Password
   python server.py --host 0.0.0.0 --port 8765
   ```
3. 在 Windows 防火墙高级设置（与云安全组）中放行入站规则 **TCP 8765** 即可。

---

## 日常运维速查

| 场景 | 操作方法 |
| :--- | :--- |
| **查看好友反馈** | 打开 `http://你的网址/feedback.html`，输入口令（使用环境变量中的口令），支持按分类/评分筛选与一键导出 CSV/JSON |
| **热更新游戏版本** | 重新打包覆盖 `index.html`、`css/`、`js/` 文件即可，**无需删存档**；内置 `ETag + no-cache` 会让好友刷新页面立即拿到最新版 |
| **修改反馈看板口令** | 启动时设置环境变量 `LINGSHU_ADMIN_KEY=你的新密码`（或修改 systemd / docker-compose 配置后重启） |
| **查看玩家独立存档** | 服务器目录 `saves/players/<player_id>/autosave.json`；好友也可在游戏内设置页点「导出存档 JSON」发给你复现问题 |


## 反馈与管理配置

未配置 `LINGSHU_ADMIN_KEY` 时，反馈收集仍可用，远程工作台与反馈看板登录关闭。本机直连可通过状态接口打开工作台。
更新原有部署时应替换旧口令，重新生成服务配置并重启。系统服务从权限为 600 的 `/etc/lingshu-era.env` 读取口令，省略口令时保留已有配置。

静态站点需为函数绑定名为 `FEEDBACK` 的独立 KV 命名空间。使用该空间的管理界面按 `feedback:` 前缀读取记录，记录与自建服务器的看板分开存储。未绑定或写入失败时页面保留输入并提供复制报告的入口。
