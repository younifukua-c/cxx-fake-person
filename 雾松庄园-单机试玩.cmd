@echo off
setlocal
cd /d "%~dp0"
node tools\play-local.mjs
if errorlevel 1 pause
