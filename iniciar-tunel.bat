@echo off
setlocal
chcp 65001 >nul
title Gincana Revellion - Acesso pela internet (tunel)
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

set "CLOUDFLARED=ferramentas\cloudflared.exe"
if not exist "%CLOUDFLARED%" (
  echo.
  echo Baixando o tunel Cloudflare ^(cloudflared^), aguarde...
  if not exist "ferramentas" mkdir "ferramentas"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'ferramentas\cloudflared.exe' -UseBasicParsing } catch { exit 1 }"
  if errorlevel 1 (
    echo.
    echo Nao foi possivel baixar o cloudflared automaticamente.
    echo Baixe manualmente em:
    echo   https://github.com/cloudflare/cloudflared/releases/latest
    echo Arquivo: cloudflared-windows-amd64.exe
    echo Salve dentro da pasta "ferramentas" com o nome cloudflared.exe
    echo.
    pause
    exit /b 1
  )
)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8080/api/estado' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if errorlevel 1 (
  echo.
  echo Iniciando o servidor da Gincana Revellion...
  start "Gincana Revellion - servidor" /min %PY_CMD% servidor.py --host 127.0.0.1 --porta 8080
  timeout /t 2 /nobreak >nul
) else (
  echo.
  echo Servidor local ja esta rodando na porta 8080.
)

echo.
echo ============================================================
echo   Acesso de fora de casa (tunel Cloudflare)
echo ============================================================
echo   Quando aparecer abaixo um endereco parecido com
echo   https://alguma-coisa-trycloudflare.com
echo   e esse o link para abrir no celular/outro lugar.
echo.
echo   - O site publico:       https://...trycloudflare.com/
echo   - Painel administrativo: https://...trycloudflare.com/admin.html
echo   - Deixe ESTA janela aberta enquanto estiver fora.
echo   - O endereco muda cada vez que o tunel for aberto.
echo   - Para encerrar, feche esta janela.
echo ============================================================
echo.

"%CLOUDFLARED%" tunnel --url http://127.0.0.1:8080 --no-autoupdate
echo.
echo Tunel encerrado. O servidor local pode continuar aberto na outra janela.
pause
endlocal
