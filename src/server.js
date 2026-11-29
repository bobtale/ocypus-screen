// Local web editor (http://localhost:8090). Only listens on 127.0.0.1.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA_EXT, thumbnail } from './media.js';
import { PRESETS } from './render/themes.js';
import { backgrounds, overlays } from './render/backgrounds.js';
import { METRICS } from './metrics.js';
import { autostartStatus, runAutostartScript } from './autostart.js';

export function startServer({ root, store, sensors, getFrame, status, port = 8090 }) {
  const mediaDir = path.join(root, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  const editorFile = path.join(root, 'src', 'editor', 'index.html');
  const thumbs = new Map();
  const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);

  const safeName = (n) => {
    const b = path.basename(String(n ?? '')).replace(/[^\w.\- ()]+/g, '_').slice(0, 120);
    return MEDIA_EXT.test(b) ? b : null;
  };
  const listMedia = () =>
    fs.readdirSync(mediaDir).filter((f) => MEDIA_EXT.test(f)).map((f) => {
      const st = fs.statSync(path.join(mediaDir, f));
      return { name: f, size: st.size, mtime: st.mtimeMs };
    }).sort((a, b) => b.mtime - a.mtime);

  const json = (res, code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  const readBody = (req, limit) => new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (d) => { n += d.length; if (n > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(d); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

  const server = http.createServer(async (req, res) => {
    // Only answer requests addressed to this machine by name, so DNS rebinding cannot reach the API
    const host = String(req.headers.host ?? '').toLowerCase();
    if (!allowedHosts.has(host)) { res.writeHead(421); return res.end(); }
    // Every write needs the custom header: it forces a CORS preflight (never answered), so other websites cannot
    // change the config, upload or delete media, or trigger the UAC dialog
    if (req.method !== 'GET' && req.headers['x-ocypus-editor'] !== '1') return json(res, 403, { error: 'forbidden' });
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    try {
      if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(fs.readFileSync(editorFile));
      }
      if (req.method === 'GET' && p === '/api/state') {
        const metrics = Object.fromEntries(Object.entries(sensors.metrics).filter(([, v]) => typeof v !== 'object'));
        return json(res, 200, {
          config: store.get(),
          presets: PRESETS,
          backgrounds: Object.keys(backgrounds),
          overlays: Object.keys(overlays),
          catalog: METRICS,
          metrics,
          media: listMedia(),
          status: status(),
        });
      }
      if (req.method === 'GET' && p === '/api/default') {
        return json(res, 200, JSON.parse(fs.readFileSync(path.join(root, 'config.default.json'), 'utf8')));
      }
      if (req.method === 'GET' && p === '/api/live') {
        const metrics = Object.fromEntries(Object.entries(sensors.metrics).filter(([, v]) => typeof v !== 'object'));
        return json(res, 200, { metrics, status: status() });
      }
      if (req.method === 'PUT' && p === '/api/config') {
        const body = JSON.parse((await readBody(req, 2e6)).toString('utf8'));
        if (!body || typeof body !== 'object' || !Array.isArray(body.widgets)) return json(res, 400, { error: 'invalid config' });
        store.set(body);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && p === '/api/media') {
        const name = safeName(url.searchParams.get('name'));
        if (!name) return json(res, 400, { error: 'Unsupported file type' });
        const buf = await readBody(req, 300 * 2 ** 20);
        fs.writeFileSync(path.join(mediaDir, name), buf);
        thumbs.delete(name);
        return json(res, 200, { ok: true, name, media: listMedia() });
      }
      const m = p.match(/^\/api\/media\/(.+)$/);
      if (m && req.method === 'DELETE') {
        const name = safeName(decodeURIComponent(m[1]));
        // Windows locks files that ffmpeg is still reading; retry briefly after playback was switched away
        for (let i = 0; name && i < 20; i++) {
          try { fs.rmSync(path.join(mediaDir, name), { force: true }); break; } catch (e) {
            if (i === 19) return json(res, 409, { error: 'Datei wird noch abgespielt', media: listMedia() });
            await new Promise((r) => setTimeout(r, 150));
          }
        }
        thumbs.delete(name);
        return json(res, 200, { ok: true, media: listMedia() });
      }
      const t = p.match(/^\/api\/thumb\/(.+)$/);
      if (t && req.method === 'GET') {
        const name = safeName(decodeURIComponent(t[1]));
        const f = name && path.join(mediaDir, name);
        if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
        if (!thumbs.has(name)) thumbs.set(name, await thumbnail(f));
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=60' });
        return res.end(thumbs.get(name));
      }
      if (req.method === 'GET' && p === '/stream') {
        // MJPEG live preview of exactly what goes to the display
        res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=frame', 'Cache-Control': 'no-store', Connection: 'close' });
        let last = null;
        const iv = setInterval(() => {
          const f = getFrame();
          if (!f || f === last) return;
          last = f;
          res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${f.length}\r\n\r\n`);
          res.write(f);
          res.write('\r\n');
        }, 66);
        req.on('close', () => clearInterval(iv));
        return;
      }
      if (req.method === 'GET' && p === '/api/autostart') {
        return json(res, 200, { ...(await autostartStatus()), enabled: store.get().autostart !== false });
      }
      if (req.method === 'POST' && (p === '/api/autostart/install' || p === '/api/autostart/remove')) {
        let r;
        try { r = await runAutostartScript(root, p.endsWith('/remove')); } catch (e) {
          if (e.message === 'busy') return json(res, 409, { error: 'busy' });
          throw e;
        }
        return json(res, 200, { ok: r.code === 0, cancelled: r.code === 1223, output: r.output, ...(await autostartStatus()) });
      }
      res.writeHead(404); res.end();
    } catch (e) {
      json(res, 500, { error: e.message });
    }
  });
  server.on('error', (e) => console.log('Editor server error:', e.message));
  server.listen(port, '127.0.0.1', () => console.log(`Editor: http://localhost:${port}`));
  return server;
}
