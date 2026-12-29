@echo off
chcp 65001 >nul
title 灵枢纪元：万象宗门 - 日志诊断版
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
echo 正在启动《灵枢纪元：万象宗门》本地服务器...
start "" http://127.0.0.1:8766
%PY_CMD% server.py --host 127.0.0.1 --port 8766
pause
