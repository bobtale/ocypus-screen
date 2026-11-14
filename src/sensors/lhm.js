// Optional: LibreHardwareMonitor mit aktiviertem Webserver (Options > Remote Web Server, Port 8085).
// Liefert Temperaturen, Takt, Leistung, Lüfter. Jeder Sensor ist zusätzlich als 'lhm:<SensorId>' abrufbar.

const num = (s) => {
  if (typeof s === 'number') return s;
  const m = String(s ?? '').replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

export class LibreHardwareMonitor {
  constructor(url = 'http://localhost:8085/data.json') {
    this.url = url;
    this.nextTry = 0;
    this.out = {};
  }

  async read() {
    if (Date.now() < this.nextTry) return this.out;
    try {
      const res = await fetch(this.url, { signal: AbortSignal.timeout(800) });
      const tree = await res.json();
      const sensors = [];
      const walk = (n, hw) => {
        const id = n.SensorId ?? n.SensorID;
        if (id && n.Value !== undefined) sensors.push({ id, name: n.Text, type: n.Type, value: num(n.RawValue ?? n.Value), hw });
        const nextHw = n.ImageURL && /cpu|ati|amd|nvidia|intel|ram|hdd|nic|mainboard/i.test(n.ImageURL) ? n.Text : hw;
        for (const c of n.Children ?? []) walk(c, nextHw);
      };
      walk(tree, '');
      const out = { 'lhm.ok': 1 };
      for (const s of sensors) out['lhm:' + s.id] = s.value;
      const pick = (idRe, nameRe) => sensors.find((s) => idRe.test(s.id) && nameRe.test(s.name))?.value ?? null;
      out['cpu.temp'] = pick(/cpu\/\d+\/temperature/, /tctl|tdie|package|core \(tctl/i) ?? pick(/cpu\/\d+\/temperature/, /./);
      out['cpu.power'] = pick(/cpu\/\d+\/power/, /package/i);
      out['cpu.clock'] = pick(/cpu\/\d+\/clock/, /core #1/i);
      out['gpu.temp'] = pick(/gpu[-\w]*\/\d+\/temperature/, /gpu core|^core/i);
      out['gpu.hotspot'] = pick(/gpu[-\w]*\/\d+\/temperature/, /hot ?spot/i);
      out['gpu.power'] = pick(/gpu[-\w]*\/\d+\/power/, /package|total|core/i);
      out['gpu.clock'] = pick(/gpu[-\w]*\/\d+\/clock/, /core/i);
      out['gpu.fan'] = pick(/gpu[-\w]*\/\d+\/fan/, /./);
      this.out = out;
    } catch {
      this.out = { 'lhm.ok': 0 };
      this.nextTry = Date.now() + 10_000;
    }
    return this.out;
  }
}
