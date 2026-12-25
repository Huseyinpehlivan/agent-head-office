@echo off
cd /d "%~dp0.."
echo Creating "HeadOffice" Start/Stop shortcut on Desktop...
node "scripts\install-shortcut.mjs" install
echo.
pause
