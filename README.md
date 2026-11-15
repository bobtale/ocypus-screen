# ocypus-screen

Custom software for the **Ocypus Sigma ES55** USB display (5.5", 960×480). It replaces the vendor app with an
animated, fully customizable system dashboard: CPU/GPU load, RAM, VRAM, network, clock and your Claude Code usage,
on top of animated effects or your own videos and GIFs.

Unofficial project, not affiliated with Ocypus. It contains no code or files from the vendor software.

## Features

- **Web editor** at `http://localhost:8090` with a live preview of exactly what the display shows
- **Drag & drop layout**: move and resize tiles, arrow keys for fine positioning, everything saves instantly
- **Themes**: Crimson (red/black, default), Blood Moon, Cyber, Synthwave, Ocean, Mono, plus your own colors
- **Animated backgrounds**: embers, blade slashes, aurora, particle network, retro grid, waves
- **Your own media**: upload MP4/WebM/MOV/GIF/WebP/PNG/JPG and play it behind the data or fullscreen,
  with fit, dim, speed and an optional effect on top
- **Automatic switch**: show the dashboard and fade in a video/GIF fullscreen every N seconds (default: every 60 s
  for 10 s), with adjustable crossfade
- **Tiles**: gauge ring, arc-reactor gauge, bar, history graph, text with placeholders, single value, per-core CPU,
  Claude Code usage

## Getting started

Requires Node.js 20+ on Windows.

```bash
npm install
npm start          # runs the display + editor
```

Then open <http://localhost:8090>. `start.cmd` starts it hidden in the background and opens the editor
(log in `ocypus-screen.log`). `npm run preview` renders a single `preview.png` without a display.
Only one instance runs at a time; a second start exits right away.

### Autostart

```powershell
powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1          # install the logon task (asks for admin once)
powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 -Remove  # remove it
powershell -ExecutionPolicy Bypass -File scripts\stop.ps1               # stop the running instance
```

Or elevate explicitly with a one-liner, run from the repo folder. The path must be absolute (`$PWD` is expanded
before elevating), because the elevated PowerShell starts in `C:\Windows\System32`:

```powershell
Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',"$PWD\scripts\autostart.ps1"
```

The scheduled task `ocypus-screen` runs `scripts\run-hidden.vbs --autostart` right at logon (no delay like the
startup folder); the dashboard itself runs without admin rights. Turn autostart on or off in the editor
(*Design → System → "Beim Anmelden starten"*) or with `"autostart": false` in `config.json`; no admin rights needed
for that. The editor also shows whether the task is installed and can install or remove it. Installing removes the old
startup folder shortcut. The task contains the absolute path to the repo, so after moving the repo remove and install
it again.

On first start `config.default.json` is copied to `config.json` (your personal settings, not tracked by git).
Uploaded media is stored in `media/` (also not tracked).

## Data sources

| Source | Metrics | Setup |
|---|---|---|
| Windows (built in) | `cpu.load`, `cpu.cores`, `ram.*`, `gpu.load`, `gpu.vram*`, `net.down`, `net.up`, `uptime` | none, no admin rights needed |
| [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) | `cpu.temp`, `cpu.power`, `cpu.clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.clock`, `gpu.fan`, any sensor as `lhm:<SensorId>` | run as admin, enable *Options → Remote Web Server* (port 8085) |
| Claude Code | `claude.5h`, `claude.7d`, `claude.5h.reset`, `claude.7d.reset` | see below |
| Claude Code session logs | `claude.tokens5h`, `claude.tokensToday` (local estimate) | none |

### Temperatures (LibreHardwareMonitor)

Windows does not expose CPU/GPU temperatures to normal programs, so a tool with a kernel driver and admin rights
has to read them. Tools like FanControl read them too, but do not share them with other programs.

1. Download `LibreHardwareMonitor.zip` from the
   [releases](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases) and unpack it, e.g. to
   `G:\SCM\tools\LibreHardwareMonitor`.
2. Enable *Options → Remote Web Server* (port 8085). Optional: *Start minimized*, *Minimize to tray*.
3. Start it with admin rights at logon (asks once for elevation; run from the repo folder, `$PWD` makes the path
   absolute because the elevated PowerShell starts in `C:\Windows\System32`):

   ```powershell
   Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',"$PWD\scripts\install-lhm-task.ps1",'-Exe','<path>\LibreHardwareMonitor.exe'
   ```

The dashboard picks the values up automatically within a few seconds.

### Claude Code usage

Claude Code passes plan usage (5-hour and weekly window) to its status line command. Add this to
`~/.claude/settings.json`:

```json
"statusLine": { "type": "command", "command": "node <path-to>/ocypus-screen/scripts/statusline.js" }
```

The script writes `~/.claude/ocypus-usage.json`, which the dashboard reads. The status line only runs in the
Claude Code CLI (terminal), not in the desktop app. There, the values can be written with
`node scripts/set-usage.js <5h%> <5h-reset> <7d%> <7d-reset> [plan]`. The tile shows how old the last known
values are and falls back to locally counted tokens.

## Text placeholders

`{time}`, `{time.s}`, `{date}`, `{date.full}`, `{weekday}`, `{seconds}` and any metric: `{cpu.load}`,
`{cpu.load|1}` (1 decimal), `{claude.5h.reset|countdown}`, `{claude.tokens5h|tokens}`, `{uptime|duration}`.

## Protocol

USB CDC serial, VID `33C3` / PID `7789`, 2,000,000 baud. Determined for the purpose of interoperability.

| What | Bytes |
|---|---|
| Command | `55 AA` · length (u16 LE, = payload + 7) · command · payload · sum (u16 LE over all previous bytes) |
| Response | same format, payload is JSON |
| Reset before connecting | `FF D9 FF D9`, then `00 00 00 00` |
| `0x06` | device info (model, firmware, resolution, brightness) |
| `0x03` | brightness, 1 byte 0–100 |
| `0x11` | start live mode; repeat about every 1.5 s |
| Frame (FW > 2.8) | length (u32 LE) · JPEG · sum (u16 LE over length + JPEG) |
| Stop | `FF D9 FF D9` |

## Project layout

```
src/main.js            render loop, device connection, starts the editor server
src/device.js          display driver (protocol above)
src/server.js          local editor API + MJPEG live preview
src/autostart.js       Windows logon task status and (un)install for the editor
src/editor/index.html  editor UI
src/media.js           video/GIF playback via ffmpeg
src/render/            themes, backgrounds, widgets, formatting
src/sensors/           Windows counters, LibreHardwareMonitor, Claude usage
scripts/statusline.js  Claude Code status line bridge
```
