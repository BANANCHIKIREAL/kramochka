@echo off
cd /d "%~dp0"
echo Kramochka - http://127.0.0.1:4173/
node server.mjs
if errorlevel 1 pause
