# Liefert jede Sekunde eine JSON-Zeile mit GPU- und Netzwerkwerten (ohne Admin-Rechte).
$ErrorActionPreference = 'SilentlyContinue'
$vramTotal = 0
Get-ChildItem 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' |
  ForEach-Object {
    $v = (Get-ItemProperty $_.PSPath).'HardwareInformation.qwMemorySize'
    if ($v -and [int64]$v -gt $vramTotal) { $vramTotal = [int64]$v }
  }
$gpuName = (Get-CimInstance Win32_VideoController | Select-Object -First 1).Name

while ($true) {
  $s = (Get-Counter -Counter '\GPU Engine(*engtype_3D)\Utilization Percentage', '\GPU Adapter Memory(*)\Dedicated Usage').CounterSamples
  $util = @{}; $mem = @{}
  foreach ($c in $s) {
    if ($c.Path -match 'luid_(0x[0-9a-f]+_0x[0-9a-f]+)') {
      $l = $Matches[1]
      if ($c.Path -like '*utilization percentage') { $util[$l] = [double]$util[$l] + $c.CookedValue }
      else { $mem[$l] = [double]$mem[$l] + $c.CookedValue }
    }
  }
  # dedizierte GPU = Adapter mit dem meisten belegten VRAM
  $luid = ($mem.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1).Key
  $n = Get-NetAdapterStatistics | Measure-Object -Property ReceivedBytes, SentBytes -Sum
  $o = [ordered]@{
    t         = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    gpuName   = $gpuName
    gpuLoad   = [Math]::Min(100, [double]$util[$luid])
    vramUsed  = [double]$mem[$luid]
    vramTotal = $vramTotal
    netRx     = [double]$n[0].Sum
    netTx     = [double]$n[1].Sum
  }
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 500
}
