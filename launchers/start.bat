@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Agent Head Office - 3D AI Agent Office

cd /d "%~dp0.."

echo ========================================
echo   Agent Head Office - 3D AI Agent Office
echo ========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found. Please install Node.js 20+: https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/2] Installing dependencies ^(npm install^)...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

if not exist "dist\server\server\index.js" (
    echo [2/2] Building application ^(npm run build^)...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Build failed.
        pause
        exit /b 1
    )
)

:: Stop any stale server listening on port 1453
for /f "tokens=5" %%P in ('netstat -ano 2^>nul ^| findstr ":1453 " ^| findstr "LISTENING"') do (
    if not "%%P"=="0" (
        echo Stopping previous server on port 1453 ^(PID %%P^)...
        taskkill /PID %%P /F >nul 2>&1
        timeout /t 1 /nobreak >nul
    )
)

set PORT=1453
echo Starting server: http://localhost:1453
echo Opening browser in 2 seconds...
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:1453"
node "dist\server\server\index.js"

if errorlevel 1 (
    echo.
    echo [ERROR] Server exited unexpectedly.
    pause
)
