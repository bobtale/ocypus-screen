// ocypus-screen: renders the dashboard, sends it to the display and serves the editor.
//   node src/main.js               run display + editor (http://localhost:8090)
//   node src/main.js --preview     only write preview.png (no display)
//   node src/main.js --autostart   started by the logon task; exits right away if "autostart": false
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findDisplay, OcypusDisplay, sleep } from './device.js';
import { Sensors } from './sensors/index.js';
import { Renderer } from './render/index.js';
import { MediaPlayer, mediaDuration } from './media.js';
import { ConfigStore } from './config.js';
import { startServer } from './server.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, process.env.OCYPUS_CONFIG ?? 'config.json');
if (!fs.existsSync(configPath)) fs.copyFileSync(path.join(root, 'config.default.json'), configPath);
const previewOnly = process.argv.includes('--preview');
const log = (...a) => console.log(new Date().toLocaleTimeString('en-GB'), ...a);

// Started by the logon task: respect the editor switch "Beim Anmelden starten".
if (process.argv.includes('--autostart')) {
  let enabled = true;
  try { enabled = JSON.parse(fs.readFileSync(configPath, 'utf8')).autostart !== false; } catch {}
  if (!enabled) { log('Autostart is disabled in config.json (autostart: false). Exiting.'); process.exit(0); }
}

const W = 960, H = 480;
const port = Number(process.env.OCYPUS_PORT) || 8090;

// Only one instance may drive the display (e.g. autostart + manual start).
if (!previewOnly) {
  const running = await fetch(`http://127.0.0.1:${port}/api/live`, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
  if (running) {
    log(`ocypus-screen is already running (editor: http://localhost:${port}). Exiting.`);
    process.exit(0);
  }
}

const store = new ConfigStore(configPath);
const sensors = new Sensors(store.get());
sensors.start();
const renderer = new Renderer(W, H);
const player = new MediaPlayer(W, H);
const cyclePlayer = new MediaPlayer(W, H); // media shown fullscreen in between (cycle)
const t0 = Date.now();
let display = null;
let running = true;
let lastJpeg = null;
let fpsNow = 0;

const mediaPath = (name) => {
  const f = name ? path.join(root, 'media', path.basename(name)) : null;
  return f && fs.existsSync(f) ? f : null;
};
const cycleFile = (cfg) => (cfg.cycle?.enabled ? mediaPath(cfg.cycle.file || cfg.media?.file) : null);

let cycleLen = null; // length of the cycle media in seconds (for "play once")
function applyMedia(cfg) {
  const m = cfg.media ?? {};
  player.update({ file: mediaPath(m.file), fit: m.fit, fps: cfg.fps ?? 30, speed: m.speed ?? 1 });
  const c = cfg.cycle ?? {};
  const file = cycleFile(cfg);
  cyclePlayer.update({ file, fit: c.fit || m.fit, fps: cfg.fps ?? 30, speed: c.speed ?? 1 });
  cycleLen = null;
  mediaDuration(file).then((d) => { if (cycleFile(store.get()) === file) cycleLen = d; });
}

// Cycle: after `every` seconds of dashboard the cycle media is played fullscreen from its first frame,
// either once (its own length) or for `duration` seconds, with a crossfade in and out.
// Returns the opacity of the fullscreen media (0 = dashboard only).
const cyc = { phase: 'dash', until: null, start: 0, len: 0 };
function cycleAlpha(cfg, t) {
  const c = cfg.cycle;
  const every = Math.max(3, c?.every ?? 60);
  if (!c?.enabled || !cyclePlayer.params || (cfg.mode ?? 'dashboard') === 'media') {
    cyc.phase = 'dash'; cyc.until = t + every; return 0;
  }
  cyc.until ??= t + every;
  if (cyc.phase === 'dash') {
    if (t < cyc.until) return 0;
    cyclePlayer.restart();
    cyc.phase = 'wait'; cyc.start = t;
    return 0;
  }
  if (cyc.phase === 'wait') { // ffmpeg needs a moment until the first frame is there
    if (cyclePlayer.frame) {
      const speed = c.speed ?? 1;
      cyc.len = c.once !== false && cycleLen ? cycleLen / speed : Math.max(1, c.duration ?? 10);
      cyc.phase = 'media'; cyc.start = t;
    } else if (t - cyc.start > 3) { cyc.phase = 'dash'; cyc.until = t + every; }
    return 0;
  }
  const ph = t - cyc.start, len = cyc.len;
  if (ph >= len) { cyc.phase = 'dash'; cyc.until = t + every; return 0; }
  const fade = Math.min(len / 2, Math.max(0, c.fade ?? 0.8));
  if (fade && ph < fade) return ph / fade;
  if (fade && ph > len - fade) return (len - ph) / fade;
  return 1;
}
applyMedia(store.get());
store.on('change', (cfg, prev) => {
  applyMedia(cfg);
  if (display && cfg.brightness !== prev.brightness) display.setBrightness(cfg.brightness ?? 80).catch(() => {});
});

async function shutdown() {
  running = false;
  sensors.stop();
  player.stop();
  cyclePlayer.stop();
  await display?.close().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (previewOnly) {
  await sleep(7000);
  for (let i = 0; i < 40; i++) { renderer.frame(store.get(), sensors, (Date.now() - t0) / 1000, player.frame, { frame: cyclePlayer.frame, alpha: process.argv.includes('--cycle') ? 1 : 0 }); await sleep(50); }
  fs.writeFileSync(path.join(root, 'preview.png'), renderer.canvas.toBuffer('image/png'));
  log('preview.png written');
  await shutdown();
}

startServer({
  root, store, sensors,
  getFrame: () => lastJpeg,
  status: () => ({ connected: !!display, model: display?.info?.model, firmware: display?.info?.version, fps: fpsNow, perf: perfNow, cycle: { phase: cyc.phase, len: cyc.len, mediaLen: cycleLen } }),
  port,
});

// Device connection runs in the background; rendering continues without it (for the editor preview).
let connecting = false;
async function ensureDisplay() {
  if (display || connecting) return;
  connecting = true;
  try {
    const p = await findDisplay();
    if (!p) throw new Error('display not found');
    const d = new OcypusDisplay(p.path);
    const info = await d.open();
    log(`Connected: ${p.path} ${info.model} FW ${info.version} ${info.width}x${info.height}`);
    await d.setBrightness(store.get().brightness ?? 80);
    await d.startLive();
    d.port.on('close', () => { if (display === d) { log('Connection lost'); display = null; } });
    display = d;
  } catch (e) {
    log('Waiting for display:', e.message);
    await sleep(3000);
  } finally {
    connecting = false;
  }
}

let frames = 0, lastStat = Date.now();
let perf = { render: 0, jpeg: 0, send: 0, kb: 0, n: 0 }, perfNow = {};
// Pipeline: while frame N goes over USB (async I/O), frame N+1 is rendered and encoded.
// Pacing uses absolute deadlines, so Windows' coarse timers (~15 ms) do not lower the average frame rate.
let sending = null;
let next = Date.now();
while (running) {
  ensureDisplay();
  const cfg = store.get();
  const start = Date.now();
  const t = (start - t0) / 1000;
  renderer.frame(cfg, sensors, t, player.frame, { frame: cyclePlayer.frame, alpha: cycleAlpha(cfg, t) });
  const tRender = Date.now();
  const jpeg = renderer.jpeg(cfg.maxJpegKb ?? 80, cfg.jpegQuality ?? 85);
  lastJpeg = jpeg;
  const tJpeg = Date.now();
  perf.render += tRender - start; perf.jpeg += tJpeg - tRender; perf.kb += jpeg.length / 1024; perf.n++;
  if (sending) await sending;
  const d = display;
  if (d) {
    const tSend = Date.now();
    sending = d.sendJpeg(jpeg).then(
      () => { perf.send += Date.now() - tSend; },
      async (e) => {
        log('Send error:', e.message);
        if (display === d) display = null;
        await d.close().catch(() => {});
      });
  } else sending = null;
  frames++;
  if (Date.now() - lastStat > 5000) {
    fpsNow = Math.round((frames / ((Date.now() - lastStat) / 1000)) * 10) / 10;
    frames = 0; lastStat = Date.now();
    const r = (v) => Math.round((v / Math.max(1, perf.n)) * 10) / 10;
    perfNow = { render: r(perf.render), jpeg: r(perf.jpeg), send: r(perf.send), kb: r(perf.kb) };
    perf = { render: 0, jpeg: 0, send: 0, kb: 0, n: 0 };
  }
  const budget = 1000 / Math.max(1, cfg.fps ?? 30);
  next += budget;
  const now = Date.now();
  if (next < now - budget) next = now; // fell behind (e.g. after sleep): resync instead of bursting
  if (next > now) await sleep(next - now);
  else await new Promise((r) => setImmediate(r));
}
