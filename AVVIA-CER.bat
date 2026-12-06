@echo off
setlocal
cd /d "%~dp0"
title CER - Riparto TIP

if not exist node_modules (
  echo Dipendenze non trovate. Esegui prima PREPARA-CER.bat.
  pause
  exit /b 1
)
if not exist .next (
  echo Applicazione non preparata. Esegui prima PREPARA-CER.bat.
  pause
  exit /b 1
)

node scripts\local-start.mjs

echo.
echo L'applicazione e' stata chiusa.
pause