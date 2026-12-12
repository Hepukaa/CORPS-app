@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules" (
  echo Installing app dependencies...
  call npm install
)
if not exist "electron\node_modules" (
  echo Installing native desktop runtime...
  call npm run desktop:setup
)
if not exist "dist\index.html" (
  echo Building application bundle...
  call npm run build
)
call npm --prefix electron start
