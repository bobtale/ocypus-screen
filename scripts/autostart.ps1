# Registers (or with -Remove: unregisters) the logon task that starts ocypus-screen hidden right at logon.
# Needs admin rights once; the script asks for elevation (UAC) by itself.
#   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1          # install
#   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 -Remove  # uninstall
# Toggling autostart on/off afterwards needs no admin: editor switch / "autostart" in config.json.
param(
  [switch]$Remove,
  [string]$User = "$env:USERDOMAIN\$env:USERNAME",
  [string]$ResultFile   # internal: set by the non-elevated stage
)
$ErrorActionPreference = 'Stop'
# UTF-8 output, so the editor shows localized error messages (umlauts) correctly
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$TaskName = 'ocypus-screen'
$root = Split-Path $PSScriptRoot

# The old shortcut in the startup folder (delayed by Windows) is replaced by the task in both directions.
# Done in the non-elevated stage too: with over-the-shoulder UAC the elevated stage sees the admin's startup folder.
Remove-Item (Join-Path ([Environment]::GetFolderPath('Startup')) 'ocypus-screen.lnk') -ErrorAction SilentlyContinue

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  # Restart elevated and wait; the user is passed explicitly for the same reason as above.
  $res = Join-Path $env:TEMP "ocypus-autostart-$PID.txt"
  $argList = @('-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File',"`"$PSCommandPath`"",'-User',"`"$User`"",'-ResultFile',"`"$res`"")
  if ($Remove) { $argList += '-Remove' }
  try { $p = Start-Process powershell.exe -Verb RunAs -ArgumentList $argList -WindowStyle Hidden -Wait -PassThru }
  catch { 'Cancelled: administrator rights were not granted.'; exit 1223 }
  if (Test-Path $res) { Get-Content $res; Remove-Item $res -ErrorAction SilentlyContinue }
  exit $p.ExitCode
}

function Out-Result($msg) {
  if ($ResultFile) { Set-Content -Path $ResultFile -Value $msg } else { $msg }
}

try {
  if ($Remove) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Out-Result 'Autostart task removed.'
    exit 0
  }
  $action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\wscript.exe" `
    -Argument "`"$root\scripts\run-hidden.vbs`" --autostart" -WorkingDirectory $root
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $User
  $principal = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -Priority 4
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal `
    -Settings $settings -Description "Starts the ocypus-screen dashboard hidden at logon (repo: $root)." -Force | Out-Null
  Out-Result "Autostart task installed: $TaskName"
  exit 0
} catch {
  Out-Result "Error: $($_.Exception.Message)"
  exit 1
}
