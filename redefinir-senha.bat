@echo off
setlocal
chcp 65001 >nul
title Gincana Revellion - Redefinir senha do admin
cd /d "%~dp0"

set "PY_CMD="
py -3 --version >nul 2>nul
if not errorlevel 1 set "PY_CMD=py -3"
if not defined PY_CMD (
  python --version >nul 2>nul
  if not errorlevel 1 set "PY_CMD=python"
)
if not defined PY_CMD (
  echo.
  echo Python nao encontrado neste computador.
  echo Instale o Python 3 em https://www.python.org/downloads/
  echo Na instalacao, marque a opcao "Add Python to PATH".
  echo.
  pause
  exit /b 1
)

echo ============================================================
echo   Gincana Revellion - Redefinir senha do administrador
echo ============================================================
echo.
echo IMPORTANTE: feche a janela preta do servidor (iniciar-servidor.bat) antes.
echo.
set "NOVA="
set /p "NOVA=Nova palavra-chave (minimo 6 caracteres) ou Enter para backinblack: "
if not defined NOVA set "NOVA=backinblack"
echo.
%PY_CMD% servidor.py --redefinir-senha "%NOVA%"
echo.
echo Depois e so abrir o servidor de novo e entrar no painel com a nova palavra-chave.
pause
endlocal
