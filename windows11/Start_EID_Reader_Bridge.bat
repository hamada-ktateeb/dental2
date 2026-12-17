@echo off
chcp 65001 >nul
title UAE Emirates ID Smart Card Reader Bridge
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js 18+ is required.
  pause
  exit /b 1
)
node "%~dp0..\backend\eid-reader-bridge.js"
pause
