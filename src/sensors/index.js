// Sammelt alle Messwerte in ein flaches Objekt: metrics['cpu.load'] = 37.2 usw.
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ClaudeUsage } from './claude.js';
import { LibreHardwareMonitor } from './lhm.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export class Sensors {
  constructor(config) {
    this.metrics = {};
    this.history = {}; // key -> Array der letzten Werte (1/s)
    this.historyLen = 180;
    this.prevCpu = os.cpus();
    this.prevNet = null;
    this.lhm = new LibreHardwareMonitor(config?.sources?.lhmUrl);
    this.claude = new ClaudeUsage(config?.sources?.claude);
  }

  start() {
    this.startWinPerf();
    this.tick();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  stop() {
    clearInterval(this.timer);
    this.ps?.kill();
  }

  set(key, v) {
    this.metrics[key] = v;
  }

  startWinPerf() {
    const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'winperf.ps1')], { windowsHide: true });
    this.ps = ps;
    readline.createInterface({ input: ps.stdout }).on('line', (line) => {
      try {
        const d = JSON.parse(line);
        this.set('gpu.name', d.gpuName);
        this.set('gpu.load', d.gpuLoad);
        this.set('gpu.vram.used', d.vramUsed / 2 ** 30);
        this.set('gpu.vram.total', d.vramTotal / 2 ** 30);
        if (d.vramTotal) this.set('gpu.vram', (d.vramUsed / d.vramTotal) * 100);
        if (this.prevNet) {
          const dt = (d.t - this.prevNet.t) / 1000;
          if (dt > 0) {
            this.set('net.down', Math.max(0, (d.netRx - this.prevNet.netRx) / dt / 2 ** 20));
            this.set('net.up', Math.max(0, (d.netTx - this.prevNet.netTx) / dt / 2 ** 20));
          }
        }
        this.prevNet = d;
      } catch {}
    });
    ps.on('exit', () => {
      if (!this.timer) return;
      setTimeout(() => this.startWinPerf(), 5000);
    });
  }

  async tick() {
    // CPU-Last aus os.cpus()-Deltas
    const now = os.cpus();
    let idle = 0, total = 0;
    const cores = now.map((c, i) => {
      const p = this.prevCpu[i].times, t = c.times;
      const ci = t.idle - p.idle;
      const ct = t.user + t.nice + t.sys + t.irq + t.idle - (p.user + p.nice + p.sys + p.irq + p.idle);
      idle += ci; total += ct;
      return ct > 0 ? 100 * (1 - ci / ct) : 0;
    });
    this.prevCpu = now;
    if (total > 0) this.set('cpu.load', 100 * (1 - idle / total));
    this.set('cpu.cores', cores);
    this.set('cpu.name', now[0]?.model?.trim());
    this.set('cpu.mhz', now[0]?.speed);

    const tm = os.totalmem(), fm = os.freemem();
    this.set('ram.used', (tm - fm) / 2 ** 30);
    this.set('ram.total', tm / 2 ** 30);
    this.set('ram.load', ((tm - fm) / tm) * 100);
    this.set('uptime', os.uptime());
    this.set('host', os.hostname());

    // optionale Quellen
    Object.assign(this.metrics, await this.lhm.read());
    Object.assign(this.metrics, await this.claude.read());

    for (const [k, v] of Object.entries(this.metrics)) {
      if (typeof v !== 'number') continue;
      const h = (this.history[k] ??= []);
      h.push(v);
      if (h.length > this.historyLen) h.shift();
    }
  }
}
