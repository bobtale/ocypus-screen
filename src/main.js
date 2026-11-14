// ocypus-screen: renders the dashboard, sends it to the display and serves the editor.
//   node src/main.js               run display + editor (http://localhost:8090)
//   node src/main.js --preview     only write preview.png (no display)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findDisplay, OcypusDisplay, sleep } from './device.js';
import { Sensors } from './sensors/index.js';
import { Renderer } from './render/index.js';
import { MediaPlayer } from './media.js';
import { ConfigStore } from './config.js';
import { startServer } from './server.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, process.env.OCYPUS_CONFIG ?? 'config.json');
if (!fs.existsSync(configPath)) fs.copyFileSync(path.join(root, 'config.default.json'), configPath);
const previewOnly = process.argv.includes('--preview');
const log = (...a) => console.log(new Date().toLocaleTimeString('en-GB'), ...a);

const W = 960, H = 480;
const store = new ConfigStore(configPath);
const sensors = new Sensors(store.get());
sensors.start();
const renderer = new Renderer(W, H);
const player = new MediaPlayer(W, H);
const t0 = Date.now();
let display = null;
let running = true;
let lastJpeg = null;
let fpsNow = 0;

function applyMedia(cfg) {
  const m = cfg.media ?? {};
  const file = m.file ? path.join(root, 'media', path.basename(m.file)) : null;
  player.update({ file: file && fs.existsSync(file) ? file : null, fit: m.fit, fps: cfg.fps ?? 20, speed: m.speed ?? 1 });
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
  await display?.close().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (previewOnly) {
  await sleep(7000);
  for (let i = 0; i < 40; i++) { renderer.frame(store.get(), sensors, (Date.now() - t0) / 1000, player.frame); await sleep(50); }
  fs.writeFileSync(path.join(root, 'preview.png'), renderer.canvas.toBuffer('image/png'));
  log('preview.png written');
  await shutdown();
}

startServer({
  root, store, sensors,
  getFrame: () => lastJpeg,
  status: () => ({ connected: !!display, model: display?.info?.model, firmware: display?.info?.version, fps: fpsNow }),
  port: Number(process.env.OCYPUS_PORT) || 8090,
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
while (running) {
  ensureDisplay();
  const cfg = store.get();
  const start = Date.now();
  renderer.frame(cfg, sensors, (start - t0) / 1000, player.frame);
  lastJpeg = renderer.jpeg(cfg.maxJpegKb ?? 80);
  if (display) {
    try {
      await display.sendJpeg(lastJpeg);
    } catch (e) {
      log('Send error:', e.message);
      const d = display; display = null;
      await d.close().catch(() => {});
    }
  }
  frames++;
  if (Date.now() - lastStat > 5000) {
    fpsNow = Math.round((frames / ((Date.now() - lastStat) / 1000)) * 10) / 10;
    frames = 0; lastStat = Date.now();
  }
  const budget = 1000 / (cfg.fps ?? 20);
  await sleep(Math.max(1, budget - (Date.now() - start)));
}
