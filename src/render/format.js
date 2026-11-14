// Formatierung von Werten und Text-Vorlagen wie "{cpu.load|0}%" oder "{time}".
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const pad = (n) => String(n).padStart(2, '0');

export function timeMetrics(d = new Date()) {
  return {
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    'time.s': `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    seconds: pad(d.getSeconds()),
    date: `${WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`,
    'date.full': `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`,
    weekday: WD[d.getDay()],
  };
}

export function fmtNum(v, decimals = 0) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (typeof v !== 'number') return String(v);
  return v.toFixed(decimals).replace('.', ',');
}

export function fmtTokens(v) {
  if (v == null) return '—';
  if (v >= 1e9) return fmtNum(v / 1e9, 1) + ' Mrd';
  if (v >= 1e6) return fmtNum(v / 1e6, 1) + ' M';
  if (v >= 1e3) return fmtNum(v / 1e3, 0) + ' k';
  return String(v);
}

export function fmtCountdown(epochS) {
  if (!epochS) return '—';
  let s = Math.max(0, Math.round(epochS - Date.now() / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${pad(m)}m`;
  return `${m}m`;
}

export function fmtDuration(sec) {
  return fmtCountdown(Date.now() / 1000 + sec);
}

const formatters = {
  tokens: fmtTokens,
  countdown: fmtCountdown,
  duration: fmtDuration,
};

// {key}  {key|1} (Nachkommastellen)  {key|tokens} {key|countdown}
export function template(str, m) {
  return String(str).replace(/\{([^}|]+)(?:\|([^}]+))?\}/g, (_, key, f) => {
    const v = m[key.trim()];
    if (f && formatters[f]) return formatters[f](v);
    if (typeof v === 'number') return fmtNum(v, f ? Number(f) : 0);
    return v ?? '—';
  });
}
