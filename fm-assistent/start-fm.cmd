@echo off
rem Start de FM Assistent op deze pc: de sync (eigen venster) en de website.
rem De site is alleen bereikbaar op deze pc: http://127.0.0.1:3000
cd /d "%~dp0"
title FM Assistent
start "FM Assistent sync" cmd /k "cd /d "%~dp0sync" && uv run fm_sync.py watch"
start "" http://127.0.0.1:3000
npm run dev -- -H 127.0.0.1 -p 3000
