// Animierte Hintergründe. Jeder bekommt (g, W, H, t, theme, state) und malt das ganze Bild.

const hexToRgb = (h) => {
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

export const backgrounds = { aurora, grid, particles, waves, solid };
