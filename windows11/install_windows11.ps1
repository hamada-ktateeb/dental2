# UAE Dental Clinic ERP — Windows 11 Installer with Unlimited Disk Database Setup
$ErrorActionPreference = "Stop"
try {
  $ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
  $PackageRoot = Split-Path -Parent $ScriptDir
  $InstallDir = "C:\UAE_Dental_ERP"

  Write-Host "==========================================================" -ForegroundColor Cyan
  Write-Host "  Installing UAE Dental Clinic ERP to $InstallDir ..." -ForegroundColor Cyan
  Write-Host "==========================================================" -ForegroundColor Cyan

  if (-not (Test-Path "$PackageRoot\frontend\index.html")) {
    throw "Cannot find frontend\index.html! Please EXTRACT the full ZIP file first before running the installer."
  }

  # 1. Choose unlimited disk Database folder (default: C:\UAE_Dental_ERP\Data)
  $DefaultDbDir = "$InstallDir\Data"
  Write-Host ""
  $CustomDb = Read-Host "Enter Database storage folder (Press Enter for default: $DefaultDbDir)"
  $DbDir = if ([string]::IsNullOrWhiteSpace($CustomDb)) { $DefaultDbDir } else { $CustomDb.Trim() }

  # 2. Copy full app & create disk Database + config folders
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  New-Item -ItemType Directory -Force -Path $DbDir | Out-Null
  New-Item -ItemType Directory -Force -Path "$InstallDir\config" | Out-Null
  # Safe Upgrade: preserve existing clinic Data/ and config/ with timestamped snapshot before updating binaries
  $BackupDir = Join-Path $DbDir ("PreUpdate_Backup_" + (Get-Date -Format "yyyyMMdd_HHmmss"))
  if (Test-Path (Join-Path $DbDir "clinic_db.json")) {
    New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
    Copy-Item -Path "$DbDir\*" -Destination $BackupDir -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "[SAFE MERGE] Existing database backed up to: $BackupDir" -ForegroundColor Yellow
  }
  Copy-Item -Path "$PackageRoot\*" -Destination $InstallDir -Recurse -Force -Exclude "Data","config"

  $DbConfig = @{
    engine = "DISK_FILE_AND_POSTGRESQL_16_READY"
    dataDir = $DbDir
    dbFile = (Join-Path $DbDir "clinic_db.json")
    postgresqlSchema = "$InstallDir\database\schema_scale_millions.sql"
    configuredAt = (Get-Date).ToString("s")
    developer = "Hamada gomaa - 0541920926"
  } | ConvertTo-Json -Depth 4
  Set-Content -Path "$InstallDir\config\database-path.json" -Value $DbConfig -Encoding UTF8

  # 3. Create dedicated Windows launcher that passes the custom --db-path to the LAN/Disk DB Server
  $ServerLauncher = "$InstallDir\windows11\Start_Clinic_Server_Configured.bat"
  $LauncherContent = @"
@echo off
chcp 65001 >nul
echo Starting UAE Dental ERP Unlimited Disk Database Server...
echo Data Directory: $DbDir
node "%~dp0..\backend\lan-sync-server.js" --db-path "$DbDir\clinic_db.json"
pause
"@
  Set-Content -Path $ServerLauncher -Value $LauncherContent -Encoding ASCII

  $AppHtml = "$InstallDir\frontend\index.html"
  $IconPath = "$InstallDir\windows11\assets\icon.ico"

  # 4. Detect standalone app window host (Edge WebView / Chrome app mode)
  $Browser = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  if (-not (Test-Path $Browser)) { $Browser = "${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe" }
  if (-not (Test-Path $Browser)) { $Browser = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe" }
  if (-not (Test-Path $Browser)) { throw "WebView/Edge runtime not found on this Windows PC." }

  $AppUrl = "file:///" + ($AppHtml -replace "\\", "/")
  $Args = "--app=`"$AppUrl`" --window-size=1440,900"

  # 5. Create Real Desktop Shortcuts with Custom .ICO
  $DesktopDir = [Environment]::GetFolderPath("Desktop")
  $Shell = New-Object -ComObject WScript.Shell

  $DesktopLnk = Join-Path $DesktopDir "UAE Dental Clinic ERP.lnk"
  $sc = $Shell.CreateShortcut($DesktopLnk)
  $sc.TargetPath = $Browser
  $sc.Arguments = $Args
  $sc.WorkingDirectory = $InstallDir
  if (Test-Path $IconPath) { $sc.IconLocation = "$IconPath,0" }
  $sc.Description = "UAE Dental Clinic Management & ERP System (Hamada gomaa - 0541920926)"
  $sc.Save()

  $DbLnk = Join-Path $DesktopDir "UAE Dental DB Server.lnk"
  $scDb = $Shell.CreateShortcut($DbLnk)
  $scDb.TargetPath = $ServerLauncher
  $scDb.WorkingDirectory = "$InstallDir\windows11"
  if (Test-Path $IconPath) { $scDb.IconLocation = "$IconPath,0" }
  $scDb.Description = "Start Unlimited Disk Database & Multi-Device LAN Sync Server"
  $scDb.Save()

  # 6. Create Start Menu Shortcut
  $StartDir = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs"
  $StartLnk = Join-Path $StartDir "UAE Dental Clinic ERP.lnk"
  $sc2 = $Shell.CreateShortcut($StartLnk)
  $sc2.TargetPath = $Browser
  $sc2.Arguments = $Args
  $sc2.WorkingDirectory = $InstallDir
  if (Test-Path $IconPath) { $sc2.IconLocation = "$IconPath,0" }
  $sc2.Save()

  # 7. Refresh Windows 11 Desktop Icon Cache
  Start-Process "ie4uinit.exe" -ArgumentList "-show" -NoNewWindow -Wait

  Write-Host ""
  Write-Host "[SUCCESS] Installed to: $InstallDir" -ForegroundColor Green
  Write-Host "[SUCCESS] Unlimited Disk Database Folder: $DbDir" -ForegroundColor Green
  Write-Host "[SUCCESS] Desktop icons created: UAE Dental Clinic ERP & UAE Dental DB Server" -ForegroundColor Green
  Write-Host "[TIP] For multi-million record scale in production, connect PostgreSQL 16 using: $InstallDir\database\schema_scale_millions.sql" -ForegroundColor Yellow
  Write-Host "[TIP] To pin to Windows 11 Taskbar: right-click the Desktop icon -> Show more options -> Pin to taskbar." -ForegroundColor Yellow
  Start-Process $Browser -ArgumentList $Args
} catch {
  Write-Host "[ERROR] $_" -ForegroundColor Red
  Read-Host "Press Enter to close"
  exit 1
}
