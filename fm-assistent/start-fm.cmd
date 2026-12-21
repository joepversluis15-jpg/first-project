@echo off
rem Start de FM Assistent op deze pc: sync en website onzichtbaar op de achtergrond, daarna de browser.
rem De site is alleen bereikbaar op deze pc: http://127.0.0.1:3000
rem Dubbelklikken als hij al draait is veilig: dan gaat alleen de browser open.
rem Stoppen: stop-fm.cmd (of de snelkoppeling "FM Assistent stoppen"). Logs: map logs\.
rem "start-fm.cmd dev" start de website in ontwikkelmodus (langzamer, maar met hot reload).
if /i "%~1"=="dev" (
  start "" conhost.exe --headless powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-fm.ps1" -Dev
) else (
  start "" conhost.exe --headless powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-fm.ps1"
)
