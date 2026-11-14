// Plays a video, GIF or image as a looping layer via ffmpeg and presents its frames (raw RGBA) in real time.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import ffmpegPath from 'ffmpeg-static';

export const MEDIA_EXT = /\.(mp4|webm|mkv|mov|avi|gif|webp|png|jpe?g|bmp)$/i;

const RING = 12; // max. buffered frames per player, including the one on screen

export class MediaPlayer {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.key = null;
    this.proc = null;
    this.frameSize = W * H * 4;
    this.gen = 0; // bumped by stop(), so a pending start() or crash restart knows it is outdated
    this.reset();
  }

  reset() {
    this.ring = []; // decoded frames waiting for their time: { i, buf }
    this.cur = null; // frame currently shown
    this.decoded = 0;
    this.rate = 0;
    this.playStart = null;
    this.pending = null; this.fill = 0;
  }

  // Starts (or keeps) playback for the given settings. Restarts ffmpeg only if something changed.
  update({ file, fit = 'cover', fps = 20, speed = 1 } = {}) {
    const key = file ? JSON.stringify({ file, fit, fps, speed }) : null;
    if (key === this.key) return;
    this.stop();
    this.key = key;
    this.params = file ? [file, fit, fps, speed] : null;
    if (!file) return;
    this.start(file, fit, fps, speed);
  }

  // Plays the current media again from its first frame.
  restart() {
    if (!this.params) return;
    const key = this.key;
    this.stop();
    this.key = key;
    this.start(...this.params);
  }

  // ffmpeg decodes as fast as the ring allows (no -re); the getter `frame` presents by wall clock in the output rate.
  async start(file, fit, fps, speed) {
    try {
      const { W, H } = this;
      const gen = this.gen;
      const still = /\.(png|jpe?g|bmp)$/i.test(file);
      const info = still ? null : await probeMedia(file);
      if (gen !== this.gen) return;
      // source rate (fps filter output), capped at the display rate: no duplicated frames
      const rate = still ? 1 : Math.max(1, Math.round(Math.min((info.fps || 30) * speed, fps) * 1000) / 1000);
      const scale = fit === 'contain'
        ? `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black`
        : fit === 'stretch'
          ? `scale=${W}:${H}`
          : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`;
      const vf = [speed !== 1 ? `setpts=PTS/${speed}` : null, scale, `fps=${rate}`].filter(Boolean).join(',');
      const args = [
        '-hide_banner', '-loglevel', 'error',
        ...(still ? ['-loop', '1'] : ['-stream_loop', '-1']),
        '-i', file,
        '-an', '-vf', vf, '-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1',
      ];
      const proc = spawn(ffmpegPath, args, { windowsHide: true });
      this.proc = proc;
      this.rate = rate;
      this.pending = null; this.fill = 0;
      proc.stdout.on('data', (d) => {
        if (this.proc !== proc) return;
        let off = 0;
        while (off < d.length) {
          this.pending ??= Buffer.allocUnsafe(this.frameSize);
          const n = d.copy(this.pending, this.fill, off);
          off += n; this.fill += n;
          if (this.fill < this.frameSize) break;
          // a new buffer per frame on purpose: its identity tells the renderer that the picture changed
          this.ring.push({ i: this.decoded++, buf: this.pending });
          this.pending = null; this.fill = 0;
          this.playStart ??= performance.now(); // the clock starts with the first picture
        }
        if (this.ring.length >= RING) proc.stdout.pause();
      });
      let err = '';
      proc.stderr.on('data', (d) => (err += d));
      proc.on('exit', (code) => {
        if (this.proc !== proc) return;
        this.proc = null;
        if (code) console.log('ffmpeg:', err.trim().split('\n').slice(-2).join(' '));
        // restart after a crash, unless the media was changed in the meantime
        const k = this.key, g = this.gen;
        setTimeout(() => { if (this.key === k && this.gen === g && !this.proc && k) this.start(file, fit, fps, speed); }, 2000);
      });
    } catch (e) {
      console.log('ffmpeg:', e.message);
    }
  }

  // Latest raw RGBA frame that is due by now (null until the first one is decoded).
  get frame() {
    if (this.playStart == null) return null;
    const now = performance.now();
    const target = Math.floor((now - this.playStart) / 1000 * this.rate);
    // take the newest due frame, skipping late ones
    while (this.ring.length && this.ring[0].i <= target) this.cur = this.ring.shift();
    // underrun (decoder stalled): re-anchor the clock instead of fast-forwarding afterwards
    if (!this.ring.length && this.cur && target - this.cur.i > 0.25 * this.rate) this.playStart = now - (this.cur.i / this.rate) * 1000;
    const out = this.proc?.stdout;
    if (out?.isPaused() && this.ring.length < RING) out.resume();
    return this.cur?.buf ?? null;
  }

  stop() {
    const p = this.proc;
    this.gen++;
    this.proc = null;
    this.reset();
    p?.kill();
  }
}

// Length (seconds) and frame rate of a video/GIF, null if unknown. Cached per file + mtime.
const probes = new Map();
function probeMedia(file) {
  let key = file;
  try { key += ':' + fs.statSync(file).mtimeMs; } catch { return Promise.resolve({ duration: null, fps: null }); }
  if (probes.has(key)) return probes.get(key);
  const p = new Promise((resolve) => {
    const proc = spawn(ffmpegPath, ['-hide_banner', '-i', file], { windowsHide: true });
    let err = '';
    proc.stderr.on('data', (d) => (err += d));
    proc.on('exit', () => {
      const m = err.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      const video = err.match(/Video:.*/)?.[0] ?? '';
      const fps = Number((video.match(/(\d+(?:\.\d+)?) fps/) ?? video.match(/(\d+(?:\.\d+)?) tbr/))?.[1]);
      resolve({
        duration: m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null,
        fps: Number.isFinite(fps) && fps > 0 ? fps : null,
      });
    });
  });
  probes.set(key, p);
  return p;
}

// Length of a video/GIF in seconds (null for still images or if unknown).
export function mediaDuration(file) {
  if (!file || /\.(png|jpe?g|bmp)$/i.test(file)) return Promise.resolve(null);
  return probeMedia(file).then((i) => i.duration);
}

// Extracts a small JPEG thumbnail (first frame) for the editor.
export function thumbnail(file) {
  return new Promise((resolve) => {
    const p = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=240:-2', '-f', 'mjpeg', 'pipe:1'], { windowsHide: true });
    const out = [];
    p.stdout.on('data', (d) => out.push(d));
    p.on('exit', () => resolve(Buffer.concat(out)));
  });
}
