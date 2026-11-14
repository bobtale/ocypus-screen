#!/usr/bin/env node
// Writes Claude Code plan usage for the dashboard from known values, e.g. when the status line is not available
// (desktop app). Usage:
//   node scripts/set-usage.js <5h-percent> <5h-reset-ISO> <7d-percent> <7d-reset-ISO> [plan]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [p5, r5, p7, r7, plan] = process.argv.slice(2);
if (p5 == null || !r5) {
  console.error('usage: set-usage.js <5h%> <5h-reset> <7d%> <7d-reset> [plan]');
  process.exit(1);
}
const epoch = (s) => Math.floor(Date.parse(s) / 1000);
const data = {
  ts: Math.floor(Date.now() / 1000),
  source: 'manual',
  model: plan,
  rate_limits: {
    five_hour: { used_percentage: Number(p5), resets_at: epoch(r5) },
    ...(p7 != null && r7 ? { seven_day: { used_percentage: Number(p7), resets_at: epoch(r7) } } : {}),
  },
};
const file = path.join(os.homedir(), '.claude', 'ocypus-usage.json');
fs.writeFileSync(file + '.tmp', JSON.stringify(data));
fs.renameSync(file + '.tmp', file);
console.log(`5h ${p5}% · 7d ${p7 ?? '-'}%`);
