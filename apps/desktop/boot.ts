// 启动时再验签并加载兼容的应用更新，保留随安装包提供的可运行版本。
import { join } from "node:path";
import { bootPath } from "./upgrade";
declare const UPDATE_KEY: string, DESKTOP_VERSION: string;
let program = join(__dirname, "program.cjs");
try {
  program =
    bootPath(join(__dirname, "..", "updates"), UPDATE_KEY, DESKTOP_VERSION) ??
    program;
} catch {
  console.warn("更新不可用，继续使用随包版本");
}
require(program);
