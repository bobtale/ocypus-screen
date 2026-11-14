// Verbindet, liest Geräteinfo und zeigt 5 s lang ein Testbild.
import { createCanvas } from '@napi-rs/canvas';
import { findDisplay, OcypusDisplay, sleep } from '../src/device.js';

const p = await findDisplay();
if (!p) throw new Error('Display nicht gefunden');
console.log('Port:', p.path);
const d = new OcypusDisplay(p.path);
const info = await d.open();
console.log('Info:', JSON.stringify(info));

const W = info.width || 960, H = info.height || 480;
const c = createCanvas(W, H), g = c.getContext('2d');
await d.startLive();
const t0 = Date.now();
let frames = 0;
while (Date.now() - t0 < 5000) {
  const t = (Date.now() - t0) / 1000;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, `hsl(${(t * 60) % 360},80%,40%)`);
  grad.addColorStop(1, `hsl(${(t * 60 + 120) % 360},80%,20%)`);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.font = 'bold 72px sans-serif'; g.textAlign = 'center';
  g.fillText('Hallo von Claude', W / 2, H / 2);
  g.font = '32px sans-serif'; g.fillText(`${W}×${H}  Frame ${frames}`, W / 2, H / 2 + 60);
  await d.sendJpeg(c.toBuffer('image/jpeg', 85));
  frames++;
  await sleep(33);
}
console.log('FPS ~', (frames / 5).toFixed(1));
await d.close();
