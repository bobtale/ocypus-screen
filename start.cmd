@echo off
rem Starts ocypus-screen in the background and opens the editor.
cd /d "%~dp0"
start "ocypus-screen" /min cmd /c "node src\main.js > ocypus-screen.log 2>&1"
timeout /t 3 /nobreak > nul
start "" http://localhost:8090
