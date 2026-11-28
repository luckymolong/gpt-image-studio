@echo off
title GPT Image Studio

cd /d "%~dp0"

set "APPEXE=%~dp0dist\GPT Image Studio-win32-x64\GPT Image Studio.exe"

if exist "%APPEXE%" (
    echo Starting packaged GPT Image Studio ...
    start "" "%APPEXE%"
    goto :end
)

where node >nul 2>nul
if errorlevel 1 (
    echo [Error] Node.js not found, and no packaged build at dist\GPT Image Studio-win32-x64\
    echo Please install Node.js, then run: npm install ^&^& npm run package
    pause
    exit /b 1
)

if not exist "%~dp0node_modules" (
    echo Installing dependencies (first run) ...
    call npm install --no-audit --no-fund
)

echo Starting GPT Image Studio from source ...
call npx electron .

:end
