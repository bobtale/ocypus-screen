#!/usr/bin/env node
// Claude-Code-Statusline: speichert die Kontingent-Daten für das Display und gibt eine kurze Zeile aus.
// Eintrag in ~/.claude/settings.json:
//   "statusLine": { "type": "command", "command": "node <path-to>/ocypus-screen/scripts/statusline.js" }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
  let j = {};
  try { j = JSON.parse(input); } catch {}
  const file = path.join(os.homedir(), '.claude', 'ocypus-usage.json');
  const data = {
    ts: Math.floor(Date.now() / 1000),
    model: j.model?.display_name,
    rate_limits: j.rate_limits,
    context_used: j.context_window?.used_percentage,
  };
  // nur überschreiben, wenn Kontingent-Daten mitkommen
  if (j.rate_limits) {
    try { fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); } catch {}
  }
  const rl = j.rate_limits ?? {};
  const parts = [data.model ?? 'Claude'];
  if (rl.five_hour) parts.push(`5h ${Math.round(rl.five_hour.used_percentage)}%`);
  if (rl.seven_day) parts.push(`7d ${Math.round(rl.seven_day.used_percentage)}%`);
  if (data.context_used != null) parts.push(`ctx ${Math.round(data.context_used)}%`);
  process.stdout.write(parts.join(' · '));
});
