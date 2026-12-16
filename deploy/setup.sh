#!/bin/sh
# 仅在部署者的终端显示一次性管理员初始化码，兼容旧运行时路径。
set -eu
cd /opt/huapet/current
runtime=/opt/huapet/current/node
[ -x "$runtime" ] || runtime=/opt/huapet/runtime/node_modules/node-linux-x64/bin/node
exec runuser -u huapet -- env HUAPET_DATA=/var/lib/huapet "$runtime" dist/relay/setup.cjs
