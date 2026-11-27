@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ==================================================
echo   MAVA LoL Coach - Sincronizacion con GitHub
echo ==================================================
echo.

if not exist ".git" (
    echo [ERROR] No hay repositorio Git inicializado aqui.
    pause
    exit /b 1
)

for /f "delims=" %%R in ('git remote get-url origin 2^>nul') do set "REMOTE_URL=%%R"
if "%REMOTE_URL%"=="" (
    echo [AVISO] Aun no hay un repositorio de GitHub conectado ^(remote "origin"^).
    echo Crea un repositorio privado en https://github.com/new y luego ejecuta:
    echo   git remote add origin https://github.com/TU_USUARIO/TU_REPO.git
    echo   git push -u origin main
    echo.
    pause
    exit /b 1
)

for /f "delims=" %%H in ('git rev-parse HEAD 2^>nul') do set "BEFORE_REV=%%H"
echo [1/4] Descargando cambios desde GitHub ^(%REMOTE_URL%^)...
git pull --rebase --autostash origin main
if errorlevel 1 (
    echo.
    echo [ERROR] Hubo un conflicto o fallo al bajar cambios de GitHub.
    pause
    exit /b 1
)
for /f "delims=" %%H in ('git rev-parse HEAD 2^>nul') do set "AFTER_REV=%%H"

set "NEED_INSTALL=0"
if not exist "node_modules\electron\dist\electron.exe" set "NEED_INSTALL=1"
if not exist "node_modules\@google\genai\package.json" set "NEED_INSTALL=1"
if not "%BEFORE_REV%"=="%AFTER_REV%" (
    git diff --name-only %BEFORE_REV% %AFTER_REV% | findstr /I "package-lock.json package.json" >nul && set "NEED_INSTALL=1"
)

echo.
echo [2/4] Comprobando dependencias y Electron...
if "%NEED_INSTALL%"=="1" (
    echo Instalando paquetes Node y Electron...
    call npm ci
    node node_modules\electron\install.js
) else (
    echo Dependencias OK.
)

echo.
echo [3/4] Comprobando cambios locales para subir...
git add -A
git diff --cached --quiet
if errorlevel 1 (
    for /f "tokens=1-3 delims=/ " %%a in ("%date%") do set "D=%%c-%%b-%%a"
    git commit -m "Sync MAVA Coach (%date% %time:~0,5%)"
    if errorlevel 1 (
        echo [AVISO] Configura tu nombre/email de Git antes de subir:
        echo   git config --global user.name "Tu Nombre"
        echo   git config --global user.email "tu@email.com"
        pause
        exit /b 1
    )
    echo [4/4] Subiendo cambios a GitHub...
    git push origin main
) else (
    echo [4/4] No hay cambios locales pendientes de subir.
)

echo.
echo Listo. Ambos ordenadores quedaran al dia con "SINCRONIZAR_GITHUB.bat".
pause
