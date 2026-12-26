#!/usr/bin/env bash
# 灵枢纪元：万象宗门 (LingShu Era) — Linux 一键后台部署脚本 (Ubuntu/Debian/CentOS)
# 用法示例：
#   chmod +x deploy/deploy_linux.sh
#   ./deploy/deploy_linux.sh                        # 默认端口 8765
#   从部署环境读取 LINGSHU_ADMIN_KEY，口令为空时禁用远程管理
#   ./deploy/deploy_linux.sh --mode nohup           # 强制使用 nohup 后台运行（非 root 推荐）

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
PORT="${LINGSHU_PORT:-8765}"
ADMIN_KEY="${LINGSHU_ADMIN_KEY:-}"
MODE="auto" # auto | systemd | nohup
SERVICE_NAME="lingshu-era"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --port|-p)
      PORT="$2"; shift 2 ;;
    --admin-key|-k)
      ADMIN_KEY="$2"; shift 2 ;;
    --mode|-m)
      MODE="$2"; shift 2 ;;
    -h|--help)
      echo "用法: $0 [--port 8765] [--admin-key KEY] [--mode auto|systemd|nohup]"
      exit 0 ;;
    *)
      echo "未知参数: $1"; exit 1 ;;
  esac
done

echo "============================================================"
echo "  灵枢纪元：万象宗门 — Linux 一键部署"
echo "  项目目录: ${APP_DIR}"
echo "  服务端口: ${PORT}"
echo "============================================================"

# 1. 检测 Python 3
if ! command -v python3 >/dev/null 2>&1; then
  echo "[错误] 未检测到 python3，请先安装："
  echo "  Ubuntu/Debian: sudo apt update && sudo apt install -y python3"
  echo "  CentOS/Rocky : sudo dnf install -y python3"
  exit 1
fi

PY_BIN="$(command -v python3)"
PY_VER="$("${PY_BIN}" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
echo "[OK] 检测到 Python ${PY_VER} (${PY_BIN})"

mkdir -p "${APP_DIR}/saves/players" "${APP_DIR}/feedback"

# 2. 自动选择部署模式 (root + systemd -> 常驻系统服务; 否则 nohup)
if [[ "${MODE}" == "auto" ]]; then
  if [[ "$(id -u)" -eq 0 ]] && command -v systemctl >/dev/null 2>&1 && [[ -d /run/systemd/system ]]; then
    MODE="systemd"
  else
    MODE="nohup"
  fi
fi

if [[ "${MODE}" == "systemd" ]]; then
  if [[ "$(id -u)" -ne 0 ]]; then
    echo "[错误] systemd 模式需要 root 权限，请使用 sudo 运行或加 --mode nohup"
    exit 1
  fi

  # Keep the credential out of unit files and logs.
  KEY_FILE="/etc/${SERVICE_NAME}.env"
  if [[ -n "$ADMIN_KEY" ]]; then
    if [[ "$ADMIN_KEY" == *$'\n'* || "$ADMIN_KEY" == *$'\r'* ]]; then
      echo "[错误] 口令不能包含换行符"
      exit 1
    fi
    install -m 600 /dev/null "$KEY_FILE"
    printf 'LINGSHU_ADMIN_KEY="%s"\n' "$(printf '%s' "$ADMIN_KEY" | sed 's/[\\"]/\\&/g')" > "$KEY_FILE"
  fi
  SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
  cat > "${SERVICE_FILE}" <<EOF
[Unit]
Description=LingShu Era Playtest Web Game Server
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
Environment=LINGSHU_HOST=0.0.0.0
Environment=LINGSHU_PORT=${PORT}
EnvironmentFile=-${KEY_FILE}
Environment=LINGSHU_ALLOW_PUBLIC_LLM=0
ExecStart=${PY_BIN} ${APP_DIR}/server.py --host 0.0.0.0 --port ${PORT}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

  systemctl daemon-reload
  systemctl enable "${SERVICE_NAME}" >/dev/null 2>&1 || true
  systemctl restart "${SERVICE_NAME}"
  sleep 1
  systemctl --no-pager --full status "${SERVICE_NAME}" | head -n 12 || true
  echo ""
  echo "[OK] systemd 服务已启动！常用管理命令："
  echo "  查看状态: sudo systemctl status ${SERVICE_NAME}"
  echo "  查看日志: sudo journalctl -u ${SERVICE_NAME} -f"
  echo "  重启服务: sudo systemctl restart ${SERVICE_NAME}"
  echo "  停止服务: sudo systemctl stop ${SERVICE_NAME}"
else
  PID_FILE="${APP_DIR}/${SERVICE_NAME}.pid"
  LOG_FILE="${APP_DIR}/${SERVICE_NAME}.log"

  if [[ -f "${PID_FILE}" ]]; then
    OLD_PID="$(cat "${PID_FILE}" 2>/dev/null || true)"
    if [[ -n "${OLD_PID}" ]] && kill -0 "${OLD_PID}" 2>/dev/null; then
      echo "[INFO] 正在停止旧进程 PID=${OLD_PID}..."
      kill "${OLD_PID}" || true
      sleep 1
    fi
  fi

  cd "${APP_DIR}"
  LINGSHU_HOST="0.0.0.0" \
  LINGSHU_PORT="${PORT}" \
  LINGSHU_ADMIN_KEY="${ADMIN_KEY}" \
  LINGSHU_ALLOW_PUBLIC_LLM="0" \
  nohup "${PY_BIN}" "${APP_DIR}/server.py" --host 0.0.0.0 --port "${PORT}" > "${LOG_FILE}" 2>&1 &

  NEW_PID=$!
  echo "${NEW_PID}" > "${PID_FILE}"
  sleep 1
  if kill -0 "${NEW_PID}" 2>/dev/null; then
    echo "[OK] 后台进程已启动 (PID=${NEW_PID})"
    echo "  查看日志: tail -f ${LOG_FILE}"
    echo "  停止服务: kill \$(cat ${PID_FILE})"
  else
    echo "[错误] 服务启动失败，请查看日志："
    cat "${LOG_FILE}"
    exit 1
  fi
fi

# 3. 尝试获取服务器公网/内网 IP 并打印放行提示
PUB_IP="$(curl -fsS --max-time 3 https://api.ipify.org 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || echo '你的服务器IP')"

echo ""
echo "============================================================"
echo "  部署成功！请确保云服务器安全组 + 系统防火墙已放行 TCP ${PORT}"
echo "  - Ubuntu/Debian (ufw)     : sudo ufw allow ${PORT}/tcp"
echo "  - CentOS/Rocky (firewalld): sudo firewall-cmd --permanent --add-port=${PORT}/tcp && sudo firewall-cmd --reload"
echo ""
echo "  好友试玩网址: http://${PUB_IP}:${PORT}/"
echo "  意见反馈看板: http://${PUB_IP}:${PORT}/feedback.html  (使用已配置的管理员口令)"
echo "============================================================"
