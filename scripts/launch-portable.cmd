@rem Start the staged HuaPet portable app without Node.js. --check does not launch a window.
@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0app" || goto :failed
if not exist "HuaPet.exe" goto :failed
if not exist "resources\app\dist\main.cjs" goto :failed
if not exist "resources\app\dist\program.cjs" goto :failed
if /i "%~1"=="--check" (
  echo 花伴便携版启动文件齐全，未打开窗口。
) else (
  set "ELECTRON_RUN_AS_NODE="
  start "" ".\HuaPet.exe"
  if errorlevel 1 goto :failed
)
popd
exit /b 0

:failed
echo 请将启动文件和完整的 app 文件夹放在同一目录。
if /i not "%~1"=="--check" pause
exit /b 1
