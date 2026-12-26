@echo off
title Restart Antigravity with GeminiGlass
echo [1/3] Closing Antigravity windows...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$procs = @(Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue); foreach ($p in $procs) { if ($p.MainWindowHandle -ne 0) { [void]$p.CloseMainWindow() } }; $d = (Get-Date).AddSeconds(4); while ((Get-Date) -lt $d -and @(Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue).Count -gt 0) { Start-Sleep -Milliseconds 250 }"

powershell -NoProfile -ExecutionPolicy Bypass -Command "if (@(Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue).Count -gt 0) { exit 2 } else { exit 0 }"
if errorlevel 2 (
  echo.
  echo [2/3] Antigravity is still running in the background / system tray.
  set /p FORCE_KILL="Stop remaining Antigravity background process(es) and relaunch? [Y/n]: "
  if /i "%FORCE_KILL%"=="n" (
    echo Cancelled. Quit Antigravity from system tray, then run Launch-Antigravity-Glass.cmd.
    pause
    exit /b 1
  )
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep -Milliseconds 800"
)

echo [3/3] Launching Antigravity with GeminiGlass frosted sidebar...
wscript.exe //B //NoLogo "%~dp0Launch-Antigravity-Glass.vbs"
