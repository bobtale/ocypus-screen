// Animierte Hintergründe. Jeder bekommt (g, W, H, t, theme, state) und malt das ganze Bild.

export const hexToRgb = (h) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgba = (h, a) => {
  const [r, g, b] = hexToRgb(h);
  return `rgba(${r},${g},${b},${a})`;
};

function aurora(g, W, H, t, theme) {
  g.fillStyle = theme.base;
  g.fillRect(0, 0, W, H);
  const cols = theme.colors;
  const sp = theme.speed ?? 1;
  cols.forEach((c, i) => {
    const k = i * 1.7 + 0.3;
    const x = W * (0.5 + 0.42 * Math.sin(t * 0.13 * sp + k));
    const y = H * (0.5 + 0.45 * Math.cos(t * 0.17 * sp + k * 1.3));
    const r = Math.max(W, H) * (0.45 + 0.1 * Math.sin(t * 0.21 * sp + k));
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(c, 0.38));
    grad.addColorStop(1, rgba(c, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  });
}

function grid(g, W, H, t, theme) {
  g.fillStyle = theme.base;
  g.fillRect(0, 0, W, H);
  const hor = H * 0.42;
  const sky = g.createLinearGradient(0, 0, 0, hor);
  sky.addColorStop(0, rgba(theme.colors[0], 0.0));
  sky.addColorStop(1, rgba(theme.colors[1] ?? theme.colors[0], 0.35));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, hor);
  g.strokeStyle = rgba(theme.colors[0], 0.55);
  g.lineWidth = 1.5;
  const sp = theme.speed ?? 1;
  for (let i = -14; i <= 14; i++) {
    g.beginPath();
    g.moveTo(W / 2 + i * 12, hor);
    g.lineTo(W / 2 + i * 150, H);
    g.stroke();
  }
  const off = (t * 0.6 * sp) % 1;
  for (let i = 0; i < 14; i++) {
    const z = (i + off) / 14;
    const y = hor + (H - hor) * z * z;
    g.globalAlpha = Math.min(1, z * 2);
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function particles(g, W, H, t, theme, state) {
  g.fillStyle = theme.base;
  g.fillRect(0, 0, W, H);
  const n = theme.particles ?? 70;
  if (!state.p || state.p.length !== n) {
    state.p = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      c: theme.colors[Math.floor(Math.random() * theme.colors.length)],
    }));
    state.last = t;
  }
  const dt = Math.min(0.1, t - state.last) * (theme.speed ?? 1);
  state.last = t;
  for (const p of state.p) {
    p.x = (p.x + p.vx * dt + W) % W;
    p.y = (p.y + p.vy * dt + H) % H;
  }
  g.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const a = state.p[i];
    for (let j = i + 1; j < n; j++) {
      const b = state.p[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 110) {
        g.strokeStyle = rgba(a.c, 0.35 * (1 - d / 110));
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
    }
  }
  for (const p of state.p) {
    g.fillStyle = rgba(p.c, 0.9);
    g.beginPath(); g.arc(p.x, p.y, 2.2, 0, Math.PI * 2); g.fill();
  }
}

function waves(g, W, H, t, theme) {
  g.fillStyle = theme.base;
  g.fillRect(0, 0, W, H);
  const sp = theme.speed ?? 1;
  theme.colors.forEach((c, i) => {
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 12) {
      const y = H * (0.55 + i * 0.1) + Math.sin(x / (140 + i * 40) + t * (0.8 + i * 0.3) * sp) * (28 + i * 8)
        + Math.sin(x / 57 - t * 0.5 * sp + i) * 8;
      g.lineTo(x, y);
    }
    g.lineTo(W, H);
    g.closePath();
    g.fillStyle = rgba(c, 0.22);
    g.fill();
  });
}

function solid(g, W, H, t, theme) {
  g.fillStyle = theme.base;
  g.fillRect(0, 0, W, H);
}

// Rising embers over a slowly breathing glow from below.
function embers(g, W, H, t, theme, state, overlay = false) {
  const sp = theme.speed ?? 1;
  if (!overlay) {
    g.fillStyle = theme.base;
    g.fillRect(0, 0, W, H);
    const pulse = 0.75 + 0.25 * Math.sin(t * 0.9 * sp);
    const glow = g.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, H * 1.1);
    glow.addColorStop(0, rgba(theme.colors[0], 0.55 * pulse));
    glow.addColorStop(0.5, rgba(theme.colors[1] ?? theme.colors[0], 0.22 * pulse));
    glow.addColorStop(1, rgba(theme.colors[0], 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    const side = g.createRadialGradient(W * (0.5 + 0.4 * Math.sin(t * 0.2 * sp)), -H * 0.2, 0, W / 2, -H * 0.2, H);
    side.addColorStop(0, rgba(theme.colors[3] ?? theme.colors[1] ?? theme.colors[0], 0.25));
    side.addColorStop(1, rgba(theme.colors[0], 0));
    g.fillStyle = side;
    g.fillRect(0, 0, W, H);
  }
  const n = theme.particles ?? 90;
  const spawn = (fresh) => ({
    x: Math.random() * W,
    y: fresh ? Math.random() * H : H + 10,
    vy: 25 + Math.random() * 70,
    sway: Math.random() * Math.PI * 2,
    size: 0.8 + Math.random() * 2.6,
    life: 0.5 + Math.random() * 0.5,
    c: theme.colors[Math.floor(Math.random() * Math.min(3, theme.colors.length))],
  });
  if (!state.e || state.e.length !== n) { state.e = Array.from({ length: n }, () => spawn(true)); state.last = t; }
  const dt = Math.min(0.1, t - (state.last ?? t)) * sp;
  state.last = t;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < state.e.length; i++) {
    const p = state.e[i];
    p.y -= p.vy * dt;
    p.x += Math.sin(t * 1.3 + p.sway) * 18 * dt;
    if (p.y < -10) { state.e[i] = spawn(false); continue; }
    const a = Math.min(1, (p.y / H) * 1.4) * p.life;
    const r = p.size * (1.5 + Math.sin(t * 6 + p.sway));
    const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
    grd.addColorStop(0, rgba('#ffffff', 0.9 * a));
    grd.addColorStop(0.25, rgba(p.c, 0.8 * a));
    grd.addColorStop(1, rgba(p.c, 0));
    g.fillStyle = grd;
    g.beginPath(); g.arc(p.x, p.y, r * 4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

// Dark backdrop with glowing blade slashes that cut across the screen every few seconds.
function slash(g, W, H, t, theme, state, overlay = false) {
  const sp = theme.speed ?? 1;
  if (!overlay) {
    g.fillStyle = theme.base;
    g.fillRect(0, 0, W, H);
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
    v.addColorStop(0, rgba(theme.colors[1] ?? theme.colors[0], 0.18));
    v.addColorStop(1, rgba(theme.base, 0));
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
  }
  state.slashes ??= [];
  state.next ??= t + 0.5;
  if (t >= state.next) {
    const fromLeft = Math.random() < 0.5;
    const y1 = Math.random() * H, y2 = Math.random() * H;
    state.slashes.push({ t0: t, x1: fromLeft ? -50 : W + 50, y1, x2: fromLeft ? W + 50 : -50, y2, c: theme.colors[Math.floor(Math.random() * theme.colors.length)] });
    state.next = t + (1.2 + Math.random() * 2.5) / sp;
  }
  const DUR = 0.9;
  state.slashes = state.slashes.filter((s) => t - s.t0 < DUR);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (const s of state.slashes) {
    const k = (t - s.t0) / DUR;
    const head = Math.min(1, k * 3.5);
    const tail = Math.max(0, (k - 0.15) * 1.6);
    const fade = 1 - k;
    const px = (u) => s.x1 + (s.x2 - s.x1) * u, py = (u) => s.y1 + (s.y2 - s.y1) * u;
    for (const [w, a] of [[26, 0.12], [10, 0.4], [3, 1]]) {
      g.strokeStyle = w === 3 ? rgba('#ffffff', a * fade) : rgba(s.c, a * fade);
      g.lineWidth = w * (1 - k * 0.5);
      g.beginPath(); g.moveTo(px(tail), py(tail)); g.lineTo(px(head), py(head)); g.stroke();
    }
  }
  g.restore();
  embers(g, W, H, t, { ...theme, particles: 35 }, (state.emb ??= {}), true);
}

export const backgrounds = { embers, slash, aurora, grid, particles, waves, solid };
// Effects that can also be drawn on top of a video.
export const overlays = { embers, slash };
