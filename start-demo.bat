@echo off
rem ============================================================
rem  Glass Factory Digital Twin - One-Click Demo Launcher
rem  (Windows / 一键启动演示服务)
rem  Requirements: Node.js 18+ (https://nodejs.org)
rem ============================================================
setlocal
cd /d "%~dp0"

set "PORT=8080"
if not "%PORT_ENV%"=="" set "PORT=%PORT_ENV%"

rem --- 1. check Node.js ---
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js 18+ first.
  echo [ERROR] Download: https://nodejs.org/
  pause
  exit /b 1
)

rem --- 2. ensure dist exists (build once if missing) ---
if not exist "dist\index.html" (
  echo [INFO] dist not found, running build...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Build failed. Check the error above.
    pause
    exit /b 1
  )
)

rem --- 3. start static server in a new console window ---
echo [INFO] Starting demo server on http://127.0.0.1:%PORT%/
echo [INFO] Keep this window open; press Ctrl+C to stop.
start "Glass Factory Twin - Demo Server" cmd /k "node scripts\serve.mjs"

rem --- 4. wait a moment, then open browser ---
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:%PORT%/"

endlocal
