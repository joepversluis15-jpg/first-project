@echo off
rem Stopt de FM Assistent (sync en website op de achtergrond).
start "" conhost.exe --headless powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-fm.ps1"
