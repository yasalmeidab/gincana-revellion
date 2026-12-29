@echo off
setlocal
chcp 65001 >nul
title Gincana Revellion - Servidor local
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

echo Iniciando o servidor da Gincana Revellion...
echo.
%PY_CMD% servidor.py %*
echo.
echo O servidor foi encerrado. Se apareceu algum erro, veja a mensagem acima.
pause
endlocal
