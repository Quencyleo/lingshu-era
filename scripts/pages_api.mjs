export async function onRequest(context) {
  const { request, params } = context;
  const rawPath = Array.isArray(params.path) ? params.path.join('/') : (params.path || '');
  const method = request.method.toUpperCase();
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });

  if (rawPath === 'health' && method === 'GET') {
    return json({ ok: true, mode: 'cloudflare-pages', version: 'generated', coreJsCount: 0, vendorJsCount: 0, schemaVersion: 0, storage: 'browser-localStorage' });
  }
  if (rawPath === 'saves' && method === 'GET') {
    return json({ ok: true, slots: [], staticHost: true });
  }
  if (rawPath.startsWith('load/') && method === 'GET') {
    return json({ ok: false, notFound: true, staticHost: true }, 200);
  }
  if (rawPath === 'save' && method === 'POST') {
    return json({ ok: true, localSaved: false, staticHost: true, message: 'Saved in browser localStorage' });
  }
  if ((rawPath.startsWith('delete/') || rawPath === 'delete' || rawPath.startsWith('saves/')) && (method === 'DELETE' || method === 'POST')) {
    return json({ ok: true, deleted: true, staticHost: true });
  }
  if (rawPath === 'feedback' && method === 'POST') {
    const storage = context.env?.FEEDBACK;
    if (typeof storage?.put !== 'function') {
      return json({ ok: false, staticHost: true, error: '反馈存储未配置，请复制报告。' }, 501);
    }
    if (Number(request.headers.get('content-length')) > 32768) return json({ ok: false, error: '反馈过长' }, 413);
    let data;
    try {
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength > 32768) return json({ ok: false, error: '反馈过长' }, 413);
      data = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return json({ ok: false, error: '反馈格式错误' }, 400);
    }
    const content = typeof data?.content === 'string' ? data.content.trim() : '';
    if (!content || content.length > 4000) return json({ ok: false, error: '请填写 1 到 4000 字的反馈' }, 400);
    const id = 'cf-' + crypto.randomUUID();
    const record = {
      id, content, time: new Date().toISOString(), nickname: String(data.nickname || '').slice(0, 32),
      category: String(data.category || 'gameplay').slice(0, 32), contact: String(data.contact || '').slice(0, 80),
      rating: Math.max(1, Math.min(5, Math.floor(Number(data.rating) || 5))),
      snapshot: data.snapshot && typeof data.snapshot === 'object' ? data.snapshot : {},
    };
    try {
      await storage.put('feedback:' + id, JSON.stringify(record));
    } catch {
      return json({ ok: false, error: '反馈保存失败，请复制报告或稍后重试。' }, 503);
    }
    return json({ ok: true, persisted: true, id });
  }
  if (rawPath === 'dev/auth') return json({ ok: false, error: 'disabled' }, 403);
  if (rawPath === 'llm') {
    return json({ ok: false, error: 'llm_disabled_on_public_host' }, 403);
  }
  return json({ ok: false, error: 'not_found' }, 404);
}
