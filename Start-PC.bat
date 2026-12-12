@echo off
setlocal
cd /d "%~dp0"

set "REBUILD_FLAG="
if /I "%~1"=="--rebuild" set "REBUILD_FLAG=--rebuild"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found on PATH. Please install Node.js 20+ from https://nodejs.org/
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found on PATH. Please install Node.js 20+ from https://nodejs.org/
  pause
  exit /b 1
)

set "NEED_INSTALL=0"
set "NEED_DESKTOP_SETUP=0"
set "NEED_BUILD=0"

for /f "usebackq tokens=1,2 delims==" %%A in (`node "scripts\check-desktop-build.cjs" %REBUILD_FLAG%`) do (
  set "%%A=%%B"
)
if errorlevel 1 (
  echo [ERROR] Failed to inspect desktop build state.
  pause
  exit /b 1
)

if "%NEED_INSTALL%"=="1" (
  echo Installing app dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed. Fix the error above and re-run Start-PC.bat.
    pause
    exit /b 1
  )
  node "scripts\check-desktop-build.cjs" --touch-root
)

if "%NEED_DESKTOP_SETUP%"=="1" (
  echo Installing native desktop runtime...
  call npm run desktop:setup
  if errorlevel 1 (
    echo [ERROR] Desktop runtime setup failed.
    pause
    exit /b 1
  )
  node "scripts\check-desktop-build.cjs" --touch-electron
)

if "%NEED_BUILD%"=="1" (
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

if not exist "electron\node_modules\.bin\electron.cmd" (
  echo [ERROR] Electron runtime is missing. Run "Rebuild Desktop App.bat" to repair.
  pause
  exit /b 1
)

call "electron\node_modules\.bin\electron.cmd" electron
if errorlevel 1 (
  echo [ERROR] Desktop app exited with an error.
  pause
  exit /b 1
)
