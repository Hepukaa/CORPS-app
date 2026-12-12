@echo off
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js / npm was not found on PATH. Please install Node.js 20+ from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules\.bin\vite.cmd" (
  echo Installing app dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed. Fix the error above and re-run Start-PC.bat.
    pause
    exit /b 1
  )
)

if not exist "electron\node_modules\.bin\electron.cmd" (
  echo Installing native desktop runtime...
  call npm run desktop:setup
  if errorlevel 1 (
    echo [ERROR] Desktop runtime setup failed.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Building application bundle...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Build failed. Cannot launch desktop app without dist\index.html.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [ERROR] dist\index.html is missing after build. Aborting launch.
  pause
  exit /b 1
)

call npm --prefix electron start
if errorlevel 1 (
  echo [ERROR] Desktop app exited with an error.
  pause
  exit /b 1
)
