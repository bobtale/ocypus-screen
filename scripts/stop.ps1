# Stops a running ocypus-screen instance (e.g. the hidden autostart one).
$procs = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object { $_.CommandLine -match 'src[\\/]main\.js' -and $_.CommandLine -notmatch '--preview' }
if (-not $procs) { "ocypus-screen is not running."; return }
foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force; "Stopped PID $($p.ProcessId)" }
