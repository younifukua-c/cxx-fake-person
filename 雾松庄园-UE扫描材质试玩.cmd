@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo Pineveil Manor - interactive UE study - seven 8K material sets
echo Window resolution depends on your display. First launch may compile textures.
echo Only this study uses these settings. K/L saves are in memory until you exit.
echo Click the cup to drink. Click to walk, double-click to hurry, right-click to stop.
echo Wheel: zoom   Home: overview   R: follow   K/L: session save/load   Esc: quit
node tools\ue-daily.mjs play --resident --masters=Wood,Roof,Floor,Leather,Earth,Road,Stone
if errorlevel 1 pause
