// 编译 NSIS 安装程序，生成精确卸载清单，校验内容并按版本归档。
import { execFileSync } from "node:child_process";
import { join, relative, resolve } from "node:path";
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
} from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const version = JSON.parse(readFileSync("package.json")).version;
const dir = "out/HuaPet-win32-x64";
const cache = join(process.env.LOCALAPPDATA, "electron-builder", "Cache");
const files = existsSync(cache) ? readdirSync(cache, { recursive: true }) : [];
const tool = (custom, name) =>
  custom ||
  files
    .filter((s) => s.endsWith("\\" + name))
    .map((s) => join(cache, s))
    .sort()[0] ||
  name;
const nsis = tool(process.env.MAKENSIS, "makensis.exe");
const full = join(process.env.ProgramFiles, "7-Zip", "7z.exe");
const seven = process.env.SEVENZIP || (existsSync(full) ? full : "7z.exe");
const paths = [],
  lines = ["; 由 scripts/installer.mjs 生成，卸载时保留清单外的用户文件。"];
function list(folder) {
  for (const f of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, f.name),
      file = relative(dir, path);
    assert(!/[\x00-\x1f"$*?]/.test(file));
    if (f.isDirectory()) {
      list(path);
      lines.push('RMDir "$INSTDIR\\' + file + '"');
    } else {
      paths.push(file);
      lines.push('Delete "$INSTDIR\\' + file + '"');
    }
  }
}
list(dir);
const archive = join("release", "版本存档", version);
mkdirSync(archive, { recursive: true });
writeFileSync("out/desktop-files.nsh", "\uFEFF" + lines.join("\r\n"));
execFileSync(
  nsis,
  [
    "/V2",
    "/INPUTCHARSET",
    "UTF8",
    "/DVERSION=" + version,
    "deploy/desktop.nsi",
  ],
  { stdio: "inherit" },
);
const name = "HuaPet-Setup-x64-" + version + ".exe",
  file = join(archive, name);
const hash = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
assert.equal(readFileSync(file).toString("ascii", 0, 2), "MZ");
const temp = mkdtempSync("out/check-installer-");
execFileSync(seven, ["x", resolve(file), "-o" + resolve(temp), "-y"], {
  stdio: "inherit",
});
for (const f of paths) assert.equal(hash(join(temp, f)), hash(join(dir, f)), f);
writeFileSync(file + ".sha256", hash(file) + "  " + name + "\n");
console.log("Installer payload verified", paths.length, name);
