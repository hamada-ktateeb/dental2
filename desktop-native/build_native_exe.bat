@echo off
chcp 65001 >nul
echo =====================================================================
echo   Building Standalone Native Windows 11 Executable (.exe / .msi)
echo   UAE Dental Clinic Management & ERP System
echo =====================================================================
where cargo >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Rust toolchain not found. Install from https://rustup.rs/
  pause
  exit /b 1
)
where npx >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js not found. Install LTS from https://nodejs.org/
  pause
  exit /b 1
)
cd /d "%~dp0"
npx @tauri-apps/cli@2 build
echo.
echo [DONE] Standalone installer created under:
echo   desktop-native\src-tauri\target\release\bundle\nsis\
echo   desktop-native\src-tauri\target\release\bundle\msi\
pause
