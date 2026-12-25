@echo off
chcp 65001 >nul
title Aritk Sanal Ofis - Sunucu

echo ========================================
echo   Aritk Sanal Ofis - 3D Ajan Ofisi
echo ========================================
echo Sunucu baslatiliyor... (Port 1453)
echo Dashboard: http://localhost:1453
echo.

cd /d "%~dp0"

:: Kontrol et: 1453 portu zaten kullaniliyorsa yeni sunucu baslatma
netstat -ano | findstr ":1453" | findstr "LISTENING" >nul
if %errorlevel% equ 0 (
    echo UYARI: Port 1453 zaten kullanilmakta. Mevcut sunucu calisiyor.
    echo Tarayiciya git: http://localhost:1453
    goto :pause
)

set PORT=1453
node dist/server/server/index.js

:pause
echo.
echo Sunucu durduruldu. Kapatmak icin bir tusa basiniz...
pause >nul
