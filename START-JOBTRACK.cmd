@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
echo.
echo     JobTrack - automatic setup
echo     This runs the upgraded project without changing your original folder.
echo.
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is missing. Install Node.js 22.12 or newer, then reopen this file.
  goto :failed
)
where npm >nul 2>&1
if errorlevel 1 (
  echo npm is missing. Reinstall Node.js.
  goto :failed
)
if exist "server\.env" goto :envready
if defined DATABASE_URL if defined JWT_SECRET goto :envready
if exist "..\JobTrack_Pakistan_International\server\.env" (
  echo Found your earlier Pakistan and international project environment.
  copy /y "..\JobTrack_Pakistan_International\server\.env" "server\.env" >nul
  if errorlevel 1 goto :failed
  goto :envready
)
if exist "..\JobTrack_Ready_To_Run\server\.env" (
  echo Found your previous upgraded project environment.
  copy /y "..\JobTrack_Ready_To_Run\server\.env" "server\.env" >nul
  if errorlevel 1 goto :failed
  goto :envready
)
if exist "..\fullstack\server\.env" (
  echo Found the existing JobTrack environment next to this folder.
  copy /y "..\fullstack\server\.env" "server\.env" >nul
  if errorlevel 1 goto :failed
  goto :envready
)
if exist "%USERPROFILE%\OneDrive\Desktop\fullstack\server\.env" (
  echo Found the existing JobTrack environment on your OneDrive Desktop.
  copy /y "%USERPROFILE%\OneDrive\Desktop\fullstack\server\.env" "server\.env" >nul
  if errorlevel 1 goto :failed
  goto :envready
)
if exist "%USERPROFILE%\Desktop\fullstack\server\.env" (
  echo Found the existing JobTrack environment on your Desktop.
  copy /y "%USERPROFILE%\Desktop\fullstack\server\.env" "server\.env" >nul
  if errorlevel 1 goto :failed
  goto :envready
)
echo Could not locate the original server environment automatically.
echo Copy ONLY your original server\.env file into this project's server folder.
echo Do not share the file or paste its contents anywhere.
goto :failed

:envready
echo Installing backend packages...
cd /d "%~dp0server"
call npm ci
if errorlevel 1 goto :failed
echo Preparing existing database (no data will be deleted)...
call npm run migrate:jobs
if errorlevel 1 goto :failed
echo Installing frontend packages...
cd /d "%~dp0jobtrack-react"
call npm ci
if errorlevel 1 goto :failed
echo Building frontend...
call npm run build
if errorlevel 1 goto :failed
echo Starting frontend and backend in separate windows...
start "JobTrack Backend" /D "%~dp0server" cmd /k "set PORT=3001&& set NODE_ENV=development&& npm run dev"
start "JobTrack Frontend" /D "%~dp0jobtrack-react" cmd /k "npm run dev -- --host 127.0.0.1 --open"
echo Done. Login with your existing account in the browser.
echo Keep both server windows open.
pause
exit /b 0

:failed
echo.
echo Setup stopped. Your original project is unchanged.
pause
exit /b 1
