// 用 Windows 自带的 .NET Framework 编译无 Node.js 环境下的独立 Hook 转发器。
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

if (process.platform === "win32") {
  const compiler = join(
    process.env.SystemRoot,
    "Microsoft.NET",
    "Framework64",
    "v4.0.30319",
    "csc.exe",
  );
  mkdirSync("dist", { recursive: true });
  execFileSync(
    compiler,
    [
      "/nologo",
      "/optimize+",
      "/target:exe",
      "/platform:x64",
      "/reference:System.Runtime.Serialization.dll",
      "/out:" + join("dist", "HuaPetHook.exe"),
      join("apps", "hook", "HuaPetHook.cs"),
    ],
    { windowsHide: true, stdio: "inherit" },
  );
}
