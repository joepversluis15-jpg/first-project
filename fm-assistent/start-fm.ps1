# Start de FM Assistent op deze pc. Wordt aangeroepen door de snelkoppeling "FM Assistent" (of start-fm.cmd).
# - Sync en website draaien onzichtbaar op de achtergrond; hun uitvoer staat in logs\sync.log en logs\website.log.
# - Draait alles al? Dan gaat alleen de browser open. Nog een keer klikken is dus veilig.
#   Is de code intussen veranderd, dan start de website eerst opnieuw met de nieuwe versie.
# - De browser gaat pas open als de site klaar is. Gaat er iets mis, dan verschijnt een melding.
# - Stoppen: de knop Stop in de site, of stop-fm.cmd.
# Parameter -Dev (via "start-fm.cmd dev"): ontwikkelmodus met hot reload in plaats van de snelle productiemodus.

param([switch]$Dev)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$logs = Join-Path $here "logs"
New-Item -ItemType Directory -Force $logs | Out-Null
$url = "http://127.0.0.1:3000"
$page = "$url/team"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Show-Error($text) {
  [System.Windows.Forms.MessageBox]::Show($text, "FM Assistent", "OK", "Error") | Out-Null
}

function Test-Site {
  # Elk antwoord (ook een foutpagina) betekent dat de server luistert.
  try {
    Invoke-WebRequest -Uri $page -UseBasicParsing -TimeoutSec 60 | Out-Null
    return $true
  } catch [System.Net.WebException] {
    return $null -ne $_.Exception.Response
  } catch {
    return $false
  }
}

function Test-Port {
  try {
    $c = New-Object System.Net.Sockets.TcpClient
    $c.Connect("127.0.0.1", 3000)
    $c.Close()
    return $true
  } catch {
    return $false
  }
}

function Test-Sync {
  return [bool](Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='uv.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*fm_sync.py*watch*" })
}

function Test-Stale {
  # Is de code nieuwer dan de laatste build?
  $buildId = Join-Path $here ".next\BUILD_ID"
  if (-not (Test-Path $buildId)) { return $true }
  $sources = @("app", "lib", "public") | ForEach-Object { Join-Path $here $_ } | Where-Object { Test-Path $_ } |
    ForEach-Object { Get-ChildItem $_ -Recurse -File }
  $sources += @("package.json", "package-lock.json", "next.config.ts", "proxy.ts", ".env.local") |
    ForEach-Object { Join-Path $here $_ } | Where-Object { Test-Path $_ } | ForEach-Object { Get-Item $_ }
  $newest = ($sources | Measure-Object LastWriteTime -Maximum).Maximum
  return (Get-Item $buildId).LastWriteTime -lt $newest
}

function Stop-OldSite {
  # Alleen onze eigen website in productiemodus; de sync en een ontwikkelserver blijven draaien.
  $ids = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($id in $ids) {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id"
    if ($p.CommandLine -and $p.CommandLine.Contains($here) -and $p.CommandLine -match '\sstart\s') { Stop-Process -Id $id -Force }
  }
  for ($i = 0; $i -lt 20 -and (Test-Port); $i++) { Start-Sleep -Milliseconds 250 }
}

function Start-Hidden($dir, $command, $log) {
  # Onzichtbaar venster; alle uitvoer naar het logbestand (wordt bij elke start overschreven).
  Start-Process cmd -ArgumentList '/c', "$command > `"$log`" 2>&1" -WorkingDirectory $dir -WindowStyle Hidden
}

# Melding rechtsonder, zodat je ziet dat er iets gebeurt terwijl de site opstart.
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = [System.Drawing.SystemIcons]::Information
$tray.Text = "FM Assistent"
$tray.Visible = $true

try {
  # 1. Sync, als die nog niet draait.
  if (-not (Test-Sync)) {
    Start-Hidden (Join-Path $here "sync") "uv run fm_sync.py watch" (Join-Path $logs "sync.log")
  }

  # 2. Website, als die nog niet draait of nog de oude versie is.
  $stale = Test-Stale
  if (-not $Dev -and $stale -and (Test-Port)) { Stop-OldSite }
  if (-not (Test-Port)) {
    $tray.ShowBalloonTip(5000, "FM Assistent", "Wordt gestart. De browser opent vanzelf.", "Info")
    if ($Dev) {
      $cmd = 'npm run dev -- -H 127.0.0.1 -p 3000'
    } else {
      # Productiemodus (next start) is veel sneller dan next dev. Alleen opnieuw bouwen (~30 s) als de code veranderde.
      $start = 'npm run start -- -H 127.0.0.1 -p 3000'
      $cmd = if ($stale) { "npm run build && $start" } else { $start }
    }
    Start-Hidden $here $cmd (Join-Path $logs "website.log")

    $deadline = (Get-Date).AddSeconds(240)
    while (-not (Test-Port)) {
      if ((Get-Date) -gt $deadline) {
        Show-Error "De website start niet binnen 4 minuten.`n`nDe foutmelding staat in:`n$logs\website.log"
        exit 1
      }
      Start-Sleep -Milliseconds 500
    }
  }

  # 3. Wachten tot de eerste pagina klaar is, dan pas de browser.
  $deadline = (Get-Date).AddSeconds(120)
  while (-not (Test-Site)) {
    if ((Get-Date) -gt $deadline) { break }
    Start-Sleep -Seconds 1
  }
  Start-Process $page
} catch {
  Show-Error "FM Assistent kon niet starten:`n$($_.Exception.Message)"
  exit 1
} finally {
  $tray.Dispose()
}
