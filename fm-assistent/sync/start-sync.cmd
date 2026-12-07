@echo off
rem Start de FM-sync: houdt je games-map in de gaten en zet elke nieuwe save in Supabase.
rem Dubbelklik dit bestand voordat je FM start, of zet een snelkoppeling in je Opstarten-map
rem (Win+R, shell:startup).
cd /d "%~dp0"
title FM Assistent sync
uv run fm_sync.py watch
pause
