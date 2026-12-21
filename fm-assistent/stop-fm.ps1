# Stopt de FM Assistent: de sync en de website die start-fm.ps1 op de achtergrond startte.
# Wordt aangeroepen door de snelkoppeling "FM Assistent stoppen" (of stop-fm.cmd).

param([switch]$Quiet)

$ErrorActionPreference = "SilentlyContinue"

function Stop-Tree($id) {
  # Eerst de kinderen, dan het proces zelf.
  Get-CimInstance Win32_Process -Filter "ParentProcessId=$id" | ForEach-Object { Stop-Tree $_.ProcessId }
  Stop-Process -Id $id -Force
}

# Sync: het cmd-venster (onzichtbaar) dat uv draait, plus uv en python zelf.
Get-CimInstance Win32_Process |
  Where-Object { $_.CommandLine -like "*fm_sync.py*watch*" -and $_.Name -in @("cmd.exe", "uv.exe", "python.exe") } |
  ForEach-Object { Stop-Tree $_.ProcessId }

# Website: alles wat op poort 3000 luistert, plus het cmd-proces erboven.
Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$_"
  $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)"
  Stop-Tree $_
  if ($parent -and $parent.Name -in @("cmd.exe", "node.exe") -and $parent.CommandLine -like "*npm*") { Stop-Tree $parent.ProcessId }
}
Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" |
  Where-Object { $_.CommandLine -like "*-p 3000*" } | ForEach-Object { Stop-Tree $_.ProcessId }

Add-Type -AssemblyName System.Windows.Forms
if (-not $Quiet) { [System.Windows.Forms.MessageBox]::Show("FM Assistent is gestopt.", "FM Assistent", "OK", "Information") | Out-Null }
