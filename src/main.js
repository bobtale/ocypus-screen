// Ocypus-Screen: rendert das Dashboard und schickt es ans Display.
//   node src/main.js            -> Display betreiben
//   node src/main.js --preview  -> nur preview.png schreiben (ohne Display)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findDisplay, OcypusDisplay, sleep } from './device.js';
import { Sensors } from './sensors/index.js';
import { Renderer } from './render/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, process.env.OCYPUS_CONFIG ?? 'config.json');
const previewOnly = process.argv.includes('--preview');
const log = (...a) => console.log(new Date().toLocaleTimeString('de-DE'), ...a);

let config = loadConfig();
function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (e) {
    log('config.json fehlerhaft, behalte alte Einstellungen:', e.message);
    return config ?? { widgets: [] };
  }
}
let reloadTimer;
fs.watch(configPath, () => {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    const prev = config;
    config = loadConfig();
    if (config !== prev) {
      log('config.json neu geladen');
      if (display && config.brightness !== prev.brightness) display.setBrightness(config.brightness ?? 80).catch(() => {});
    }
  }, 150);
});

const sensors = new Sensors(config);
sensors.start();
const renderer = new Renderer(960, 480);
const t0 = Date.now();
let display = null;
let running = true;

async function shutdown() {
  running = false;
  sensors.stop();
  await display?.close().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (previewOnly) {
  await sleep(7000); // Sensoren anlaufen lassen
  const secs = Number(process.argv[process.argv.indexOf('--preview') + 1]) || 0;
  for (let i = 0; i < 40; i++) { renderer.frame(config, sensors, (Date.now() - t0) / 1000 + secs); await sleep(50); }
  fs.writeFileSync(path.join(root, 'preview.png'), renderer.canvas.toBuffer('image/png'));
  log('preview.png geschrieben');
  await shutdown();
}

async function connect() {
  while (running) {
    try {
      const p = await findDisplay();
      if (!p) throw new Error('Display nicht gefunden');
      const d = new OcypusDisplay(p.path);
      const info = await d.open();
      log(`Verbunden: ${p.path} ${info.model} FW ${info.version} ${info.width}x${info.height}`);
      await d.setBrightness(config.brightness ?? 80);
      await d.startLive();
      d.port.on('close', () => { if (display === d) { log('Verbindung verloren'); display = null; } });
      return d;
    } catch (e) {
      log('Verbinde…', e.message);
      await sleep(3000);
    }
  }
}

let frames = 0, lastStat = Date.now();
while (running) {
  if (!display) display = await connect();
  const start = Date.now();
  try {
    renderer.frame(config, sensors, (start - t0) / 1000);
    await display.sendJpeg(renderer.jpeg(config.maxJpegKb ?? 80));
    frames++;
  } catch (e) {
    log('Sendefehler:', e.message);
    await display?.close().catch(() => {});
    display = null;
    await sleep(1000);
    continue;
  }
  if (Date.now() - lastStat > 60_000) {
    log(`${(frames / ((Date.now() - lastStat) / 1000)).toFixed(1)} FPS`);
    frames = 0; lastStat = Date.now();
  }
  const budget = 1000 / (config.fps ?? 20);
  await sleep(Math.max(1, budget - (Date.now() - start)));
}
