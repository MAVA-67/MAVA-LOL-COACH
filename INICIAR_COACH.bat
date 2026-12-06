@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
    echo Instalando dependencias y Electron por primera vez...
    call npm ci
    node node_modules\electron\install.js
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CREAR_ACCESO_DIRECTO.ps1" >nul 2>&1
)
set "ELECTRON_RUN_AS_NODE="
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit
