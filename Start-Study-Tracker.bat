@echo off
setlocal
cd /d "%~dp0"
title Study Tracker
where npm.cmd >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 22 or newer with npm, then reopen this file.
 pause
 exit /b 1
)
if not exist node_modules\.bin\vite.cmd goto install
if exist node_modules\@electric-sql\pglite\package.json goto build
:install
echo Preparing Study Tracker dependencies from package-lock.json...
call npm.cmd ci
if errorlevel 1 goto failed
:build
echo Building Study Tracker for this folder's current configuration...
call npm.cmd run build
if errorlevel 1 goto failed
echo Keep this window open. Use Ctrl+C to stop the local server.
call npm.cmd run preview -- --host 127.0.0.1 --port 3000 --strictPort --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Launch stopped. See the message above. If port 3000 is busy, close the other Study Tracker server first.
pause
exit /b 1

