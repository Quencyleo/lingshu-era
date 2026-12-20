@echo off
chcp 65001 >nul
title 灵枢纪元：万象宗门 - 启动器
cd /d "%~dp0"
echo 正在启动《灵枢纪元：万象宗门》本地服务器...
start "" http://127.0.0.1:8765
python server.py 8765
pause
