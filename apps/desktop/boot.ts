// Windows 启动时验签更新，Linux 始终加载随包版本。
import { join } from "node:path";
import { bootPath } from "./upgrade";
declare const UPDATE_KEY: string, DESKTOP_VERSION: string;
let program = join(__dirname, "program.cjs");
if (process.platform === "win32")
  try {
    program =
      bootPath(join(__dirname, "..", "updates"), UPDATE_KEY, DESKTOP_VERSION) ??
      program;
  } catch {
    console.warn("更新不可用，继续使用随包版本");
  }
require(program);
