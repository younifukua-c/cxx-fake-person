@echo off
setlocal
powershell.exe -NoLogo -NoProfile -File "%~dp0..\tools\ue-preview.ps1" -Action Open
if errorlevel 1 (
  echo UE preview failed. See the message above.
  pause
  exit /b 1
)
endlocal
