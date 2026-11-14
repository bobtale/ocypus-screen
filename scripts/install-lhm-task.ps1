# Registers LibreHardwareMonitor to start at logon with admin rights (needed for temperature sensors)
# and starts it right away. Run elevated:
#   Start-Process powershell -Verb RunAs -ArgumentList '-ExecutionPolicy Bypass -File scripts\install-lhm-task.ps1'
param(
  [string]$Exe = "$env:LOCALAPPDATA\LibreHardwareMonitor\LibreHardwareMonitor.exe",
  [string]$User = "$env:USERDOMAIN\$env:USERNAME"
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $Exe)) { throw "Not found: $Exe" }
$action = New-ScheduledTaskAction -Execute $Exe -WorkingDirectory (Split-Path $Exe)
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $User
$principal = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName 'LibreHardwareMonitor (ocypus-screen)' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName 'LibreHardwareMonitor (ocypus-screen)'
'OK' | Out-File "$env:TEMP\ocypus-lhm-task.txt"
