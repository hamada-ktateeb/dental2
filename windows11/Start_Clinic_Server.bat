@echo off
chcp 65001 >nul
title UAE Dental Clinic ERP - Multi-Device Clinic Sync Server
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js 18+ is required to run the Multi-Device Clinic Server.
  echo Download from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
node "%~dp0..\backend\lan-sync-server.js"
pause
