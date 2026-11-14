import { createCanvas, ImageData } from '@napi-rs/canvas';
import { backgrounds, overlays } from './backgrounds.js';
import { widgets } from './widgets.js';
import { timeMetrics } from './format.js';
import { resolveTheme } from './themes.js';

export class Renderer {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.canvas = createCanvas(W, H);
    this.g = this.canvas.getContext('2d');
    this.bgState = {};
    this.smoothVals = {};
    this.lastT = 0;
    this.layers = {};
    this.jpegQ = null; this.jpegBase = null; this.jpegCalm = 0;
  }

  // Offscreen canvas holding a raw RGBA media frame; only rewritten when a new frame arrives.
  layer(name, frame) {
    const l = (this.layers[name] ??= { canvas: createCanvas(this.W, this.H), last: null });
    if (frame !== l.last) {
      l.canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(frame.buffer, frame.byteOffset, frame.length), this.W, this.H), 0, 0);
      l.last = frame;
    }
    return l.canvas;
  }

  // mediaFrame: raw RGBA buffer (W*H*4) of the current video frame, or null
  // overlay: { frame, alpha } fullscreen media faded in on top of everything (cycle)
  frame(config, sensors, t, mediaFrame = null, overlay = null) {
    const { g, W, H } = this;
    const theme = resolveTheme(config.theme);
    const media = config.media ?? {};
    const mode = config.mode ?? 'dashboard';
    const dt = Math.min(0.5, t - this.lastT);
    this.lastT = t;
    const k = 1 - Math.exp(-dt * (config.smoothing ?? 6));
    const smooth = (key, v) => {
      const cur = this.smoothVals[key];
      const next = cur == null || !Number.isFinite(cur) ? v : cur + (v - cur) * k;
      this.smoothVals[key] = next;
      return next;
    };
    const m = { ...sensors.metrics, ...timeMetrics() };
    const ctx = { m, hist: sensors.history, t, theme, smooth };

    g.save();
    if (config.rotate === 180) { g.translate(W, H); g.rotate(Math.PI); }

    if (mediaFrame && media.file) {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H); // transparent GIF pixels stay black
      g.drawImage(this.layer('bg', mediaFrame), 0, 0);
      const dim = mode === 'media' ? (media.dimFull ?? 0) : (media.dim ?? 0.35);
      if (dim > 0) { g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect(0, 0, W, H); }
      const fx = overlays[media.effect];
      if (fx) fx(g, W, H, t, theme, this.bgState, true);
    } else {
      (backgrounds[theme.background] ?? backgrounds.embers)(g, W, H, t, theme, this.bgState);
    }

    if (mode !== 'media') {
      for (const w of config.widgets ?? []) {
        if (w.hidden) continue;
        const fn = widgets[w.type];
        if (!fn) continue;
        try { g.save(); fn(g, w, ctx); } catch { /* one broken widget must not stop the rest */ } finally { g.restore(); }
      }
    }
    if (overlay?.frame && overlay.alpha > 0) {
      g.globalAlpha = Math.min(1, overlay.alpha);
      g.drawImage(this.layer('over', overlay.frame), 0, 0);
      g.globalAlpha = 1;
    }
    g.restore();
    return this.canvas;
  }

  // Adaptive quality: usually one encode per frame. A frame over maxKb is re-encoded lower and never returned too big
  // (unless quality 30 is reached); the quality backs off near the limit and slowly climbs back to `quality`.
  jpeg(maxKb = 80, quality = 88) {
    const limit = maxKb * 1024;
    if (quality !== this.jpegBase) { this.jpegBase = this.jpegQ = quality; this.jpegCalm = 0; }
    let q = this.jpegQ;
    let buf = this.canvas.toBuffer('image/jpeg', q);
    while (buf.length > limit && q > 30) {
      q = Math.max(30, q - 6);
      buf = this.canvas.toBuffer('image/jpeg', q);
    }
    this.jpegQ = q;
    if (buf.length > limit * 0.95) { this.jpegQ = Math.max(30, q - 2); this.jpegCalm = 0; }
    else if (buf.length < limit * 0.8 && this.jpegQ < this.jpegBase) {
      if (++this.jpegCalm >= 30) { this.jpegQ++; this.jpegCalm = 0; }
    } else this.jpegCalm = 0;
    return buf;
  }
}
