// 单独构建两端完整应用更新，不下载或压缩 Electron、Node 和运行依赖。
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, mkdtempSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { tsImport } from "tsx/esm/api";
import { linuxBundle } from "./linux-bundle.mjs";
import { signUpdate, publicKey } from "./signing.mjs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const dir = join("release", "版本存档", version);
const { windowsTarget, linuxTarget, unpack } = await tsImport(
  "../apps/desktop/upgrade.ts",
  import.meta.url,
);
mkdirSync(".tmp", { recursive: true });
const linux = mkdtempSync(".tmp/update-linux-");
await linuxBundle(linux, version);
const exe = readFileSync("dist/HuaPetHook.exe");
assert.equal(exe.toString("ascii", 0, 2), "MZ");
assert(
  readFileSync("dist/program.cjs", "utf8").includes(exe.toString("base64")),
  "独立 Hook 没有嵌入本次更新",
);
for (const [platform, src, target] of [
  ["win32", "dist", windowsTarget],
  ["linux", linux, linuxTarget],
]) {
  await signUpdate(version, platform, src, dir);
  const signed = unpack(
    readFileSync(join(dir, target.packageName)),
    publicKey,
    target,
  );
  assert.equal(signed.version, version);
  for (const f of target.files)
    assert(
      Buffer.from(signed.files[f], "base64").equals(readFileSync(join(src, f))),
      f,
    );
  console.log("验签及逐文件校验通过", target.packageName);
}
if (!process.argv.includes("--no-stage")) {
  const updates = join("release", "updates");
  mkdirSync(updates, { recursive: true });
  for (const name of [
    windowsTarget.packageName,
    windowsTarget.packageName + ".sha256",
  ])
    copyFileSync(join(dir, name), join(updates, name));
  const { refreshPortable } = await tsImport("./portable.ts", import.meta.url);
  const ready = refreshPortable("release", publicKey);
  if (ready) console.log("便携版已暂存", ready);
}
