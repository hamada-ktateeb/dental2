!macro customInstall
  WriteRegStr HKCU "Software\UAEDentalERP" "Publisher" "Hamada Gomaa"
  WriteRegStr HKCU "Software\UAEDentalERP" "Version" "5.0.0"
  ; Create Taskbar Quick Launch / Pin attempt via PowerShell helper
  nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut(\"$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\UAE Dental Clinic ERP.lnk\"); $s.TargetPath=\"$INSTDIR\UAE Dental Clinic ERP.exe\"; $s.IconLocation=\"$INSTDIR\UAE Dental Clinic ERP.exe,0\"; $s.Save()"'
!macroend
!macro customUnInstall
  Delete "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\UAE Dental Clinic ERP.lnk"
  DeleteRegKey HKCU "Software\UAEDentalERP"
!macroend
