// Catalog of known metrics for the editor (key -> label, unit, typical max).
export const METRICS = {
  'cpu.load': { label: 'CPU load', unit: '%', max: 100 },
  'cpu.temp': { label: 'CPU temperature', unit: '°C', max: 100, needs: 'LHM' },
  'cpu.power': { label: 'CPU power', unit: 'W', max: 150, needs: 'LHM' },
  'cpu.clock': { label: 'CPU clock', unit: 'MHz', max: 5000, needs: 'LHM' },
  'gpu.load': { label: 'GPU load', unit: '%', max: 100 },
  'gpu.temp': { label: 'GPU temperature', unit: '°C', max: 100, needs: 'LHM' },
  'gpu.hotspot': { label: 'GPU hotspot', unit: '°C', max: 110, needs: 'LHM' },
  'gpu.power': { label: 'GPU power', unit: 'W', max: 300, needs: 'LHM' },
  'gpu.clock': { label: 'GPU clock', unit: 'MHz', max: 3000, needs: 'LHM' },
  'gpu.fan': { label: 'GPU fan', unit: 'RPM', max: 3500, needs: 'LHM' },
  'gpu.vram': { label: 'VRAM used', unit: '%', max: 100 },
  'gpu.vram.used': { label: 'VRAM used', unit: 'GB', max: 16 },
  'ram.load': { label: 'RAM used', unit: '%', max: 100 },
  'ram.used': { label: 'RAM used', unit: 'GB', max: 64 },
  'net.down': { label: 'Download', unit: 'MB/s', max: 100 },
  'net.up': { label: 'Upload', unit: 'MB/s', max: 50 },
  'claude.5h': { label: 'Claude 5h window', unit: '%', max: 100 },
  'claude.7d': { label: 'Claude weekly', unit: '%', max: 100 },
  'claude.tokens5h': { label: 'Claude tokens (5h, local)', unit: '', max: 1e7 },
  'claude.tokensToday': { label: 'Claude tokens today (local)', unit: '', max: 1e7 },
  uptime: { label: 'Uptime', unit: 's', max: 1e6 },
};

export const PLACEHOLDERS = [
  '{time}', '{time.s}', '{date}', '{date.full}', '{weekday}', '{seconds}',
  '{cpu.load|0}', '{gpu.load|0}', '{ram.used|1}', '{net.down|1}', '{net.up|1}',
  '{claude.5h|0}', '{claude.5h.reset|countdown}', '{claude.tokens5h|tokens}', '{uptime|duration}',
];
