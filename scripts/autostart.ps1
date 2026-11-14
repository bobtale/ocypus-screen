# Adds or removes ocypus-screen in the Windows startup folder (no admin rights needed).
#   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1          # enable
#   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 -Remove  # disable
param([switch]$Remove)
$startup = [Environment]::GetFolderPath('Startup')
$link = Join-Path $startup 'ocypus-screen.lnk'
if ($Remove) {
  Remove-Item $link -ErrorAction SilentlyContinue
  "Autostart removed."
  return
}
$vbs = Join-Path $PSScriptRoot 'run-hidden.vbs'
$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut($link)
$lnk.TargetPath = "$env:WINDIR\System32\wscript.exe"
$lnk.Arguments = "`"$vbs`""
$lnk.WorkingDirectory = Split-Path $PSScriptRoot
$lnk.Description = 'ocypus-screen dashboard'
$lnk.Save()
"Autostart enabled: $link"
