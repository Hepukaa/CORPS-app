@echo off
setlocal
echo Rebuilding 3G3 ^& CORPS Workbench desktop app...
call "%~dp0Start-PC.bat" --rebuild
exit /b %errorlevel%
