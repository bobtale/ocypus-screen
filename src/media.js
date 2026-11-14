// Plays a video, GIF or image as a looping layer via ffmpeg and keeps the latest frame (raw RGBA).
import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';

export const MEDIA_EXT = /\.(mp4|webm|mkv|mov|avi|gif|webp|png|jpe?g|bmp)$/i;

export class MediaPlayer {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.key = null;
    this.frame = null;
    this.proc = null;
    this.frameSize = W * H * 4;
  }

  // Starts (or keeps) playback for the given settings. Restarts ffmpeg only if something changed.
  update({ file, fit = 'cover', fps = 20, speed = 1 } = {}) {
    const key = file ? JSON.stringify({ file, fit, fps, speed }) : null;
    if (key === this.key) return;
    this.stop();
    this.key = key;
    if (!file) return;
    this.start(file, fit, fps, speed);
  }

  start(file, fit, fps, speed) {
    const { W, H } = this;
    const still = /\.(png|jpe?g|bmp)$/i.test(file);
    const scale = fit === 'contain'
      ? `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black`
      : fit === 'stretch'
        ? `scale=${W}:${H}`
        : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`;
    const vf = [speed !== 1 ? `setpts=PTS/${speed}` : null, scale, `fps=${fps}`].filter(Boolean).join(',');
    const args = [
      '-hide_banner', '-loglevel', 'error',
      ...(still ? ['-loop', '1'] : ['-stream_loop', '-1']),
      '-re', '-i', file,
      '-an', '-vf', vf, '-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1',
    ];
    const proc = spawn(ffmpegPath, args, { windowsHide: true });
    this.proc = proc;
    let chunks = [], len = 0;
    proc.stdout.on('data', (d) => {
      chunks.push(d); len += d.length;
      while (len >= this.frameSize) {
        const all = Buffer.concat(chunks);
        this.frame = all.subarray(0, this.frameSize);
        const rest = all.subarray(this.frameSize);
        chunks = rest.length ? [rest] : []; len = rest.length;
      }
    });
    let err = '';
    proc.stderr.on('data', (d) => (err += d));
    proc.on('exit', (code) => {
      if (this.proc !== proc) return;
      this.proc = null;
      if (code) console.log('ffmpeg:', err.trim().split('\n').slice(-2).join(' '));
      // restart after a crash, unless the media was changed in the meantime
      const k = this.key;
      setTimeout(() => { if (this.key === k && !this.proc && k) this.start(file, fit, fps, speed); }, 2000);
    });
  }

  stop() {
    const p = this.proc;
    this.proc = null;
    this.frame = null;
    p?.kill();
  }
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
