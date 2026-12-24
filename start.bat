@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Starting Antigravity Resume Studio on http://127.0.0.1:4173 ...
start "" "http://127.0.0.1:4173"
node server.mjs
pause
