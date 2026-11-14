// Widgets. Jedes bekommt (g, w, ctx) mit w = Widget-Konfiguration,
// ctx = { m: Messwerte, hist: Verlauf, t: Sekunden, theme, smooth(key, value) }.
import { createCanvas } from '@napi-rs/canvas';
import { rgba, hexToRgb } from './backgrounds.js';
import { fmtNum, fmtCountdown, fmtTokens, template } from './format.js';

const TAU = Math.PI * 2;

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function panel(g, w, theme) {
  if (w.panel === false || theme.panel === false) return;
  roundRect(g, w.x, w.y, w.w, w.h, theme.radius ?? 16);
  g.fillStyle = theme.panelFill ?? 'rgba(10,12,24,0.45)';
  g.fill();
  g.strokeStyle = theme.panelStroke ?? 'rgba(255,255,255,0.10)';
  g.lineWidth = 1.5;
  g.stroke();
}

const font = (theme, size, weight = '') => `${weight} ${size}px "${theme.font}", "Segoe UI", sans-serif`.trim();

function colorFor(w, v, theme) {
  if (w.crit != null && v >= w.crit) return theme.crit ?? '#ff3d5a';
  if (w.warn != null && v >= w.warn) return theme.warn ?? '#ffb020';
  return w.color || theme.accent;
}

function label(g, text, x, y, theme, size = 18, align = 'left') {
  g.fillStyle = theme.dim ?? 'rgba(255,255,255,0.6)';
  g.font = font(theme, size, '600');
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(String(text).toUpperCase(), x, y);
}

function ring(g, w, { m, t, theme, smooth }) {
  panel(g, w, theme);
  const raw = m[w.value];
  const v = smooth(w.value, raw ?? 0);
  const max = w.max ?? 100;
  const frac = Math.max(0, Math.min(1, v / max));
  const r = Math.min(w.w - 60, w.h - 76) / 2 - 8;
  const cx = w.x + w.w / 2, cy = w.y + 40 + r + 8;
  const thick = w.thickness ?? 14;
  const start = Math.PI * 0.75, span = Math.PI * 1.5;
  const col = colorFor(w, v, theme);

  label(g, w.label ?? '', w.x + 18, w.y + 30, theme);

  g.lineCap = 'round';
  g.lineWidth = thick;
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.beginPath(); g.arc(cx, cy, r, start, start + span); g.stroke();

  // Skalenstriche
  g.lineWidth = 2;
  for (let i = 0; i <= 20; i++) {
    const a = start + (span * i) / 20;
    const r1 = r + thick / 2 + 5, r2 = r1 + (i % 5 === 0 ? 8 : 4);
    g.strokeStyle = i / 20 <= frac ? rgba(col, 0.9) : 'rgba(255,255,255,0.15)';
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
  }

  if (raw != null) {
    const grad = g.createLinearGradient(cx - r, cy, cx + r, cy);
    grad.addColorStop(0, rgba(w.color2 || theme.accent2 || col, 0.9));
    grad.addColorStop(1, col);
    g.save();
    g.shadowColor = col;
    g.shadowBlur = 18;
    g.lineWidth = thick;
    g.strokeStyle = grad;
    g.beginPath(); g.arc(cx, cy, r, start, start + span * Math.max(0.001, frac)); g.stroke();
    g.restore();
    // pulsierender Punkt an der Spitze
    const a = start + span * frac;
    const pr = thick / 2 + 2 + Math.sin(t * 4) * 1.5;
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, pr * 0.55, 0, TAU); g.fill();
  }

  centerValue(g, raw, v, w, cx, cy, w.valueSize ?? Math.round(r * 0.62), theme);
  if (w.sub) subValue(g, w, m, cx, w.y + w.h - 20, theme);
  g.textBaseline = 'alphabetic';
}

// Draws the value in the middle of a gauge. unitStyle:
//   'inline' number + unit on one baseline, centred together
//   'super'  number centred, small unit raised at its top right
//   'below'  number centred, unit small underneath
//   'none'   number only
function centerValue(g, raw, v, w, cx, cy, big, theme, unitStyle = 'inline') {
  const numTxt = raw == null ? '—' : fmtNum(v, w.decimals ?? 0);
  const unitTxt = raw == null || unitStyle === 'none' ? '' : (w.unit ?? '').trim();
  const dim = theme.dim ?? 'rgba(255,255,255,0.6)';
  g.textBaseline = 'alphabetic';
  g.font = font(theme, big, '700');
  const nw = g.measureText(numTxt).width;
  const cap = big * 0.7; // approximate cap height of the digits
  let base = cy + cap / 2;
  if (unitStyle === 'below' && unitTxt) base -= big * 0.14;

  if (unitStyle === 'inline' || !unitTxt) {
    const small = Math.round(big * 0.45);
    g.font = font(theme, small, '700');
    const uw = unitTxt ? g.measureText(unitTxt).width + 3 : 0;
    const x0 = cx - (nw + uw) / 2;
    g.textAlign = 'left';
    g.font = font(theme, big, '700');
    g.fillStyle = theme.text ?? '#fff';
    g.fillText(numTxt, x0, base);
    if (unitTxt) {
      g.font = font(theme, small, '700');
      g.fillStyle = dim;
      g.fillText(unitTxt, x0 + nw + 3, base);
    }
  } else {
    g.textAlign = 'center';
    g.fillStyle = theme.text ?? '#fff';
    g.fillText(numTxt, cx, base);
    g.fillStyle = dim;
    if (unitStyle === 'super') {
      const small = Math.round(big * 0.34);
      g.font = font(theme, small, '700');
      g.textAlign = 'left';
      g.fillText(unitTxt, cx + nw / 2 + 2, base - cap + small * 0.7);
    } else {
      const small = Math.round(big * 0.26);
      g.font = font(theme, small, '600');
      g.fillText(unitTxt, cx, base + small * 1.35);
    }
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
}

function subValue(g, w, m, cx, y, theme) {
  const sv = m[w.sub];
  g.font = font(theme, 22, '700');
  g.fillStyle = sv == null ? 'rgba(255,255,255,0.35)' : colorFor({ warn: w.subWarn, crit: w.subCrit, color: theme.text ?? '#fff' }, sv, theme);
  g.fillText(sv == null ? (w.subEmpty ?? '') : fmtNum(sv, w.subDecimals ?? 0) + (w.subUnit ?? ''), cx, y);
}

// cached offscreen layers, keyed by geometry and colour
const sprites = new Map();
function sprite(key, size, draw) {
  let c = sprites.get(key);
  if (!c) {
    if (sprites.size > 48) sprites.clear();
    c = createCanvas(size, size);
    draw(c.getContext('2d'), size / 2);
    sprites.set(key, c);
  }
  return c;
}

const HEX = /^#[0-9a-f]{6}$/i;
function mix(a, b, f) {
  if (!HEX.test(a) || !HEX.test(b)) return b;
  const ca = hexToRgb(a), cb = hexToRgb(b);
  const [r, gr, bl] = ca.map((x, i) => Math.round(x + (cb[i] - x) * f));
  return `rgb(${r},${gr},${bl})`;
}

// one stroked arc per segment, starting at 12 o'clock, clockwise
function segments(c, o, rs, n, style) {
  const gap = Math.min(3 / rs, TAU / n / 2);
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + (TAU * i) / n;
    c.strokeStyle = style(i);
    c.beginPath(); c.arc(o, o, rs, a0 + gap / 2, a0 + TAU / n - gap / 2); c.stroke();
  }
}

// animation phase per widget, so speed changes never make the phase jump
const reactorState = new Map();

function reactor(g, w, { m, t, theme, smooth }) {
  panel(g, w, theme);
  const raw = m[w.value];
  const v = smooth(w.value, raw ?? 0);
  const max = w.max ?? 100;
  // 0/0 would turn the phase accumulators into NaN for good
  const frac = Number.isFinite(v / max) ? Math.max(0, Math.min(1, v / max)) : 0;
  const col = colorFor(w, v, theme);
  const col2 = w.color2 || theme.accent2 || col;

  const top = w.y + 38, bottom = w.y + w.h - (w.sub ? 34 : 10);
  const R = Math.max(20, Math.floor(Math.min(w.w / 2 - 16, (bottom - top) / 2)));
  const cx = Math.round(w.x + w.w / 2), cy = Math.round((top + bottom) / 2);
  const thick = Math.min(w.thickness ?? 12, Math.floor(R * 0.3)), pad = 18, S = 2 * (R + pad);
  const rs = R - thick / 2, N = 36;

  const key = w.id ?? `${w.x},${w.y}`;
  let st = reactorState.get(key);
  if (!st) reactorState.set(key, (st = { t, spin: 0, pulse: 0 }));
  const dt = Math.max(0, Math.min(0.5, t - st.t));
  st.t = t;
  st.spin += dt * (0.25 + 0.9 * frac);
  st.pulse += dt * TAU * (0.4 + 1.6 * frac);
  const pulse = 0.5 + 0.5 * Math.sin(st.pulse);
  const I = raw == null ? 0.15 : 0.35 + 0.65 * frac;

  label(g, w.label ?? '', w.x + 18, w.y + 30, theme);

  const layer = (sp, a, alpha = 1, op = null, k = 1) => {
    g.save();
    g.translate(cx, cy);
    if (a) g.rotate(a);
    if (k !== 1) g.scale(k, k);
    g.globalAlpha = alpha;
    if (op) g.globalCompositeOperation = op;
    g.drawImage(sp, -S / 2, -S / 2);
    g.restore();
    g.globalAlpha = 1;
  };

  const base = sprite(`base|${R}|${thick}|${col}`, S, (c, o) => {
    const halo = c.createRadialGradient(o, o, R, o, o, R + pad);
    halo.addColorStop(0, rgba(col, 0.16)); halo.addColorStop(1, rgba(col, 0));
    c.fillStyle = halo;
    c.beginPath(); c.arc(o, o, R + pad, 0, TAU); c.arc(o, o, R, 0, TAU, true); c.fill();
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,0.12)';
    c.beginPath(); c.arc(o, o, R + 4, 0, TAU); c.stroke();
    c.lineCap = 'butt'; c.lineWidth = thick;
    segments(c, o, rs, N, () => 'rgba(255,255,255,0.07)');
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.beginPath(); c.arc(o, o, Math.max(1, R - thick - 3), 0, TAU); c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath(); c.arc(o, o, R * 0.44, 0, TAU); c.fill();
  });
  g.drawImage(base, cx - S / 2, cy - S / 2);

  const rays = sprite(`rays|${R}|${col}`, S, (c, o) => {
    const grad = c.createRadialGradient(o, o, R * 0.5, o, o, R * 0.95);
    grad.addColorStop(0, rgba(col, 0.55)); grad.addColorStop(1, rgba(col, 0));
    c.fillStyle = grad;
    const half = (2 * Math.PI) / 180;
    for (let i = 0; i < 12; i++) {
      const a = (TAU * i) / 12;
      c.beginPath(); c.arc(o, o, R * 0.95, a - half, a + half); c.arc(o, o, R * 0.5, a + half, a - half, true); c.closePath(); c.fill();
    }
  });
  layer(rays, st.spin * 0.3, 0.12 + 0.35 * I * pulse, 'lighter');

  const coils = sprite(`coils|${R}|${col}`, S, (c, o) => {
    const ri = R * 0.58, ro = R * 0.74, deg = Math.PI / 180;
    c.fillStyle = rgba(col, 0.2);
    c.strokeStyle = rgba(col, 0.6);
    c.lineWidth = 1.5;
    for (let i = 0; i < 10; i++) {
      const a0 = i * 36 * deg, a1 = a0 + 24 * deg;
      c.beginPath();
      c.moveTo(o + Math.cos(a0) * ri, o + Math.sin(a0) * ri);
      c.lineTo(o + Math.cos(a0) * ro, o + Math.sin(a0) * ro);
      c.lineTo(o + Math.cos(a1) * ro, o + Math.sin(a1) * ro);
      c.lineTo(o + Math.cos(a1) * ri, o + Math.sin(a1) * ri);
      c.closePath(); c.fill(); c.stroke();
    }
  });
  layer(coils, -st.spin * 1.6, 0.6 + 0.4 * I);

  const ticks = sprite(`ticks|${R}|${thick}|${col}`, S, (c, o) => {
    const r1 = Math.max(8, R - thick - 8);
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.5;
    for (let i = 0; i < 72; i++) {
      const a = (TAU * i) / 72, r2 = r1 - (i % 6 === 0 ? 7 : 3);
      c.beginPath(); c.moveTo(o + Math.cos(a) * r1, o + Math.sin(a) * r1); c.lineTo(o + Math.cos(a) * r2, o + Math.sin(a) * r2); c.stroke();
    }
    c.strokeStyle = rgba(col, 0.5);
    c.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a = (TAU * i) / 3;
      c.beginPath(); c.arc(o, o, Math.max(1, R - thick - 15), a, a + (40 * Math.PI) / 180); c.stroke();
    }
  });
  layer(ticks, st.spin);

  if (raw != null && frac > 0.001) {
    const lit = sprite(`lit|${R}|${thick}|${col}|${col2}`, S, (c, o) => {
      c.lineCap = 'butt';
      c.save();
      c.shadowColor = col; c.shadowBlur = 14;
      c.lineWidth = thick;
      segments(c, o, rs, N, (i) => mix(col2, col, i / (N - 1)));
      c.restore();
      c.lineWidth = thick * 0.3;
      segments(c, o, rs, N, () => 'rgba(255,255,255,0.35)');
    });
    const end = -Math.PI / 2 + frac * TAU;
    g.save();
    g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R + pad, -Math.PI / 2, end); g.closePath(); g.clip();
    g.globalCompositeOperation = 'lighter';
    g.drawImage(lit, cx - S / 2, cy - S / 2);
    g.restore();
    // spark at the tip
    const sx = cx + Math.cos(end) * rs, sy = cy + Math.sin(end) * rs;
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.arc(sx, sy, thick * 0.9, 0, TAU); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(sx, sy, thick * 0.35 * (0.8 + 0.2 * pulse), 0, TAU); g.fill();
  }

  const core = sprite(`core|${R}|${col}`, S, (c, o) => {
    const bloom = c.createRadialGradient(o, o, 0, o, o, R * 0.8);
    bloom.addColorStop(0.42 / 0.8, rgba(col, 0)); bloom.addColorStop(0.5 / 0.8, rgba(col, 0.45)); bloom.addColorStop(1, rgba(col, 0));
    c.fillStyle = bloom;
    c.beginPath(); c.arc(o, o, R * 0.8, 0, TAU); c.fill();
    const grad = c.createLinearGradient(o - R * 0.5, o - R * 0.5, o + R * 0.5, o + R * 0.5);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, col);
    c.shadowColor = col; c.shadowBlur = 20;
    c.strokeStyle = grad;
    c.lineWidth = R * 0.06;
    c.beginPath(); c.arc(o, o, R * 0.5, 0, TAU); c.stroke();
  });
  layer(core, 0, Math.min(1, I * (0.75 + 0.25 * pulse)), 'lighter', 0.94 + 0.08 * pulse * I);

  centerValue(g, raw, v, w, cx, cy, w.valueSize ?? Math.round(R * 0.44), theme, w.unitStyle ?? 'none');
  if (w.sub) subValue(g, w, m, cx, w.y + w.h - 20, theme);
  g.textBaseline = 'alphabetic';
}

function bar(g, w, { m, theme, smooth }) {
  panel(g, w, theme);
  const raw = m[w.value];
  const v = smooth(w.value, raw ?? 0);
  const max = w.max ?? 100;
  const frac = Math.max(0, Math.min(1, v / max));
  const pad = 18;
  label(g, w.label ?? '', w.x + pad, w.y + 30, theme);
  g.font = font(theme, 22, '700');
  g.fillStyle = theme.text ?? '#fff';
  g.textAlign = 'right';
  g.fillText(raw == null ? '—' : template(w.text ?? `{${w.value}|${w.decimals ?? 0}}${w.unit ?? ''}`, m), w.x + w.w - pad, w.y + 31);
  const bx = w.x + pad, by = w.y + w.h - pad - 12, bw = w.w - pad * 2, bh = 12;
  roundRect(g, bx, by, bw, bh, bh / 2);
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.fill();
  if (raw != null && frac > 0) {
    const col = colorFor(w, v, theme);
    g.save();
    g.shadowColor = col; g.shadowBlur = 12;
    roundRect(g, bx, by, Math.max(bh, bw * frac), bh, bh / 2);
    const grad = g.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, rgba(w.color2 || theme.accent2 || col, 0.85));
    grad.addColorStop(1, col);
    g.fillStyle = grad;
    g.fill();
    g.restore();
  }
}

function graph(g, w, { hist, theme }) {
  panel(g, w, theme);
  const pad = 16;
  label(g, w.label ?? '', w.x + pad + 2, w.y + 28, theme);
  const gx = w.x + pad, gy = w.y + 42, gw = w.w - pad * 2, gh = w.h - 42 - pad;
  const n = w.points ?? 60;
  const max = w.max ?? 100;
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  g.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    g.beginPath(); g.moveTo(gx, gy + (gh * i) / 4); g.lineTo(gx + gw, gy + (gh * i) / 4); g.stroke();
  }
  let lx = gx + gw;
  for (const [si, s] of (w.series ?? []).entries()) {
    const h = (hist[s.value] ?? []).slice(-n);
    const col = s.color || theme.palette?.[si] || theme.accent;
    if (h.length > 1) {
      const pts = h.map((v, i) => [gx + gw * (i + (n - h.length)) / (n - 1), gy + gh - (gh * Math.min(v, max)) / max]);
      g.beginPath();
      g.moveTo(pts[0][0], gy + gh);
      for (const [x, y] of pts) g.lineTo(x, y);
      g.lineTo(pts.at(-1)[0], gy + gh);
      g.closePath();
      const fill = g.createLinearGradient(0, gy, 0, gy + gh);
      fill.addColorStop(0, rgba(col, 0.35));
      fill.addColorStop(1, rgba(col, 0));
      g.fillStyle = fill;
      g.fill();
      g.save();
      g.shadowColor = col; g.shadowBlur = 10;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.strokeStyle = col; g.lineWidth = 2.5; g.stroke();
      g.restore();
    }
    // legend top right, values only with legendValues
    g.font = font(theme, 16, '700');
    g.textAlign = 'right';
    const name = s.label ?? s.value;
    const txt = w.legendValues ? `${name} ${fmtNum(h.at(-1), 0)}${s.unit ?? ''}` : name;
    g.fillStyle = col;
    g.fillText(txt, lx, w.y + 28);
    lx -= g.measureText(txt).width + 18;
  }
}

function text(g, w, { m, theme }) {
  if (w.panel) panel(g, w, theme);
  g.font = font(theme, w.size ?? 24, w.weight ?? '600');
  g.fillStyle = w.color ?? theme.text ?? '#fff';
  g.textAlign = w.align ?? 'left';
  g.textBaseline = 'middle';
  const x = w.align === 'center' ? w.x + w.w / 2 : w.align === 'right' ? w.x + w.w : w.x;
  if (w.glow) { g.save(); g.shadowColor = w.color ?? theme.accent; g.shadowBlur = w.glow; }
  g.fillText(template(w.text ?? '', m), x, w.y + (w.h ?? w.size ?? 24) / 2);
  if (w.glow) g.restore();
  g.textBaseline = 'alphabetic';
}

function stat(g, w, { m, theme }) {
  panel(g, w, theme);
  label(g, w.label ?? '', w.x + 16, w.y + 28, theme, 16);
  g.font = font(theme, w.size ?? 30, '700');
  g.fillStyle = w.color ?? theme.text ?? '#fff';
  g.textAlign = 'left';
  g.fillText(template(w.text ?? `{${w.value}|${w.decimals ?? 0}}${w.unit ?? ''}`, m), w.x + 16, w.y + w.h - 18);
}

function claude(g, w, { m, t, theme, smooth }) {
  panel(g, w, theme);
  const pad = 18;
  const col = w.color || theme.accent2 || '#d97757';
  // kleines animiertes Logo-Sternchen
  const sx = w.x + pad + 10, sy = w.y + 24;
  g.save();
  g.translate(sx, sy);
  g.rotate(t * 0.6);
  g.strokeStyle = col; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.beginPath(); g.moveTo(0, 3); g.lineTo(0, 10 + Math.sin(t * 3 + i) * 1.5); g.stroke();
  }
  g.restore();
  label(g, w.label ?? 'Claude Code', w.x + pad + 30, w.y + 31, theme);

  const has = m['claude.5h'] != null || m['claude.7d'] != null;
  if (m['claude.model'] || m['claude.age'] > 300) {
    g.font = font(theme, 15, '600'); g.textAlign = 'right'; g.fillStyle = theme.dim ?? '#aaa';
    const age = m['claude.age'];
    g.fillText([m['claude.model'], age > 300 ? 'Stand vor ' + fmtCountdown(Date.now() / 1000 + age) : null].filter(Boolean).join(' · '), w.x + w.w - pad, w.y + 30);
  }
  const rows = [
    ['5h-Fenster', 'claude.5h'],
    ['Woche', 'claude.7d'],
  ];
  const rowH = (w.h - (has ? 60 : 78)) / 2;
  rows.forEach(([name, key], i) => {
    const y0 = w.y + 52 + i * rowH;
    const raw = m[key];
    const v = smooth(key, raw ?? 0);
    g.font = font(theme, 17, '600'); g.textAlign = 'left'; g.fillStyle = theme.text ?? '#fff';
    g.fillText(name, w.x + pad, y0 + 18);
    g.textAlign = 'right';
    const reset = m[key + '.reset'];
    g.fillStyle = theme.dim ?? '#aaa';
    g.font = font(theme, 15, '600');
    const rs = reset ? `Reset ${fmtCountdown(reset)}` : '';
    g.fillText(rs, w.x + w.w - pad - 70, y0 + 18);
    g.font = font(theme, 22, '700');
    g.fillStyle = raw == null ? 'rgba(255,255,255,0.35)' : colorFor({ warn: 70, crit: 90, color: theme.text ?? '#fff' }, v, theme);
    g.fillText(raw == null ? '—' : fmtNum(v, 0) + '%', w.x + w.w - pad, y0 + 19);
    const bx = w.x + pad, by = y0 + 30, bw = w.w - pad * 2, bh = 10;
    roundRect(g, bx, by, bw, bh, 5); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fill();
    if (raw != null) {
      const c = colorFor({ warn: 70, crit: 90, color: col }, v, theme);
      g.save(); g.shadowColor = c; g.shadowBlur = 12;
      roundRect(g, bx, by, Math.max(bh, (bw * Math.min(100, v)) / 100), bh, 5);
      g.fillStyle = c; g.fill(); g.restore();
    }
  });
  if (!has) {
    g.font = font(theme, 14, '600'); g.textAlign = 'left'; g.fillStyle = theme.dim ?? '#aaa';
    g.fillText(`Lokal 5h: ${fmtTokens(m['claude.tokens5h'])} Tokens · ${m['claude.msgs5h'] ?? 0} Antworten`, w.x + pad, w.y + w.h - 12);
  }
}

function cores(g, w, { m, theme, smooth }) {
  panel(g, w, theme);
  const list = m['cpu.cores'] ?? [];
  label(g, w.label ?? 'Kerne', w.x + 16, w.y + 28, theme, 16);
  const pad = 16, top = w.y + 40, h = w.h - 40 - pad;
  const n = list.length || 1, gap = 4;
  const bw = (w.w - pad * 2 - gap * (n - 1)) / n;
  list.forEach((v, i) => {
    const sv = smooth('core' + i, v);
    const x = w.x + pad + i * (bw + gap);
    roundRect(g, x, top, bw, h, 3); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
    const bh = (h * Math.min(100, sv)) / 100;
    if (bh > 1) {
      const c = colorFor(w, sv, theme);
      roundRect(g, x, top + h - bh, bw, bh, 3);
      const grad = g.createLinearGradient(0, top + h, 0, top);
      grad.addColorStop(0, rgba(c, 0.5)); grad.addColorStop(1, c);
      g.fillStyle = grad; g.fill();
    }
  });
}

export const widgets = { ring, reactor, bar, graph, text, stat, claude, cores };
