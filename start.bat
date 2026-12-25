@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Aritk Sanal Ofis - 3D Ajan Ofisi

cd /d "%~dp0"

echo ========================================
echo   Aritk Sanal Ofis - 3D Ajan Ofisi
echo ========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [HATA] Node.js bulunamadi. Lutfen Node.js 20+ kurun: https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/2] Bagimliliklar kuruluyor (npm install)...
    call npm install
    if errorlevel 1 (
        echo [HATA] npm install basarisiz oldu.
        pause
        exit /b 1
    )
)

if not exist "dist\server\server\index.js" (
    echo [2/2] Uygulama derleniyor (npm run build)...
    call npm run build
    if errorlevel 1 (
        echo [HATA] Derleme basarisiz oldu.
        pause
        exit /b 1
    )
)

:: Port 1453 uzerinde eski sunucu varsa temizce yeniden baslat
for /f "tokens=5" %%P in ('netstat -ano 2^>nul ^| findstr ":1453 " ^| findstr "LISTENING"') do (
    if not "%%P"=="0" (
        echo Port 1453 uzerindeki eski sunucu durduruluyor ^(PID %%P^)...
        taskkill /PID %%P /F >nul 2>&1
        timeout /t 1 /nobreak >nul
    )
)

set PORT=1453
echo Sunucu baslatiliyor: http://localhost:1453
echo Tarayici 2 saniye icinde otomatik acilacak...
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:1453"
node "dist\server\server\index.js"

if errorlevel 1 (
    echo.
    echo [HATA] Sunucu beklenmedik sekilde kapandi.
    pause
)
