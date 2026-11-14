@echo off
rem Starts ocypus-screen in the background (if not running yet) and opens the editor.
cd /d "%~dp0"
wscript "scripts\run-hidden.vbs"
timeout /t 3 /nobreak > nul
start "" http://localhost:8090
