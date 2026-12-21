"""
灵枢纪元：万象宗门 (LingShu Era: Myriad Sect)
Production-Ready Multi-User Playtest Server (Zero External Dependencies)
- Strict static file allowlist (no source / saves / feedback / deploy leakage)
- Per-player isolated saves via X-Player-Id header (atomic write + 5MB cap)
- Reverse-proxy / Cloudflare Tunnel aware /api/llm lockdown (blocks public SSRF/CLI)
- Built-in Gzip compression + ETag revalidation (no-cache for instant hot updates)
- Built-in friend playtest feedback API (/api/feedback POST + admin GET/CSV)
"""
import argparse
import csv
import gzip
import hashlib
import hmac
import http.server
import io
import json
import math
import mimetypes
import os
import re
import secrets
import shutil
import socket
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
SAVES_DIR = ROOT_DIR / "saves"
PLAYER_SAVES_DIR = SAVES_DIR / "players"
FEEDBACK_DIR = ROOT_DIR / "feedback"
FEEDBACK_FILE = FEEDBACK_DIR / "feedback.jsonl"

SAVES_DIR.mkdir(parents=True, exist_ok=True)
PLAYER_SAVES_DIR.mkdir(parents=True, exist_ok=True)
FEEDBACK_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_PORT = int(os.environ.get("LINGSHU_PORT", "8765"))
DEFAULT_HOST = os.environ.get("LINGSHU_HOST", "0.0.0.0")
ADMIN_KEY = os.environ.get("LINGSHU_ADMIN_KEY", "070710")
ALLOW_PUBLIC_LLM = os.environ.get("LINGSHU_ALLOW_PUBLIC_LLM", "0").strip().lower() in ("1", "true", "yes", "on")

MAX_SAVE_BYTES = 5 * 1024 * 1024        # 5 MB per save slot
MAX_SLOTS_PER_PLAYER = 20               # Prevent disk exhaustion per player
MAX_FEEDBACK_BYTES = 32 * 1024          # 32 KB per feedback payload
MAX_LLM_BYTES = 512 * 1024              # 512 KB LLM request cap
FEEDBACK_MIN_INTERVAL_SEC = 5.0         # Cooldown between submissions per IP
FEEDBACK_WINDOW_SEC = 600.0             # 10-minute sliding rate-limit window
FEEDBACK_MAX_PER_WINDOW = 10            # Max 10 feedback posts per 10 min per IP

ALLOWED_ROOT_FILES = {"index.html", "feedback.html", "favicon.ico"}
ALLOWED_STATIC_DIRS = {"css", "js", "assets"}
ALLOWED_FEEDBACK_CATEGORIES = {"bug", "gameplay", "balance", "art_ui", "praise"}
COMPRESSIBLE_EXTS = {".html", ".css", ".js", ".mjs", ".json", ".svg", ".csv", ".txt", ".xml"}
EXTRA_MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".ogg": "audio/ogg",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
}

_SAVE_LOCK = threading.Lock()
_FEEDBACK_LOCK = threading.Lock()
_RATE_LOCK = threading.Lock()
_CACHE_LOCK = threading.Lock()

_FEEDBACK_HITS = defaultdict(deque)     # ip -> deque[float timestamps]
_STATIC_GZIP_CACHE = {}                 # (rel_path, mtime_ns, size) -> bytes
_MAX_GZIP_CACHE_ITEMS = 96

_SAFE_ID_RE = re.compile(r"[^A-Za-z0-9_-]")

SAVE_ARRAY_FIELDS = (
    "disciples", "beasts", "settlements", "merchants",
    "unlockedTechs", "activePolicies", "completedQuests", "claimedQuests",
    "unlockedAreas", "bondedCompanions", "relics", "achievements", "expeditions",
    "unlockedSystems", "ownedEquip", "backpackSlots",
    "customBlueprints", "logisticsDrones", "sectChronicle", "sectMasterworks",
    "favoriteRecipes", "loadoutPresets",
)


def _is_finite_number(val) -> bool:
    if isinstance(val, bool) or val is None:
        return False
    try:
        num = float(val)
    except (TypeError, ValueError):
        return False
    return num == num and num not in (float("inf"), float("-inf"))


_COORD_KEY_RE = re.compile(r"\A-?[0-9]+,-?[0-9]+\Z", re.ASCII)
_MAX_SAFE_INT = 9007199254740991


def _is_json_int(val) -> bool:
    """与 JS Number.isSafeInteger 100% 等价：接受精确整值（含 JSON 1.0），严拒 bool/1.5/NaN/Inf/字符串"""
    if isinstance(val, bool):
        return False
    if isinstance(val, int):
        return -_MAX_SAFE_INT <= val <= _MAX_SAFE_INT
    if isinstance(val, float):
        return math.isfinite(val) and val.is_integer() and -_MAX_SAFE_INT <= val <= _MAX_SAFE_INT
    return False


def _is_valid_modified_tile_coord_key(key) -> bool:
    if not isinstance(key, str) or not _COORD_KEY_RE.match(key):
        return False
    x_str, y_str = key.split(",", 1)
    try:
        x, y = int(x_str), int(y_str)
    except ValueError:
        return False
    return -_MAX_SAFE_INT <= x <= _MAX_SAFE_INT and -_MAX_SAFE_INT <= y <= _MAX_SAFE_INT


def _is_valid_modified_tiles(mt) -> bool:
    if isinstance(mt, list):
        for row in mt:
            if (
                not isinstance(row, list)
                or len(row) < 3
                or not _is_json_int(row[0])
                or not _is_json_int(row[1])
                or not isinstance(row[2], dict)
            ):
                return False
        return True
    if isinstance(mt, dict):
        for key, val in mt.items():
            if not _is_valid_modified_tile_coord_key(key):
                return False
            if not isinstance(val, dict):
                return False
        return True
    return False


def _canonical_save_hash(save_obj) -> str:
    canon = json.dumps(save_obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(canon).hexdigest()


def _extract_save_order_stamp(save_obj):
    """提取存档单调版本戳 (ts_ms, rev)：解析 ISO-8601 / 正数 epoch ms / 纯数字毫秒串 与可选整数 meta.saveRev"""
    meta = save_obj.get("meta") if isinstance(save_obj, dict) else None
    if not isinstance(meta, dict):
        return None, None

    ts_ms = None
    raw_ts = meta.get("savedAt")
    if isinstance(raw_ts, str) and raw_ts.strip():
        iso = raw_ts.strip()
        if iso.isascii() and iso.isdigit():
            num = float(iso)
            if math.isfinite(num) and num > 0:
                ts_ms = num
        else:
            try:
                if iso.endswith(("Z", "z")):
                    iso = iso[:-1] + "+00:00"
                dt = datetime.fromisoformat(iso)
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                ms = dt.timestamp() * 1000.0
                if math.isfinite(ms) and ms > 0:
                    ts_ms = ms
            except ValueError:
                ts_ms = None
    elif not isinstance(raw_ts, bool) and isinstance(raw_ts, (int, float)) and math.isfinite(raw_ts) and raw_ts > 0:
        ts_ms = float(raw_ts)

    rev = None
    raw_rev = meta.get("saveRev")
    if _is_json_int(raw_rev):
        rev = int(raw_rev)

    return ts_ms, rev


def _evaluate_save_order_decision(existing_obj, incoming_obj):
    """
    统一判定写入顺序策略，返回 (status, error_code):
    - ("accept", "")
    - ("idempotent", "")
    - ("reject", "missing_order_metadata" | "stale_save_rejected" | "equal_stamp_conflict")
    """
    cur_ts, cur_rev = _extract_save_order_stamp(existing_obj)
    inc_ts, inc_rev = _extract_save_order_stamp(incoming_obj)
    cur_has_ts = cur_ts is not None and cur_ts > 0
    inc_has_ts = inc_ts is not None and inc_ts > 0

    if cur_has_ts:
        if not inc_has_ts:
            return "reject", "missing_order_metadata"
        if inc_ts < cur_ts:
            return "reject", "stale_save_rejected"
        if inc_ts > cur_ts:
            return "accept", ""
        c_rev = cur_rev if cur_rev is not None else 0
        i_rev = inc_rev if inc_rev is not None else 0
        if i_rev < c_rev:
            return "reject", "stale_save_rejected"
        if i_rev > c_rev:
            return "accept", ""
        if _canonical_save_hash(existing_obj) == _canonical_save_hash(incoming_obj):
            return "idempotent", ""
        return "reject", "equal_stamp_conflict"

    if inc_has_ts:
        return "accept", ""
    if cur_rev is not None and inc_rev is not None:
        if inc_rev < cur_rev:
            return "reject", "stale_save_rejected"
        if inc_rev > cur_rev:
            return "accept", ""
        if _canonical_save_hash(existing_obj) == _canonical_save_hash(incoming_obj):
            return "idempotent", ""
        return "reject", "equal_stamp_conflict"
    return "accept", ""


def _is_stale_save(existing_obj, incoming_obj) -> bool:
    status, _ = _evaluate_save_order_decision(existing_obj, incoming_obj)
    return status == "reject"


def _is_valid_world_shape(w) -> bool:
    if not isinstance(w, dict):
        return False

    # 1. 只要存在 tiles 字段（即使与 isInfinite / chunks 共存），必须为非空列表（严拒 tiles: []）
    if "tiles" in w:
        if not isinstance(w["tiles"], list) or len(w["tiles"]) == 0:
            return False
    # 2. 只要存在 modifiedTiles 字段，严拒 None 并逐项校验 [int x, int y, dict patch] 或 { k: dict }
    if "modifiedTiles" in w:
        if not _is_valid_modified_tiles(w["modifiedTiles"]):
            return False
    # 3. 只要存在 chunks 字段，必须为字典对象
    if "chunks" in w and not isinstance(w["chunks"], dict):
        return False

    if isinstance(w.get("chunks"), dict):
        return True
    if isinstance(w.get("tiles"), list) and len(w["tiles"]) > 0:
        return True
    if w.get("isInfinite") is True and (
        isinstance(w.get("modifiedTiles"), (list, dict))
        or (not isinstance(w.get("seed"), bool) and isinstance(w.get("seed"), (int, float)) and _is_finite_number(w.get("seed")))
    ):
        return True
    return False


def _validate_lingshu_save(obj):
    """
    严格校验《灵枢纪元》存档结构完整性（与浏览器端及 desktop/main.js 100% 对齐），
    防止畸形载荷通过 POST /api/save 覆盖服务器有效存档。
    """
    if not isinstance(obj, dict):
        return False, "存档根结构无效（必须为对象）"
    player = obj.get("player")
    if not isinstance(player, dict):
        return False, "缺少有效主角数据 (player)"
    worlds = obj.get("worlds")
    if not isinstance(worlds, dict):
        return False, "缺少有效世界容器 (worlds)"
    if not _is_valid_world_shape(worlds.get("surface")):
        return False, "表世界地图结构无效 (worlds.surface)"
    cavern = worlds.get("cavern")
    if cavern is not None and not _is_valid_world_shape(cavern):
        return False, "洞穴地图结构无效 (worlds.cavern)"

    for field in SAVE_ARRAY_FIELDS:
        if field in obj and not isinstance(obj[field], list):
            return False, f"存档集合字段格式无效 ({field} 必须为数组)"

    if "enemies" in obj and obj["enemies"] is not None:
        enemies = obj["enemies"]
        if not isinstance(enemies, dict):
            return False, "敌怪容器格式无效 (enemies)"
        if "surface" in enemies and not isinstance(enemies["surface"], list):
            return False, "表世界敌怪列表无效 (enemies.surface)"
        if "cavern" in enemies and not isinstance(enemies["cavern"], list):
            return False, "洞穴敌怪列表无效 (enemies.cavern)"

    if "inv" in obj and not isinstance(obj["inv"], dict):
        return False, "库存对象格式无效 (inv)"
    if "inv" in player and not isinstance(player["inv"], dict):
        return False, "主角库存对象格式无效 (player.inv)"
    if "inventory" in player and not isinstance(player["inventory"], dict):
        return False, "主角行囊对象格式无效 (player.inventory)"
    if "stats" in obj and obj["stats"] is not None and not isinstance(obj["stats"], dict):
        return False, "统计对象格式无效 (stats)"

    return True, ""


def _sanitize_token(raw: str, max_len: int, default: str = "") -> str:
    cleaned = _SAFE_ID_RE.sub("", str(raw or ""))[:max_len]
    return cleaned or default


def _mask_ip(ip: str) -> str:
    ip = str(ip or "").strip()
    if not ip:
        return "unknown"
    if ip.startswith("::ffff:"):
        ip = ip[7:]
    if "." in ip and ":" not in ip:
        parts = ip.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.*.*"
    if ":" in ip:
        parts = [p for p in ip.split(":") if p]
        if len(parts) >= 2:
            return f"{parts[0]}:{parts[1]}:****:****"
        return "****:****"
    return (ip[:-4] + "****") if len(ip) > 4 else "****"


def _detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def _get_cached_gzip(rel_path: str, mtime_ns: int, size: int, raw_bytes: bytes) -> bytes:
    key = (rel_path, mtime_ns, size)
    with _CACHE_LOCK:
        cached = _STATIC_GZIP_CACHE.get(key)
        if cached is not None:
            return cached
    compressed = gzip.compress(raw_bytes, compresslevel=6)
    with _CACHE_LOCK:
        if len(_STATIC_GZIP_CACHE) >= _MAX_GZIP_CACHE_ITEMS:
            _STATIC_GZIP_CACHE.clear()
        _STATIC_GZIP_CACHE[key] = compressed
    return compressed


def _read_feedback_records() -> list:
    if not FEEDBACK_FILE.exists():
        return []
    records = []
    with _FEEDBACK_LOCK:
        try:
            with FEEDBACK_FILE.open("r", encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        records.append(json.loads(line))
                    except Exception:
                        pass
        except Exception:
            return []
    records.reverse()  # 最新反馈在前
    return records


def _check_feedback_rate_limit(client_ip: str):
    now = time.monotonic()
    with _RATE_LOCK:
        q = _FEEDBACK_HITS[client_ip]
        while q and (now - q[0]) > FEEDBACK_WINDOW_SEC:
            q.popleft()
        if q and (now - q[-1]) < FEEDBACK_MIN_INTERVAL_SEC:
            wait_sec = int(FEEDBACK_MIN_INTERVAL_SEC - (now - q[-1])) + 1
            return False, f"提交过于频繁，请 {wait_sec} 秒后再试。"
        if len(q) >= FEEDBACK_MAX_PER_WINDOW:
            return False, "十分钟内提交次数已达上限，请稍后再试。"
        q.append(now)
        return True, ""


def _parse_host_without_port(host_header: str) -> str:
    host = str(host_header or "").strip().lower()
    if not host:
        return ""
    if host.startswith("["):
        end = host.find("]")
        return host[1:end] if end != -1 else host
    if ":" in host:
        return host.split(":", 1)[0]
    return host


class LingShuHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _get_real_client_ip(self) -> str:
        cf_ip = (self.headers.get("CF-Connecting-IP") or "").strip()
        if cf_ip:
            return cf_ip
        xff = (self.headers.get("X-Forwarded-For") or "").strip()
        if xff:
            first = xff.split(",", 1)[0].strip()
            if first:
                return first
        real_ip = (self.headers.get("X-Real-IP") or "").strip()
        if real_ip:
            return real_ip
        return str(self.client_address[0] if self.client_address else "")

    def _is_true_local_request(self) -> bool:
        """
        严格判断是否为纯本机直连请求（防 Cloudflare Tunnel / Nginx 反代穿透到 127.0.0.1）：
        1. TCP peer IP 必须是 127.0.0.1 / ::1
        2. 请求头不能含任何反代转发头（CF-Connecting-IP / X-Forwarded-For / X-Real-IP / Forwarded）
        3. Host 请求头主机名必须是 127.0.0.1 / localhost / ::1
        """
        peer_ip = str(self.client_address[0] if self.client_address else "")
        if peer_ip not in ("127.0.0.1", "::1", "::ffff:127.0.0.1"):
            return False
        for proxy_hdr in ("CF-Connecting-IP", "X-Forwarded-For", "X-Real-IP", "Forwarded"):
            if self.headers.get(proxy_hdr):
                return False
        host_only = _parse_host_without_port(self.headers.get("Host", ""))
        if host_only not in ("127.0.0.1", "localhost", "::1"):
            return False
        return True

    def _accepts_gzip(self) -> bool:
        ae = (self.headers.get("Accept-Encoding") or "").lower()
        return "gzip" in ae

    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Player-Id, X-Admin-Key")
        self.send_header("X-Content-Type-Options", "nosniff")

    def _send_bytes(
        self,
        code: int,
        data: bytes,
        content_type: str,
        *,
        cache_control: str = "no-store, must-revalidate",
        etag: str = "",
        extra_headers: dict = None,
        allow_gzip: bool = True,
        head_only: bool = False,
        precompressed_gzip: bytes = None,
    ):
        body = data
        use_gzip = allow_gzip and self._accepts_gzip() and len(data) >= 256
        if use_gzip:
            body = precompressed_gzip if precompressed_gzip is not None else gzip.compress(data, compresslevel=6)

        self.send_response(code)
        self._send_cors_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", cache_control)
        if allow_gzip:
            self.send_header("Vary", "Accept-Encoding")
        if etag:
            self.send_header("ETag", etag)
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if not head_only:
            self.wfile.write(body)

    def _send_json(self, code: int, payload, *, allow_gzip: bool = True):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_bytes(
            code,
            raw,
            "application/json; charset=utf-8",
            cache_control="no-store, must-revalidate",
            allow_gzip=allow_gzip and len(raw) >= 512,
        )

    def _read_json(self, max_bytes: int):
        length_hdr = self.headers.get("Content-Length")
        if length_hdr is None:
            return {}
        try:
            length = int(length_hdr)
        except ValueError:
            raise ValueError("Invalid Content-Length")
        if length < 0:
            raise ValueError("Invalid Content-Length")
        if length > max_bytes:
            raise OverflowError(f"Payload exceeds limit ({max_bytes} bytes)")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def _resolve_player_save_dir(self, *, create: bool = False):
        """
        玩家存档目录隔离：
        - 携带 X-Player-Id：强制写入 saves/players/<player_id>/
        - 未携带 X-Player-Id 且为纯本机请求：兼容旧版 saves/
        - 未携带 X-Player-Id 的公网请求：拒绝读写公共目录，返回 None
        """
        raw_pid = self.headers.get("X-Player-Id", "")
        pid = _sanitize_token(raw_pid, 48, "")
        if pid:
            pdir = PLAYER_SAVES_DIR / pid
            if create:
                pdir.mkdir(parents=True, exist_ok=True)
            return pdir, pid
        if self._is_true_local_request():
            if create:
                SAVES_DIR.mkdir(parents=True, exist_ok=True)
            return SAVES_DIR, ""
        return None, ""

    def _resolve_allowed_static(self, url_path: str):
        """
        严格白名单静态文件校验：
        仅放行 /, /index.html, /feedback.html, /favicon.ico, /css/*, /js/*, /assets/*
        其他一切目录/脚本/存档/反馈/隐藏文件一律拒绝（返回 None + 403）。
        """
        decoded = urllib.parse.unquote(url_path)
        if "\x00" in decoded or "\\" in decoded:
            return None, 403
        rel = "index.html" if decoded in ("", "/") else decoded.lstrip("/")
        parts = [p for p in rel.split("/") if p != ""]
        if not parts:
            parts = ["index.html"]
        # 拦截任何隐藏文件/目录或路径穿越
        for seg in parts:
            if seg in (".", "..") or seg.startswith("."):
                return None, 403

        if len(parts) == 1:
            if parts[0] not in ALLOWED_ROOT_FILES:
                return None, 403
        else:
            if parts[0] not in ALLOWED_STATIC_DIRS:
                return None, 403

        candidate = (ROOT_DIR.joinpath(*parts)).resolve()
        try:
            candidate.relative_to(ROOT_DIR)
        except ValueError:
            return None, 403

        if not candidate.exists() or not candidate.is_file():
            return None, 404
        return candidate, 200

    def _serve_static(self, url_path: str, *, head_only: bool = False):
        target, status = self._resolve_allowed_static(url_path)
        if target is None:
            msg = b"Forbidden" if status == 403 else b"Not Found"
            self._send_bytes(status, msg, "text/plain; charset=utf-8", allow_gzip=False, head_only=head_only)
            return

        st = target.stat()
        etag = f'"{st.st_mtime_ns:x}-{st.st_size:x}"'
        inm = (self.headers.get("If-None-Match") or "").strip()
        if inm:
            inm_clean = inm[2:].strip() if inm.startswith("W/") else inm
            if inm_clean == etag or inm_clean == "*":
                self.send_response(304)
                self._send_cors_headers()
                self.send_header("ETag", etag)
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Vary", "Accept-Encoding")
                self.end_headers()
                return

        ext = target.suffix.lower()
        content_type = EXTRA_MIME_TYPES.get(ext) or mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        raw = target.read_bytes()
        compressible = ext in COMPRESSIBLE_EXTS
        rel_key = str(target.relative_to(ROOT_DIR)).replace("\\", "/")
        pre_gz = None
        if compressible and self._accepts_gzip() and len(raw) >= 256:
            pre_gz = _get_cached_gzip(rel_key, st.st_mtime_ns, st.st_size, raw)

        self._send_bytes(
            200,
            raw,
            content_type,
            cache_control="no-cache",
            etag=etag,
            allow_gzip=compressible,
            head_only=head_only,
            precompressed_gzip=pre_gz,
        )

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path.startswith("/api/"):
            self._send_bytes(405, b"", "text/plain; charset=utf-8", allow_gzip=False, head_only=True)
            return
        self._serve_static(parsed.path, head_only=True)

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query, keep_blank_values=False)

        if path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "game": "LingShu Era",
                "version": "2.8.8",
                "publicLlm": ALLOW_PUBLIC_LLM,
                "feedbackEnabled": True,
            }, allow_gzip=False)
            return

        if path == "/api/saves":
            save_dir, _ = self._resolve_player_save_dir(create=False)
            if save_dir is None or not save_dir.exists():
                self._send_json(200, {"slots": []})
                return
            slots = []
            for f in sorted(save_dir.glob("*.json")):
                if not f.is_file():
                    continue
                try:
                    meta = json.loads(f.read_text(encoding="utf-8")).get("meta", {})
                    slots.append({"slot": f.stem, "meta": meta})
                except Exception:
                    pass
            self._send_json(200, {"slots": slots})
            return

        if path.startswith("/api/load/"):
            save_dir, _ = self._resolve_player_save_dir(create=False)
            if save_dir is None:
                self._send_json(404, {"error": "Save slot not found"})
                return
            raw_slot = path.split("/api/load/", 1)[1]
            slot = _sanitize_token(raw_slot, 40, "")
            if not slot:
                self._send_json(400, {"error": "Invalid save slot"})
                return
            save_path = save_dir / f"{slot}.json"
            if not save_path.exists() or not save_path.is_file():
                self._send_json(404, {"error": "Save slot not found"})
                return
            try:
                data = json.loads(save_path.read_text(encoding="utf-8"))
                self._send_json(200, data)
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/feedback":
            supplied_key = (qs.get("key", [""])[0] or self.headers.get("X-Admin-Key") or "").strip()
            if not hmac.compare_digest(supplied_key, ADMIN_KEY):
                self._send_json(401, {"ok": False, "error": "管理口令错误"})
                return
            records = _read_feedback_records()
            cat_filter = (qs.get("category", [""])[0] or "").strip()
            if cat_filter and cat_filter != "all":
                records = [r for r in records if r.get("category") == cat_filter]

            fmt = (qs.get("format", ["json"])[0] or "json").strip().lower()
            if fmt == "csv":
                buf = io.StringIO()
                writer = csv.writer(buf)
                writer.writerow([
                    "ID", "提交时间", "昵称", "分类", "评分", "详细意见",
                    "联系方式", "IP(脱敏)", "纪元", "境界", "尺度", "坐标", "FPS", "报错数", "报错摘要"
                ])
                for r in records:
                    snap = r.get("snapshot") or {}
                    errs = snap.get("recentErrors") or []
                    err_summary = " | ".join(
                        f"{e.get('type', 'err')}: {str(e.get('message', ''))[:100]}" for e in errs
                    )
                    writer.writerow([
                        r.get("id", ""),
                        r.get("createdAtLocal", r.get("createdAt", "")),
                        r.get("nickname", ""),
                        r.get("category", ""),
                        r.get("rating", ""),
                        r.get("content", ""),
                        r.get("contact", ""),
                        r.get("ipMasked", ""),
                        snap.get("eraName", ""),
                        snap.get("realmName", ""),
                        snap.get("cosmosName", ""),
                        snap.get("playerPos", ""),
                        snap.get("fps", ""),
                        len(errs),
                        err_summary,
                    ])
                csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
                self._send_bytes(
                    200,
                    csv_bytes,
                    "text/csv; charset=utf-8",
                    extra_headers={"Content-Disposition": 'attachment; filename="lingshu-feedback.csv"'},
                )
                return

            # 统计汇总
            total = len(records)
            avg_rating = round(sum(int(r.get("rating", 5) or 0) for r in records) / total, 2) if total else 0
            by_cat = defaultdict(int)
            with_errors = 0
            for r in records:
                by_cat[r.get("category", "gameplay")] += 1
                if (r.get("snapshot") or {}).get("recentErrors"):
                    with_errors += 1

            self._send_json(200, {
                "ok": True,
                "total": total,
                "stats": {
                    "avgRating": avg_rating,
                    "byCategory": dict(by_cat),
                    "withErrors": with_errors,
                },
                "items": records,
            })
            return

        if path.startswith("/api/"):
            self._send_json(404, {"error": "Unknown API route"})
            return

        self._serve_static(path, head_only=False)

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        if path == "/api/save":
            try:
                save_dir, pid = self._resolve_player_save_dir(create=True)
                if save_dir is None:
                    self._send_json(400, {"ok": False, "error": "Missing X-Player-Id header"})
                    return
                body = self._read_json(MAX_SAVE_BYTES)
                if not isinstance(body, dict):
                    self._send_json(400, {"ok": False, "error": "Invalid save request body"})
                    return
                save_data = body.get("data")
                valid_ok, valid_err = _validate_lingshu_save(save_data)
                if not valid_ok:
                    self._send_json(400, {"ok": False, "error": f"拒绝写入畸形存档: {valid_err}"})
                    return
                slot = _sanitize_token(body.get("slot", "autosave"), 40, "autosave")
                save_path = save_dir / f"{slot}.json"

                # 阶段 1（锁内纯本地决策与原子落盘，零网络 I/O）：确保断连异常绝不可能从 409/500 滑落写盘
                decision = "commit"
                resp_code = 200
                resp_payload = None

                with _SAVE_LOCK:
                    existing_bytes = None
                    file_exists = False
                    try:
                        existing_bytes = save_path.read_bytes()
                        file_exists = True
                    except FileNotFoundError:
                        file_exists = False
                    except OSError as io_exc:
                        # P0-B：操作型 I/O 读错（PermissionError/EIO/EACCES/EBUSY 等非 ENOENT）严禁降级为“无主档”，立即中止！
                        decision = "read_error"
                        resp_code = 500
                        resp_payload = {"ok": False, "error": "primary_read_error", "detail": str(io_exc)}

                    if decision == "commit":
                        if file_exists:
                            existing_obj = None
                            try:
                                existing_obj = json.loads(existing_bytes.decode("utf-8"))
                            except (UnicodeDecodeError, json.JSONDecodeError, ValueError):
                                existing_obj = None
                            if existing_obj is not None:
                                existing_ok, _ = _validate_lingshu_save(existing_obj)
                                if existing_ok:
                                    order_status, order_err = _evaluate_save_order_decision(existing_obj, save_data)
                                    if order_status == "reject":
                                        decision = "stale"
                                        resp_code = 409
                                        resp_payload = {
                                            "ok": False,
                                            "stale": True,
                                            "error": order_err,
                                        }
                                    elif order_status == "idempotent":
                                        decision = "idempotent"
                                        resp_code = 200
                                        resp_payload = {
                                            "ok": True,
                                            "idempotent": True,
                                            "localSaved": True,
                                            "slot": slot,
                                            "isolated": bool(pid),
                                        }
                        else:
                            existing = [f for f in save_dir.glob("*.json") if f.is_file()]
                            if len(existing) >= MAX_SLOTS_PER_PLAYER:
                                decision = "slot_limit"
                                resp_code = 400
                                resp_payload = {"ok": False, "error": "存档槽数量已达上限"}

                    if decision == "commit":
                        payload_text = json.dumps(save_data, ensure_ascii=False)
                        if len(payload_text.encode("utf-8")) > MAX_SAVE_BYTES:
                            decision = "too_large"
                            resp_code = 413
                            resp_payload = {"ok": False, "error": "存档体积超过 5MB 上限"}
                        else:
                            tmp_path = save_dir / f".{slot}.{os.getpid()}.{threading.get_ident()}.tmp"
                            tmp_path.write_text(payload_text, encoding="utf-8")
                            os.replace(tmp_path, save_path)
                            resp_code = 200
                            resp_payload = {
                                "ok": True,
                                "idempotent": False,
                                "localSaved": True,
                                "slot": slot,
                                "isolated": bool(pid),
                            }

                # 阶段 2（完全脱离锁与写盘逻辑后独立回包；断连异常绝不触发二次 500 或回写）
                try:
                    self._send_json(resp_code, resp_payload)
                except (BrokenPipeError, ConnectionResetError):
                    pass
            except OverflowError:
                self._send_json(413, {"ok": False, "error": "存档体积超过 5MB 上限"})
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": f"无效的 JSON 请求体: {exc}"})
            except (BrokenPipeError, ConnectionResetError):
                pass
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if path == "/api/feedback":
            try:
                client_ip = self._get_real_client_ip()
                allowed, reason = _check_feedback_rate_limit(client_ip)
                if not allowed:
                    self._send_json(429, {"ok": False, "error": reason})
                    return

                body = self._read_json(MAX_FEEDBACK_BYTES)
                content = str(body.get("content", "")).strip()
                if not content:
                    self._send_json(400, {"ok": False, "error": "请先填写具体意见或问题描述。"})
                    return
                if len(content) > 4000:
                    content = content[:4000]

                nickname = str(body.get("nickname", "")).strip()[:32] or "匿名道友"
                category = str(body.get("category", "gameplay")).strip().lower()
                if category not in ALLOWED_FEEDBACK_CATEGORIES:
                    category = "gameplay"
                try:
                    rating = max(1, min(5, int(body.get("rating", 5))))
                except Exception:
                    rating = 5
                contact = str(body.get("contact", "")).strip()[:80]
                raw_snap = body.get("snapshot")
                snapshot = raw_snap if isinstance(raw_snap, dict) else {}
                # 限制报错条数和长度防止撑爆日志
                if isinstance(snapshot.get("recentErrors"), list):
                    snapshot["recentErrors"] = [
                        {
                            "time": str(e.get("time", ""))[:32],
                            "type": str(e.get("type", "error"))[:24],
                            "message": str(e.get("message", ""))[:300],
                            "source": str(e.get("source", ""))[:180],
                            "line": e.get("line", ""),
                        }
                        for e in snapshot["recentErrors"][:5]
                        if isinstance(e, dict)
                    ]

                now_utc = datetime.now(timezone.utc)
                now_local = datetime.now()
                record = {
                    "id": f"fb_{int(time.time() * 1000)}_{secrets.token_hex(3)}",
                    "createdAt": now_utc.isoformat(),
                    "createdAtLocal": now_local.strftime("%Y-%m-%d %H:%M:%S"),
                    "nickname": nickname,
                    "category": category,
                    "rating": rating,
                    "content": content,
                    "contact": contact,
                    "ipMasked": _mask_ip(client_ip),
                    "playerId": _sanitize_token(self.headers.get("X-Player-Id", ""), 48, ""),
                    "userAgent": str(self.headers.get("User-Agent", ""))[:220],
                    "snapshot": snapshot,
                }

                line = json.dumps(record, ensure_ascii=False)
                with _FEEDBACK_LOCK:
                    FEEDBACK_DIR.mkdir(parents=True, exist_ok=True)
                    with FEEDBACK_FILE.open("a", encoding="utf-8") as fh:
                        fh.write(line + "\n")

                self._send_json(200, {
                    "ok": True,
                    "id": record["id"],
                    "message": "感谢道友谏言，已送达开发者后台！",
                })
            except OverflowError:
                self._send_json(413, {"ok": False, "error": "反馈内容超过 32KB 限制，请精简后再提交。"})
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": f"无效的 JSON 请求体: {exc}"})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": f"保存反馈失败: {exc}"})
            return

        if path == "/api/llm":
            # 安全防线：默认仅允许纯本机环回请求（反代/Cloudflare Tunnel 一律视为公网并拒绝）
            if not ALLOW_PUBLIC_LLM and not self._is_true_local_request():
                self._send_json(403, {
                    "ok": False,
                    "public_disabled": True,
                    "error": "公网试玩服已出于安全关闭外部模型代理，已自动为您启用内置【离线天道智脑】，可随时继续问策！",
                })
                return

            try:
                body = self._read_json(MAX_LLM_BYTES)
                endpoint = str(body.get("endpoint", "http://127.0.0.1:11434/v1/chat/completions")).strip()
                model = str(body.get("model", "qwen2.5:7b")).strip()
                messages = body.get("messages", [])

                # 仅纯本机直连允许调用 codex:// CLI（公网即使开 ALLOW_PUBLIC_LLM 也禁止本机命令执行）
                if endpoint.lower().startswith("codex://"):
                    if not self._is_true_local_request():
                        self._send_json(403, {"ok": False, "error": "Codex CLI 仅限本机本地开发使用"})
                        return
                    codex_bin = shutil.which("codex") or shutil.which("codex.cmd")
                    if not codex_bin:
                        local_app = os.environ.get("LOCALAPPDATA", "")
                        if local_app:
                            matches = sorted(Path(local_app, "OpenAI", "Codex", "bin").glob("*/codex.exe"), reverse=True)
                            if matches:
                                codex_bin = str(matches[0])
                    if not codex_bin:
                        self._send_json(502, {
                            "ok": False,
                            "error": "未检测到官方 codex CLI：请先安装 OpenAI Codex 或运行 setup_chatgpt_codex.ps1 并用 ChatGPT Pro 登录！"
                        })
                        return
                    prompt_parts = []
                    for m in messages:
                        role = m.get("role", "user")
                        txt = str(m.get("content", "")).strip()
                        if txt:
                            prompt_parts.append(f"[{role}] {txt}")
                    full_prompt = "\n".join(prompt_parts)
                    cmd = [codex_bin, "exec", "--skip-git-repo-check", "--sandbox", "read-only"]
                    if model and model.lower() not in ("auto", "default"):
                        cmd += ["-m", model]
                    cmd.append(full_prompt)
                    proc = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=45)
                    out = (proc.stdout or "").strip()
                    if proc.returncode != 0 and not out:
                        err_msg = (proc.stderr or f"codex 退出码 {proc.returncode}").strip()[:240]
                        self._send_json(502, {"ok": False, "error": f"Codex CLI 调用失败: {err_msg}"})
                        return
                    self._send_json(200, {"ok": True, "content": out})
                    return

                if not (endpoint.startswith("http://127.0.0.1") or endpoint.startswith("http://localhost") or endpoint.startswith("https://")):
                    self._send_json(400, {"ok": False, "error": "Invalid endpoint URL"})
                    return
                api_key = str(body.get("apiKey", "")).strip()
                payload = json.dumps({
                    "model": model,
                    "messages": messages,
                    "temperature": float(body.get("temperature", 0.8)),
                    "max_tokens": int(body.get("max_tokens", 320)),
                }).encode("utf-8")
                headers = {"Content-Type": "application/json"}
                if api_key:
                    headers["Authorization"] = f"Bearer {api_key}"
                req = urllib.request.Request(endpoint, data=payload, headers=headers, method="POST")
                with urllib.request.urlopen(req, timeout=25) as resp:
                    res_data = json.loads(resp.read().decode("utf-8"))
                content = ""
                if "choices" in res_data and res_data["choices"]:
                    content = res_data["choices"][0].get("message", {}).get("content", "")
                elif "message" in res_data:
                    content = res_data["message"].get("content", "")
                self._send_json(200, {"ok": True, "content": content})
            except OverflowError:
                self._send_json(413, {"ok": False, "error": "请求体积过大"})
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": f"无效的 JSON 请求体: {exc}"})
            except urllib.error.HTTPError as exc:
                err_body = exc.read().decode("utf-8", errors="replace")[:200]
                self._send_json(exc.code, {"ok": False, "error": f"模型服务返回 HTTP {exc.code}: {err_body}"})
            except urllib.error.URLError as exc:
                self._send_json(502, {"ok": False, "error": f"无法连接模型服务: {exc.reason}"})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"error": "Unknown API route"})

    def log_message(self, format, *args):
        first = str(args[0]) if args else ""
        if "/api/" in first or " 403 " in first or " 500 " in first:
            client_ip = _mask_ip(self._get_real_client_ip())
            sys.stderr.write(f"[{datetime.now().strftime('%H:%M:%S')}] {client_ip} - {format % args}\n")


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def _parse_cli_args():
    parser = argparse.ArgumentParser(description="灵枢纪元：万象宗门 — 生产级多用户试玩服务器")
    parser.add_argument("port_pos", nargs="?", type=int, help="可选位置参数：监听端口（兼容旧版启动命令）")
    parser.add_argument("--host", default=None, help=f"监听地址（默认 {DEFAULT_HOST}）")
    parser.add_argument("--port", type=int, default=None, help=f"监听端口（默认 {DEFAULT_PORT}）")
    parser.add_argument("--public", action="store_true", help="显式绑定 0.0.0.0 供局域网/公网试玩")
    args = parser.parse_args()

    host = args.host
    if args.public:
        host = "0.0.0.0"
    elif host is None:
        if os.environ.get("LINGSHU_PUBLIC", "").strip() in ("1", "true", "yes"):
            host = "0.0.0.0"
        else:
            host = DEFAULT_HOST

    port = args.port if args.port is not None else (args.port_pos if args.port_pos is not None else DEFAULT_PORT)
    return host, port


if __name__ == "__main__":
    bind_host, bind_port = _parse_cli_args()
    lan_ip = _detect_lan_ip()
    print("============================================================")
    print("  灵枢纪元：万象宗门 (LingShu Era) — 多用户公网试玩服务器")
    print(f"  监听地址: {bind_host}:{bind_port}")
    print(f"  本机试玩: http://127.0.0.1:{bind_port}/")
    if bind_host in ("0.0.0.0", "::"):
        print(f"  局域网/公网: http://{lan_ip}:{bind_port}/  (请替换为你的公网IP/域名)")
    print(f"  意见看板: http://127.0.0.1:{bind_port}/feedback.html  (口令: LINGSHU_ADMIN_KEY)")
    print(f"  安全策略: 静态白名单已启用 | 玩家存档按 X-Player-Id 隔离 | 公网LLM={'开放' if ALLOW_PUBLIC_LLM else '锁定(仅纯本机)'}")
    print(f"  性能优化: Gzip 压缩 + ETag(no-cache) 实时热更新")
    print("============================================================")
    with ThreadingHTTPServer((bind_host, bind_port), LingShuHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务器已停止。")
