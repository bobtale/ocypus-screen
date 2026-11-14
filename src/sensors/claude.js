// Claude-Code-Kontingent.
// 1) Offizielle Werte: scripts/statusline.js (als Claude-Code-Statusline eingetragen) schreibt
//    ~/.claude/ocypus-usage.json mit rate_limits.five_hour / seven_day (Prozent + Reset-Zeitpunkt).
// 2) Lokal: Token-Summe der letzten 5 h aus den Session-Logs unter ~/.claude/projects.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const home = os.homedir();
export const USAGE_FILE = path.join(home, '.claude', 'ocypus-usage.json');

export class ClaudeUsage {
  constructor(opts = {}) {
    this.projectsDir = opts.projectsDir ?? path.join(home, '.claude', 'projects');
    this.scanEveryMs = (opts.scanEverySec ?? 60) * 1000;
    this.lastScan = 0;
    this.local = {};
  }

  async read() {
    const out = {};
    try {
      const u = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8'));
      const rl = u.rate_limits ?? {};
      const nowS = Date.now() / 1000;
      for (const [k, key] of [['five_hour', '5h'], ['seven_day', '7d']]) {
        const w = rl[k];
        if (!w) continue;
        const reset = typeof w.resets_at === 'string' ? Date.parse(w.resets_at) / 1000 : w.resets_at;
        // nach dem Reset ist der alte Wert hinfällig
        out[`claude.${key}`] = reset && reset < nowS ? 0 : w.used_percentage;
        out[`claude.${key}.reset`] = reset && reset > nowS ? reset : null;
      }
      if (u.model) out['claude.model'] = u.model;
      out['claude.updated'] = u.ts;
      if (u.ts) out['claude.age'] = Math.max(0, Date.now() / 1000 - u.ts);
    } catch {}

    if (Date.now() - this.lastScan > this.scanEveryMs) {
      this.lastScan = Date.now();
      this.scan().catch(() => {});
    }
    return { ...this.local, ...out };
  }

  async scan() {
    const since = Date.now() - 5 * 3600_000;
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    let t5 = 0, out5 = 0, today = 0, msgs5 = 0;
    const seen = new Set();
    const files = [];
    const walk = async (dir) => {
      for (const e of await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) await walk(p);
        else if (e.name.endsWith('.jsonl')) files.push(p);
      }
    };
    await walk(this.projectsDir);
    for (const f of files) {
      const st = await fsp.stat(f).catch(() => null);
      if (!st || st.mtimeMs < Math.min(since, dayStart.getTime())) continue;
      const text = await fsp.readFile(f, 'utf8').catch(() => '');
      for (const line of text.split('\n')) {
        if (!line.includes('"usage"')) continue;
        let j;
        try { j = JSON.parse(line); } catch { continue; }
        const u = j.message?.usage, ts = Date.parse(j.timestamp);
        if (!u || !ts) continue;
        const id = j.message?.id ?? j.uuid;
        if (seen.has(id)) continue;
        seen.add(id);
        const n = (u.input_tokens ?? 0) + (u.output_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
        if (ts >= dayStart.getTime()) today += n;
        if (ts >= since) { t5 += n; out5 += u.output_tokens ?? 0; msgs5++; }
      }
    }
    this.local = {
      'claude.tokens5h': t5,
      'claude.output5h': out5,
      'claude.msgs5h': msgs5,
      'claude.tokensToday': today,
    };
  }
}
