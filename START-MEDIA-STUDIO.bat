@echo off
title Epic OS · Media Studio
cd /d "%~dp0"

echo.
echo  ========================================
echo   Epic OS Media Studio  (media-pool)
echo   Folder: %CD%
echo  ========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo  ERROR: Node.js not found. Install from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo  First run — installing packages...
  call npm install
  if errorlevel 1 (
    echo  npm install failed.
    pause
    exit /b 1
  )
  echo.
)

echo  Starting studio at http://localhost:3000
echo  Admin:  http://localhost:3000/admin  ^(local: admin or epic^)
echo.
echo  Keep this window open while you work.
echo  Press Ctrl+C to stop.
echo.

start "" "http://localhost:3000"

call npm run dev
echo.
echo  Server stopped.
pause
