import { createCanvas } from '@napi-rs/canvas';
import { backgrounds } from './backgrounds.js';
import { widgets } from './widgets.js';
import { timeMetrics } from './format.js';

export const DEFAULT_THEME = {
  background: 'aurora',
  base: '#05060f',
  colors: ['#00e5ff', '#7c4dff', '#ff2e88', '#00ffa3'],
  speed: 1,
  accent: '#00e5ff',
  text: '#ffffff',
  dim: 'rgba(255,255,255,0.6)',
  font: 'Bahnschrift',
  radius: 16,
};

export class Renderer {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.canvas = createCanvas(W, H);
    this.g = this.canvas.getContext('2d');
    this.bgState = {};
    this.smoothVals = {};
    this.lastT = 0;
  }

  frame(config, sensors, t) {
    const { g, W, H } = this;
    const theme = { ...DEFAULT_THEME, ...(config.theme ?? {}) };
    const dt = Math.min(0.5, t - this.lastT);
    this.lastT = t;
    const k = 1 - Math.exp(-dt * (config.smoothing ?? 6));
    const smooth = (key, v) => {
      const cur = this.smoothVals[key];
      const next = cur == null ? v : cur + (v - cur) * k;
      this.smoothVals[key] = next;
      return next;
    };
    const m = { ...sensors.metrics, ...timeMetrics() };
    const ctx = { m, hist: sensors.history, t, theme, smooth };

    g.save();
    if (config.rotate === 180) { g.translate(W, H); g.rotate(Math.PI); }
    (backgrounds[theme.background] ?? backgrounds.aurora)(g, W, H, t, theme, this.bgState);
    for (const w of config.widgets ?? []) {
      if (w.hidden) continue;
      const fn = widgets[w.type];
      if (!fn) continue;
      try { g.save(); fn(g, w, ctx); } catch (e) { /* ein kaputtes Widget soll nicht alles stoppen */ } finally { g.restore(); }
    }
    g.restore();
    return this.canvas;
  }

  jpeg(maxKb = 80, quality = 88) {
    let q = quality, buf;
    do {
      buf = this.canvas.toBuffer('image/jpeg', q);
      q -= 6;
    } while (buf.length > maxKb * 1024 && q > 30);
    return buf;
  }
}
