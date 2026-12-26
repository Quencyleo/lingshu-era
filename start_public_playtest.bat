@echo off
chcp 65001 >nul
title 灵枢纪元：万象宗门 — 一键公网试玩通道
cd /d "%~dp0"
setlocal
set "PY_CMD=py -3"
py -3 -c "import sys" >nul 2>&1
if errorlevel 1 (
    set "PY_CMD=python"
    python -c "import sys; sys.exit(sys.version_info.major != 3)" >nul 2>&1
    if errorlevel 1 (
        echo [错误] 未找到 Python 3，请先安装后重试。
        pause
        exit /b 1
    )
)

echo ============================================================
echo   灵枢纪元：万象宗门 — 好友公网试玩一键启动
echo ============================================================
echo.
echo [1/2] 正在后台启动安全加固版游戏服务器 (127.0.0.1:8765)...
start "LingShu-Server" /min %PY_CMD% server.py --host 127.0.0.1 --port 8765
timeout /t 2 /nobreak >nul

echo [2/2] 正在开启 HTTPS 公网端口转发通道 (自动断线重连)...
echo.
echo  * 提示1：把下面出现的 https://xxxx.serveousercontent.com 发给朋友即可畅玩！
echo  * 提示2：若想让固定域名 lingshu-era.serveousercontent.com 永不过期，
echo           首次打开下方 console.serveo.net 链接绑定一次免费账号即可！
echo  * 提示3：本机查看好友反馈看板：http://127.0.0.1:8765/feedback.html (使用环境变量 LINGSHU_ADMIN_KEY)
echo ============================================================
echo.

:loop
ssh -i "%USERPROFILE%\.ssh\lingshu_serveo" -o StrictHostKeyChecking=no -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes -p 443 -R lingshu-era:80:127.0.0.1:8765 serveo.net
echo.
echo [重连] 通道断开，2 秒后自动重建...
timeout /t 2 /nobreak >nul
goto loop
