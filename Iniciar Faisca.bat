@echo off
title Faisca Studio
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js 20+ em https://nodejs.org & pause & exit /b)
where ffmpeg >nul 2>nul || (echo Instale o ffmpeg e coloque no PATH: https://www.gyan.dev/ffmpeg/builds/ & pause & exit /b)
if not exist node_modules call npm install
node server.js
pause
