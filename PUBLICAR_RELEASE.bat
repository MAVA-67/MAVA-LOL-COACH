@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================================
echo   MAVA LoL Coach - Publicar Release en GitHub
echo   Repo: https://github.com/MAVA-67/MAVA-LOL-COACH
echo ============================================================
echo.

for /f "delims=" %%V in ('node -e "console.log(require('./package.json').version)"') do set "CUR_VER=%%V"
echo Version actual en package.json: v%CUR_VER%
set /p "NEW_VER=Introduce la nueva version para el release (Enter para usar %CUR_VER%): "
if "%NEW_VER%"=="" set "NEW_VER=%CUR_VER%"
set "NEW_VER=%NEW_VER:v=%"
set "TAG=v%NEW_VER%"

if not "%NEW_VER%"=="%CUR_VER%" (
    echo Actualizando version a %NEW_VER% en package.json, package-lock.json e index.html...
    call npm version %NEW_VER% --no-git-tag-version --allow-same-version
    node -e "const fs=require('fs');const h=fs.readFileSync('public/index.html','utf8').replace(/(id=\"appVersionLabel\"[^>]*>)v[^<]+/,'$1v%NEW_VER%').replace(/(id=\"settingsCurrentVersion\"[^>]*>)v[^<]+/,'$1v%NEW_VER%');fs.writeFileSync('public/index.html',h);"
)

echo.
echo [1/4] Verificando sintaxis del proyecto...
call npm run check
if errorlevel 1 (
    echo [ERROR] Fallo npm run check. Release cancelado.
    pause
    exit /b 1
)

echo.
echo [2/4] Sincronizando rama main...
git pull --rebase --autostash origin main
if errorlevel 1 (
    echo [ERROR] No se pudo sincronizar con origin/main.
    pause
    exit /b 1
)

git add -A
git diff --cached --quiet
if errorlevel 1 (
    git commit -m "Release %TAG%"
)
git push origin main
if errorlevel 1 (
    echo [ERROR] No se pudo subir a origin/main.
    pause
    exit /b 1
)

echo.
echo [3/4] Creando y subiendo tag %TAG%...
git tag -f "%TAG%"
git push -f origin "%TAG%"
if errorlevel 1 (
    echo [ERROR] No se pudo subir el tag %TAG%.
    pause
    exit /b 1
)

echo.
echo [4/4] Listo! GitHub Actions compilara el .exe en:
echo   https://github.com/MAVA-67/MAVA-LOL-COACH/actions
echo   Y lo publicara en Releases automaticamente como %TAG%.
pause
