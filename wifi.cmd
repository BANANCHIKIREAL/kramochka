@echo off
cd /d "%~dp0"
node server.mjs --wifi
if errorlevel 1 pause
