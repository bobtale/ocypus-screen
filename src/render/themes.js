// Theme presets. A config's "theme" may name a preset and override single keys:
//   "theme": { "preset": "crimson", "accent": "#ff0033" }
export const PRESETS = {
  crimson: {
    name: 'Crimson',
    background: 'embers',
    base: '#060203',
    colors: ['#ff1a1a', '#b30000', '#ff5a1f', '#5c0000'],
    accent: '#ff2a2a',
    accent2: '#ff7a1a',
    palette: ['#ff2a2a', '#ff8a3d', '#ffffff', '#b30000'],
    text: '#ffffff',
    dim: 'rgba(255,220,220,0.6)',
    panelFill: 'rgba(12,2,4,0.55)',
    panelStroke: 'rgba(255,40,40,0.22)',
    warn: '#ffb020',
    crit: '#ffffff',
  },
  blood: {
    name: 'Blood Moon',
    background: 'slash',
    base: '#000000',
    colors: ['#ff0022', '#7a0010', '#ff3355'],
    accent: '#ff0033',
    accent2: '#7a0010',
    palette: ['#ff0033', '#ff6680', '#ffffff', '#7a0010'],
    text: '#ffffff',
    dim: 'rgba(255,200,200,0.55)',
    panelFill: 'rgba(0,0,0,0.6)',
    panelStroke: 'rgba(255,0,51,0.3)',
    warn: '#ff9900',
    crit: '#ffffff',
  },
  cyber: {
    name: 'Cyber',
    background: 'aurora',
    base: '#05060f',
    colors: ['#00e5ff', '#7c4dff', '#ff2e88', '#00ffa3'],
    accent: '#00e5ff',
    accent2: '#7c4dff',
    palette: ['#00e5ff', '#ff2e88', '#00ffa3', '#7c4dff'],
    text: '#ffffff',
    dim: 'rgba(255,255,255,0.6)',
    panelFill: 'rgba(10,12,24,0.45)',
    panelStroke: 'rgba(255,255,255,0.10)',
  },
  synthwave: {
    name: 'Synthwave',
    background: 'grid',
    base: '#0b0218',
    colors: ['#ff2bd6', '#7a2bff'],
    accent: '#ff2bd6',
    accent2: '#ffb12b',
    palette: ['#ff2bd6', '#2bd9ff', '#ffb12b', '#7a2bff'],
    text: '#ffffff',
    dim: 'rgba(255,230,255,0.6)',
    panelFill: 'rgba(20,4,40,0.5)',
    panelStroke: 'rgba(255,43,214,0.2)',
  },
  ocean: {
    name: 'Ocean',
    background: 'waves',
    base: '#020812',
    colors: ['#0077ff', '#00c2ff', '#00ffd5'],
    accent: '#00c2ff',
    accent2: '#0077ff',
    palette: ['#00c2ff', '#00ffd5', '#ffffff', '#0077ff'],
    text: '#ffffff',
    dim: 'rgba(220,240,255,0.6)',
    panelFill: 'rgba(2,10,24,0.5)',
    panelStroke: 'rgba(0,194,255,0.18)',
  },
  mono: {
    name: 'Mono',
    background: 'particles',
    base: '#000000',
    colors: ['#ffffff', '#888888'],
    accent: '#ffffff',
    accent2: '#999999',
    palette: ['#ffffff', '#aaaaaa', '#666666', '#dddddd'],
    text: '#ffffff',
    dim: 'rgba(255,255,255,0.55)',
    panelFill: 'rgba(0,0,0,0.5)',
    panelStroke: 'rgba(255,255,255,0.15)',
  },
};

const BASE = {
  speed: 1,
  font: 'Bahnschrift',
  radius: 16,
  warn: '#ffb020',
  crit: '#ff3d5a',
};

export function resolveTheme(t = {}) {
  const preset = PRESETS[t.preset] ?? PRESETS.crimson;
  return { ...BASE, ...preset, ...stripEmpty(t) };
}

function stripEmpty(o) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null));
}
