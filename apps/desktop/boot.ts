// Windows 和 Linux 启动时按平台重验签名，校验失败时使用随包版本。
import { join } from "node:path";
import { bootPath, desktopTarget } from "./upgrade";
declare const UPDATE_KEY: string, DESKTOP_VERSION: string;
let program = join(__dirname, "program.cjs");
if (UPDATE_KEY) {
  try {
    program =
      bootPath(
        join(__dirname, "..", "updates"),
        UPDATE_KEY,
        DESKTOP_VERSION,
        desktopTarget,
      ) ?? program;
  } catch {
    console.warn("更新不可用，继续使用随包版本");
  }
}
require(program);
