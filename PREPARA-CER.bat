@echo off
setlocal
cd /d "%~dp0"
title Preparazione CER - Riparto TIP

echo ============================================
echo  Preparazione CER - Riparto TIP sul PC
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js non e' installato.
  echo Installa Node.js 20 o successivo da https://nodejs.org
  echo Poi esegui di nuovo questo file.
  pause
  exit /b 1
)

echo Installazione delle dipendenze in corso...
echo La prima preparazione richiede una connessione a Internet.
echo.
call npm install
if errorlevel 1 (
  echo.
  echo Installazione non riuscita. Controlla la connessione e riprova.
  pause
  exit /b 1
)

call node scripts\local-setup.mjs
if errorlevel 1 (
  echo.
  echo Preparazione non riuscita.
  pause
  exit /b 1
)

echo.
echo Ora puoi avviare il programma con AVVIA-CER.bat.
pause