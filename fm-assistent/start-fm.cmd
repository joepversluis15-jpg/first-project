@echo off
rem Start de FM Assistent op deze pc: de sync en de website, elk in een eigen venster op de taakbalk.
rem De site is alleen bereikbaar op deze pc: http://127.0.0.1:3000
rem Dubbelklikken als hij al draait is veilig: dan gaat alleen de browser open.
rem Stoppen: sluit de vensters "FM Assistent website" en "FM Assistent sync".
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-fm.ps1"
