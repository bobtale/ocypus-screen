# ocypus-screen

Eigene Software für das **Ocypus Sigma ES55** (5,5", 960×480, USB). Sie zeigt ein animiertes Dashboard
mit CPU-/GPU-Last, RAM, VRAM, Netzwerk, Uhrzeit und Claude-Code-Kontingent – ohne die Hersteller-App.

Inoffizielles Projekt, nicht mit Ocypus verbunden. Enthält keinen Code und keine Dateien der Hersteller-Software.

## Start

```bash
npm install
node src/main.js            # Display betreiben (Strg+C beendet)
node src/main.js --preview  # nur preview.png erzeugen, ohne Display
```

## Anpassen: `config.json`

Änderungen werden **live** übernommen, ohne Neustart.

| Schlüssel | Bedeutung |
|---|---|
| `fps` | Bilder pro Sekunde (Gerät schafft ~20) |
| `brightness` | 0–100 |
| `rotate` | `0` oder `180` |
| `theme.background` | `aurora`, `particles`, `grid`, `waves`, `solid` |
| `theme.colors` | Farben der Animation |
| `theme.speed` | Tempo der Animation |
| `widgets` | Liste der Kacheln, jeweils mit `x`, `y`, `w`, `h` in Pixeln |

### Widget-Typen

- `ring` – Rundinstrument: `value`, `max`, `unit`, `sub` (zweiter Wert unten), `warn`, `crit`, `color`, `color2`
- `bar` – Balken: `value`, `text`, `warn`, `crit`
- `graph` – Verlauf: `series: [{ value, label, unit, color }]`, `points`, `max`
- `cores` – Last je CPU-Kern
- `claude` – 5h-/Wochen-Kontingent von Claude Code
- `stat` – Beschriftung + großer Wert
- `text` – freier Text mit Platzhaltern, z. B. `"{time}"`, `"{cpu.load|1} %"`, `"{claude.5h.reset|countdown}"`

### Messwerte

`cpu.load`, `cpu.cores`, `ram.load`, `ram.used`, `ram.total`, `gpu.load`, `gpu.vram`, `gpu.vram.used`,
`gpu.vram.total`, `net.down`, `net.up` (MB/s), `uptime`, `time`, `date`, `seconds`,
`claude.5h`, `claude.7d`, `claude.5h.reset`, `claude.7d.reset`, `claude.tokens5h`, `claude.tokensToday`.

Mit [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) (als Admin,
„Remote Web Server“ an, Port 8085) zusätzlich: `cpu.temp`, `cpu.power`, `gpu.temp`, `gpu.hotspot`,
`gpu.power`, `gpu.fan` sowie jeder Sensor als `lhm:<SensorId>`.

### Claude-Code-Kontingent

Claude Code gibt die Auslastung an die Statusline weiter. In `~/.claude/settings.json` eintragen:

```json
"statusLine": { "type": "command", "command": "node G:/SCM/ocypus-screen/scripts/statusline.js" }
```

Das Skript schreibt `~/.claude/ocypus-usage.json`, das Dashboard liest es. Ohne Statusline zeigt die
Kachel nur die lokal gezählten Tokens der letzten 5 Stunden.

## Protokoll

USB-CDC (seriell), VID `33C3` / PID `7789`, 2 000 000 Baud. Ermittelt zur Herstellung der Interoperabilität.

| Was | Bytes |
|---|---|
| Befehl | `55 AA` · Länge (u16 LE, = Daten + 7) · Befehl · Daten · Summe (u16 LE über alles davor) |
| Antwort | gleiches Format, Daten sind JSON |
| Reset vor Verbindung | `FF D9 FF D9`, dann `00 00 00 00` |
| `0x06` | Geräteinfo (Modell, Firmware, Auflösung, Helligkeit) |
| `0x03` | Helligkeit, 1 Byte 0–100 |
| `0x11` | Live-Modus starten; alle ~1,5 s wiederholen |
| Bild (FW > 2.8) | Länge (u32 LE) · JPEG · Summe (u16 LE über Länge + JPEG) |
| Stopp | `FF D9 FF D9` |
