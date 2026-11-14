// Ocypus Sigma ES55 (USB-CDC, VID 33C3 / PID 7789) - eigener Treiber.
// Protokoll aus der Hersteller-App rekonstruiert:
//   Befehl:  55 AA | len16LE (= payload + 7) | cmd | payload | sum16LE (über alle vorherigen Bytes)
//   Antwort: gleiches Format, Payload ist meist JSON.
//   Live-Bild (Firmware > 2.8): len32LE | JPEG | sum16LE (über len + JPEG)
import { SerialPort } from 'serialport';

export const CMD = {
  RESTART: 0x01,
  BRIGHTNESS: 0x03,
  DEVICE_INFO: 0x06,
  LIVE: 0x11, // Live-Modus starten / am Leben halten
};

const STOP = Buffer.from([0xff, 0xd9, 0xff, 0xd9]);

function sum16(buf) {
  let s = 0;
  for (const b of buf) s += b;
  return s & 0xffff;
}

export function packet(cmd, payload = Buffer.alloc(0)) {
  const p = Buffer.from(payload);
  const len = p.length + 7;
  const head = Buffer.concat([Buffer.from([0x55, 0xaa, len & 0xff, len >> 8, cmd]), p]);
  const s = sum16(head);
  return Buffer.concat([head, Buffer.from([s & 0xff, s >> 8])]);
}

export function framePacket(jpeg) {
  const n = jpeg.length;
  const body = Buffer.concat([Buffer.from([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff]), jpeg]);
  const s = sum16(body);
  return Buffer.concat([body, Buffer.from([s & 0xff, s >> 8])]);
}

export async function findDisplay() {
  const ports = await SerialPort.list();
  return ports.find((p) => p.vendorId?.toUpperCase() === '33C3' && p.productId?.toUpperCase() === '7789');
}

export class OcypusDisplay {
  constructor(path) {
    this.path = path;
    this.info = null;
    this.port = null;
    this.rx = Buffer.alloc(0);
    this.keepAlive = null;
  }

  async open() {
    this.port = new SerialPort({ path: this.path, baudRate: 2_000_000, autoOpen: false });
    await new Promise((res, rej) => this.port.open((e) => (e ? rej(e) : res())));
    this.port.on('data', (d) => (this.rx = Buffer.concat([this.rx, d])));
    // Gerät in einen definierten Zustand bringen (wie die Original-App)
    await this.raw(STOP);
    await this.raw(Buffer.alloc(4));
    await sleep(200);
    const res = await this.request(CMD.DEVICE_INFO);
    this.info = res.data ?? res;
    return this.info;
  }

  raw(buf) {
    return new Promise((res, rej) => {
      this.port.write(buf, (e) => (e ? rej(e) : this.port.drain(() => res())));
    });
  }

  async request(cmd, payload, timeout = 2000) {
    this.rx = Buffer.alloc(0);
    await this.raw(packet(cmd, payload));
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      await sleep(20);
      const i = this.rx.indexOf(Buffer.from([0x55, 0xaa]));
      if (i >= 0 && this.rx.length >= i + 4) {
        const len = this.rx[i + 2] | (this.rx[i + 3] << 8);
        if (this.rx.length >= i + len) {
          const body = this.rx.subarray(i + 5, i + len - 2).toString('utf8');
          try { return JSON.parse(body); } catch { return { raw: body }; }
        }
      }
    }
    throw new Error(`Keine Antwort auf Befehl 0x${cmd.toString(16)} (rx: ${this.rx.toString('hex')})`);
  }

  async setBrightness(v) {
    await this.raw(packet(CMD.BRIGHTNESS, [Math.max(0, Math.min(100, Math.round(v)))]));
  }

  async startLive() {
    await this.raw(packet(CMD.LIVE));
    clearInterval(this.keepAlive);
    this.keepAlive = setInterval(() => this.raw(packet(CMD.LIVE)).catch(() => {}), 1500);
  }

  get framed() {
    return !(Number(this.info?.version) <= 2.8);
  }

  async sendJpeg(jpeg) {
    await this.raw(this.framed ? framePacket(jpeg) : jpeg);
  }

  async close() {
    clearInterval(this.keepAlive);
    if (!this.port?.isOpen) return;
    try { await this.raw(STOP); } catch {}
    await new Promise((r) => this.port.close(() => r()));
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
