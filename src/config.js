// Shared config store: loads config.json, saves edits from the editor and picks up manual file edits.
import fs from 'node:fs';
import { EventEmitter } from 'node:events';

export class ConfigStore extends EventEmitter {
  constructor(file) {
    super();
    this.file = file;
    this.data = this.read() ?? { widgets: [] };
    this.lastWrite = '';
    let timer;
    fs.watch(file, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const raw = this.readRaw();
        if (raw == null || raw === this.lastWrite) return; // our own save
        const d = this.parse(raw);
        if (d) { this.set(d, false); console.log('config.json reloaded'); }
      }, 150);
    });
  }

  readRaw() {
    try { return fs.readFileSync(this.file, 'utf8'); } catch { return null; }
  }

  parse(raw) {
    try { return JSON.parse(raw); } catch (e) { console.log('config.json invalid, keeping previous:', e.message); return null; }
  }

  read() {
    const raw = this.readRaw();
    return raw == null ? null : this.parse(raw);
  }

  get() {
    return this.data;
  }

  set(data, persist = true) {
    const prev = this.data;
    this.data = data;
    if (persist) {
      this.lastWrite = JSON.stringify(data, null, 2) + '\n';
      fs.writeFileSync(this.file, this.lastWrite);
    }
    this.emit('change', data, prev);
  }
}
