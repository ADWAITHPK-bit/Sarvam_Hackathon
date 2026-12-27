@echo off
cd /d "%~dp0"
node "%~dp0scripts\local-app.mjs" start
if errorlevel 1 pause
