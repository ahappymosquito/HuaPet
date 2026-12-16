@rem Build and launch the local HuaPet desktop app. --check stops before opening Electron.
@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
set "checkOnly="
if /i "%~1"=="--check" set "checkOnly=1"
pushd "%~dp0" || goto :failed
if not exist "scripts\build.mjs" goto :missingProject
if not exist "package-lock.json" goto :missingProject
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto :missingNode
where.exe npm.cmd >nul 2>&1
if errorlevel 1 goto :missingNode

if exist "node_modules\electron\package.json" goto :build
echo 首次启动，正在按锁文件安装项目依赖，请保持联网…
call npm.cmd ci --include=dev --no-audit --no-fund
if errorlevel 1 goto :failed

:build
echo 正在构建花伴桌宠…
call npm.cmd run build -- --desktop
if errorlevel 1 goto :failed
set "ELECTRON_RUN_AS_NODE="
set "ELECTRON_OVERRIDE_DIST_PATH="
node -e "require('electron')"
if errorlevel 1 goto :failed
if not exist "node_modules\electron\dist\electron.exe" goto :failed
if not exist "dist\main.cjs" goto :failed
if not exist "dist\costume.png" goto :failed
if defined checkOnly (
  echo 自检通过，未打开桌宠窗口。
) else (
  start "" "node_modules\electron\dist\electron.exe" .
  if errorlevel 1 goto :failed
)
popd
exit /b 0

:missingProject
echo 请保留完整项目目录，将此脚本放在 package.json 旁边。
goto :failed
:missingNode
echo 请安装 Node.js 24 LTS 或更新的兼容版本及 npm，然后重新打开脚本。
echo https://nodejs.org/
:failed
echo 启动失败，请查看上方错误信息。
if not defined checkOnly pause
exit /b 1
