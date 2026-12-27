@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Thợ Việt Local JS
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Cần cài Node.js 22 trở lên trước khi mở ứng dụng.
  echo Tải tại https://nodejs.org/
  pause
  exit /b 1
)
node -e "if(Number(process.versions.node.split('.')[0]) < 22)process.exit(1)"
if %errorlevel% neq 0 (
  echo Cần nâng Node.js lên phiên bản 22 trở lên.
  pause
  exit /b 1
)
node dist/server.cjs
pause
