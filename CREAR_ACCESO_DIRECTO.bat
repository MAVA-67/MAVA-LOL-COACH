@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CREAR_ACCESO_DIRECTO.ps1"
if errorlevel 1 (
    echo [ERROR] No se pudieron crear los accesos directos.
    pause
    exit /b 1
)
echo.
echo Listo. Ya tienes "MAVA LoL Coach" con su icono en el Escritorio y Menu Inicio.
echo Puedes hacer clic derecho sobre el icono para "Anclar a la barra de tareas".
pause
