import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PYTHON_BIN } from './python_bin.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
const api = process.argv[2] ? pathToFileURL(process.argv[2]) : new URL('../scripts/pages_api.mjs', import.meta.url);
const { onRequest } = await import(api);
const feedback = (storage, content = '试运行反馈') => onRequest({
  params: { path: ['feedback'] }, env: { FEEDBACK: storage },
  request: new Request('https://example.invalid/api/feedback', { method: 'POST', body: JSON.stringify({ content }) }),
});
let saved;
const storage = { async put(key, record) { saved = [key, JSON.parse(record)]; } };
assert.equal((await feedback(null)).status, 501);
assert.equal((await feedback({ async put() { throw new Error('offline'); } })).status, 503);
assert.equal((await feedback(storage, ' ')).status, 400);
assert.equal((await feedback(storage, 'a'.repeat(4001))).status, 400);
assert.equal((await feedback(storage, 'a'.repeat(33000))).status, 413);
assert.equal(saved, undefined);
const result = await (await feedback(storage)).json();
assert.equal(result.ok, true);
assert.equal(result.persisted, true);
assert.equal(saved[0], 'feedback:' + result.id);
assert.equal(saved[1].content, '试运行反馈');
if (process.argv[2]) {
  const req = new Request('https://example.invalid/api/health');
  const health = await (await onRequest({ request: req, params: { path: ['health'] } })).json();
  assert.equal(health.version, manifest.version);
  assert.equal(health.coreJsCount, manifest.coreJsModules.length);
}
console.log('[PASS] Feedback requires a successful write and a matching receipt');

const script = String.raw`
import http.client, json, pathlib, secrets, tempfile, threading
import server

with tempfile.TemporaryDirectory(prefix="lingshu-api-check-") as folder:
    # Isolate validation and persistence from per-IP submission pacing in this process.
    server.FEEDBACK_MIN_INTERVAL_SEC = 0
    server.LingShuHandler.log_message = lambda *_: None
    server.FEEDBACK_DIR = pathlib.Path(folder)
    server.FEEDBACK_FILE = server.FEEDBACK_DIR / "feedback.jsonl"
    with server.ThreadingHTTPServer(("127.0.0.1", 0), server.LingShuHandler) as httpd:
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        def request(path, status, data=None, headers=None):
            conn = http.client.HTTPConnection(*httpd.server_address, timeout=5)
            try:
                body = json.dumps(data).encode() if data is not None else None
                conn.request("POST" if body else "GET", "/api/" + path, body,
                             {"Content-Type": "application/json", **(headers or {})})
                res = conn.getresponse()
                assert res.status == status, (path, res.status, status)
                return json.loads(res.read())
            finally:
                conn.close()
        health = request("health", 200)
        assert request("dev/status", 200)["localAutoUnlock"]
        request("dev/auth", 403, {"key": ""}, {"X-Forwarded-For": "203.0.113.11"})
        request("feedback", 401)
        request("feedback", 400, {"content": None})
        request("feedback", 400, {"content": "a" * 4001})
        receipt = request("feedback", 200, {"content": "test receipt"})
        assert receipt.get("persisted") and receipt.get("id")
        server.ADMIN_KEY = secrets.token_hex(24)
        request("feedback?key=" + server.ADMIN_KEY, 401)
        records = request("feedback", 200, headers={"X-Admin-Key": server.ADMIN_KEY})
        assert records["total"] == 1 and records["items"][0]["id"] == receipt["id"]
        httpd.shutdown()
        print(json.dumps([health["version"], health["coreJsCount"], health["schemaVersion"]]))
`;
const env = { ...process.env, PYTHONUTF8: '1' };
delete env.LINGSHU_ADMIN_KEY;
const out = execFileSync(PYTHON_BIN, ['-B', '-c', script], { cwd: root, env, encoding: 'utf8', windowsHide: true });
assert.deepEqual(JSON.parse(out.trim().split('\n').at(-1)), [manifest.version, manifest.coreJsModules.length, manifest.schemaVersion]);
console.log('[PASS] Local health, storage, disabled default admin and header-only access');
