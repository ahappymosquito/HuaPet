#!/bin/sh
# 只在管理员终端输出短时入驻码。传入已有用户编号时用于换机。
set -eu
cd /opt/huapet/current
runtime=/opt/huapet/current/node
[ -x "$runtime" ] || runtime=/opt/huapet/runtime/node_modules/node-linux-x64/bin/node
exec runuser -u huapet -- env HUAPET_DATA=/var/lib/huapet "$runtime" dist/relay/enroll.cjs "$@"
