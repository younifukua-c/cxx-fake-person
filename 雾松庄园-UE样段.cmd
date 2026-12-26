@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo Pineveil - UE 5.9 - local development study
echo Click ground to walk. Double-click to hurry. Right-click to stop.
echo Click the cup on the dining table to drink. Wheel to zoom.
echo Home: overview    R: follow    K: save in memory    L: load    Esc: exit
node tools\ue-daily.mjs play
if errorlevel 1 pause
