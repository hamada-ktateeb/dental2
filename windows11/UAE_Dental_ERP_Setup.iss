; UAE Dental Clinic Management & ERP System v4.0 — Inno Setup Script
; Registered & Developed by: Hamada Gomaa
[Setup]
AppName=UAE Dental Clinic ERP — Hamada Gomaa
AppVersion=4.0.0
AppPublisher=Hamada Gomaa
DefaultDirName={autopf}\UAE Dental ERP
DefaultGroupName=UAE Dental ERP
OutputDir=dist
OutputBaseFilename=UAE_Dental_ERP_Setup_4.0.0_x64
Compression=lzma2
SolidCompression=yes
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern

[Files]
Source: "dist\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\UAE Dental ERP"; Filename: "{app}\UAE Dental ERP.exe"
Name: "{autodesktop}\UAE Dental ERP"; Filename: "{app}\UAE Dental ERP.exe"

[Run]
Filename: "{app}\UAE Dental ERP.exe"; Description: "Launch UAE Dental ERP"; Flags: nowait postinstall skipifsilent
