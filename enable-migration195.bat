@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title FPChat - Enable migration to fpchat.ru
cd /d "%~dp0" || exit /b 1
node "scripts\enable-migration195.cjs"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" echo [ERROR] Migration configuration failed. Check the installed FPChat folder.
if /I not "%FPCHAT_LAUNCH_NONINTERACTIVE%"=="1" pause
exit /b %RESULT%
