@echo off
chcp 65001 >nul
echo ========================================================================
echo   UAE Dental Clinic Management & ERP System v4.0 — Windows 11 .EXE Builder
echo   Registered & Developed by: Hamada Gomaa
echo ========================================================================
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js 18+ is required to build the standalone .exe installer.
  echo Download from https://nodejs.org/ and re-run this script.
  pause
  exit /b 1
)
echo [1/3] Running automated backend & security verification tests...
node --test ..\backend\tests\integration.test.js
if %errorlevel% neq 0 (
  echo [ERROR] Verification tests failed. Aborting build.
  pause
  exit /b 1
)
echo [2/3] Installing Windows 11 desktop build dependencies...
call npm install
echo [3/3] Compiling signed-ready Windows 11 NSIS Setup (.exe) & Portable (.exe)...
call npm run build:win
echo.
echo [SUCCESS] Installer generated under windows11\dist\UAE_Dental_ERP_Setup_4.0.0_x64.exe
pause
