# Start de FM Assistent op deze pc. Wordt aangeroepen door start-fm.cmd (dubbelklik of snelkoppeling).
# - Draait de website al? Dan alleen de browser openen.
# - Anders: website starten in een eigen (geminimaliseerd) venster en wachten tot hij antwoordt.
# - Het sync-venster wordt alleen gestart als het nog niet draait.
# De browser gaat pas open als de site klaar is, dus geen "kan geen verbinding maken".

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$url = "http://127.0.0.1:3000"
$page = "$url/selectie"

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
  # Op het proces zoeken, niet op de venstertitel: Windows Terminal toont die titel niet betrouwbaar.
  return [bool](Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='uv.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*fm_sync.py*watch*" })
}

Write-Host "FM Assistent starten..."

# 1. Sync-venster, als het nog niet draait.
if (Test-Sync) {
  Write-Host "  Sync draait al."
} else {
  Write-Host "  Sync starten (eigen venster)."
  Start-Process cmd -ArgumentList '/k', 'title FM Assistent sync && uv run fm_sync.py watch' -WorkingDirectory (Join-Path $here "sync") -WindowStyle Minimized
}

# 2. Website, als hij nog niet draait.
if (Test-Port) {
  Write-Host "  Website draait al."
} else {
  Write-Host "  Website starten (eigen venster, geminimaliseerd)."
  Start-Process cmd -ArgumentList '/k', 'title FM Assistent website && npm run dev -- -H 127.0.0.1 -p 3000' -WorkingDirectory $here -WindowStyle Minimized
  $deadline = (Get-Date).AddSeconds(120)
  while (-not (Test-Port)) {
    if ((Get-Date) -gt $deadline) {
      Write-Host ""
      Write-Host "De website start niet binnen 2 minuten. Open het venster 'FM Assistent website' op de taakbalk voor de foutmelding." -ForegroundColor Red
      Read-Host "Druk op Enter om te sluiten"
      exit 1
    }
    Start-Sleep -Milliseconds 500
  }
}

# 3. Wachten tot de eerste pagina klaar is (de eerste keer compileert Next.js hem), dan pas de browser.
Write-Host "  Eerste pagina klaarmaken..."
$deadline = (Get-Date).AddSeconds(120)
while (-not (Test-Site)) {
  if ((Get-Date) -gt $deadline) { break }
  Start-Sleep -Seconds 1
}
Start-Process $page
