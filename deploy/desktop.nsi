; 按版本生成当前用户安装包，卸载仅移除分发文件并保留用户数据。
Unicode true
RequestExecutionLevel user
Name "花伴 · 睡衣小窝"
OutFile "..\release\版本存档\${VERSION}\HuaPet-Setup-x64-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\HuaPet-Pajamas"
Icon "..\dist\icon.ico"
UninstallIcon "..\dist\icon.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "花伴 · 睡衣小窝"
VIAddVersionKey "CompanyName" "HuaPet"
VIAddVersionKey "FileDescription" "花伴 · 睡衣小窝 安装程序"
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
 MessageBox MB_OK|MB_ICONSTOP "请先从托盘退出花伴，再重试。" /SD IDOK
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
 CreateShortCut "$SMPROGRAMS\花伴 · 睡衣小窝.lnk" "$INSTDIR\HuaPet.exe"
 CreateShortCut "$DESKTOP\花伴 · 睡衣小窝.lnk" "$INSTDIR\HuaPet.exe"
 WriteRegStr HKCU "${REG}" "DisplayName" "花伴 · 睡衣小窝"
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
 Delete "$DESKTOP\花伴 · 睡衣小窝.lnk"
 Delete "$SMPROGRAMS\花伴 · 睡衣小窝.lnk"
 DeleteRegKey HKCU "${REG}"
 !include "..\out\desktop-files.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
