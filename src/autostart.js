// Windows logon task for autostart: status query and (un)installing via scripts/autostart.ps1 (asks for UAC).
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const TASK_NAME = 'ocypus-screen';
const TIMEOUT = 5 * 60 * 1000; // UAC dialog never answered
let busy = false;

// installed: the task exists (schtasks output is localized, only the exit code counts).
// legacyShortcut: the old shortcut in the startup folder is still there.
export async function autostartStatus() {
  const installed = await new Promise((resolve) =>
    execFile('schtasks.exe', ['/query', '/tn', TASK_NAME], { windowsHide: true }, (err) => resolve(!err)));
  const legacyShortcut = fs.existsSync(path.join(process.env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'ocypus-screen.lnk'));
  return { installed, legacyShortcut };
}

export function runAutostartScript(root, remove) {
  if (busy) throw new Error('busy');
  busy = true;
  return new Promise((resolve) => {
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'scripts', 'autostart.ps1'), ...(remove ? ['-Remove'] : [])];
    const ps = spawn('powershell.exe', args, { windowsHide: true });
    let output = '';
    ps.stdout.on('data', (d) => { output += d; });
    ps.stderr.on('data', (d) => { output += d; });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ps.kill(); }, TIMEOUT);
    let done = false;
    const finish = (code) => {
      if (done) return;
      done = true; busy = false; clearTimeout(timer);
      if (timedOut) output = 'Timed out: the Windows confirmation prompt was not answered within 5 minutes.';
      resolve({ code, output: output.trim() });
    };
    ps.on('error', (e) => { output += e.message; finish(-1); });
    ps.on('close', (code) => finish(code ?? -1));
  });
}
