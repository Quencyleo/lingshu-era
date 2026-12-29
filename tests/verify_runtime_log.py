"""python tests/verify_runtime_log.py - local diagnostic sink without a real player."""
import http.client
import json
from pathlib import Path
import sys
import tempfile
import threading

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server

with tempfile.TemporaryDirectory() as temp:
    server.ROOT_DIR = Path(temp)
    server._RUNTIME_LOG_MAX = 400
    service = server.ThreadingHTTPServer(("127.0.0.1", 0), server.LingShuHandler)
    thread = threading.Thread(target=service.serve_forever, daemon=True)
    thread.start()
    port = service.server_address[1]
    url = f"http://127.0.0.1:{port}"

    def send(payload, origin=url):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
        try:
            conn.request("POST", "/api/runtime-log", json.dumps(payload),
                         {"Content-Type": "application/json", "Origin": origin})
            res = conn.getresponse()
            res.read()
            return res.status
        finally:
            conn.close()

    try:
        record = {"kind": "frame_stall", "run": "demo", "phase": "combat",
                  "state": {"day": 36, "arbitrary": "omitted"}, "ignored": "omitted",
                  "sites": ["game.js:546:4", "omitted"], "ms": 5300}
        target = Path(temp) / "logs/runtime.jsonl"
        assert send(record, origin="null") == 403
        assert send({"kind": "unknown"}) == 400
        assert not target.exists()
        assert send(record) == 200
        data = target.read_text(encoding="utf8")
        assert "omitted" not in data
        row = json.loads(data)
        assert row["state"] == {"day": 36} and row["phase"] == "combat"
        assert row["sites"] == ["game.js:546:4"]
        for i in range(3):
            assert send(record) == 200
        assert target.with_name("runtime.previous.jsonl").exists()
        assert target.stat().st_size <= server._RUNTIME_LOG_MAX
        print("[PASS] runtime log: same-origin local sink, schema, rotation and field filtering")
    finally:
        service.shutdown()
        service.server_close()
        thread.join(3)
