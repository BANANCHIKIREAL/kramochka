@echo off
cd /d "%~dp0"
set "PORT=8082"
echo Kramochka - http://localhost:8082/
node server.mjs
if errorlevel 1 pause
