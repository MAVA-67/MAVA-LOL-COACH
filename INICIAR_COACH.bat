@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
    echo Instalando dependencias y Electron por primera vez...
    call npm ci
    node node_modules\electron\install.js
)
start "" wscript.exe "%~dp0MAVA Coach Desktop.vbs"
exit
