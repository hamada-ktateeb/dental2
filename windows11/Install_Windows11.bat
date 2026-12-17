@echo off
chcp 65001 >nul
echo Running UAE Dental Clinic ERP Windows 11 Installer...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install_windows11.ps1"
pause
