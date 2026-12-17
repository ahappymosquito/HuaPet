; 安装当前用户的 HuaPet，卸载时清理本安装路径的登录启动项并保留用户数据。
Unicode true
RequestExecutionLevel user
Name "HuaPet"
OutFile "..\release\版本存档\${VERSION}\HuaPet-Setup-x64-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\HuaPet-Pajamas"
Icon "..\dist\icon.ico"
UninstallIcon "..\dist\icon.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "HuaPet"
VIAddVersionKey "CompanyName" "HuaPet"
VIAddVersionKey "FileDescription" "HuaPet 安装程序"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "HuaPet"
SetCompressor /SOLID zlib
CRCCheck force
ShowInstDetails nevershow
AutoCloseWindow true
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
LoadLanguageFile "${NSISDIR}\Contrib\Language files\SimpChinese.nlf"
!define REG "Software\Microsoft\Windows\CurrentVersion\Uninstall\HuaPet-Pajamas"
!macro ensureClosed
 SetShellVarContext current
 StrCpy $INSTDIR "$LOCALAPPDATA\Programs\HuaPet-Pajamas"
 IfFileExists "$INSTDIR\HuaPet.exe" 0 ready
 ClearErrors
 FileOpen $0 "$INSTDIR\HuaPet.exe" a
 IfErrors running
 FileClose $0
 Goto ready
 running:
 MessageBox MB_OK|MB_ICONSTOP "请先从托盘退出 HuaPet，再重试。" /SD IDOK
 Abort
 ready:
!macroend
Function .onInit
 !insertmacro ensureClosed
FunctionEnd
Function un.onInit
 !insertmacro ensureClosed
FunctionEnd
Section
 SetOutPath "$INSTDIR"
 File /r "..\out\HuaPet-win32-x64\*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortCut "$SMPROGRAMS\HuaPet.lnk" "$INSTDIR\HuaPet.exe"
 CreateShortCut "$DESKTOP\HuaPet.lnk" "$INSTDIR\HuaPet.exe"
 WriteRegStr HKCU "${REG}" "DisplayName" "HuaPet"
 WriteRegStr HKCU "${REG}" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "${REG}" "Publisher" "HuaPet"
 WriteRegStr HKCU "${REG}" "DisplayIcon" "$INSTDIR\HuaPet.exe"
 WriteRegStr HKCU "${REG}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegDWORD HKCU "${REG}" "NoModify" 1
 WriteRegDWORD HKCU "${REG}" "NoRepair" 1
 IfSilent done
 Exec '"$INSTDIR\HuaPet.exe"'
 done:
SectionEnd
Section "Uninstall"
 ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "HuaPet"
 StrCmp $0 '"$INSTDIR\HuaPet.exe"' clearStartup
 StrCmp $0 "$INSTDIR\HuaPet.exe" clearStartup keepStartup
 clearStartup:
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "HuaPet"
 keepStartup:
 Delete "$DESKTOP\HuaPet.lnk"
 Delete "$SMPROGRAMS\HuaPet.lnk"
 DeleteRegKey HKCU "${REG}"
 !include "..\out\desktop-files.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
