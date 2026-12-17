// 制作带 Node 的中转包，统一生成中转、桌面安装包及签名更新文件的校验清单。
import { execFileSync } from "node:child_process";
import {
  cpSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const version = JSON.parse(readFileSync("package.json")).version;
const runtime = "24.24.0";
const hashes = {
  linux:
    "xYN4A7XAcYxmqIBttSk7fqc+bJzsZoID7vOkRt0Q15P21Sjc9NdoOQWk94YYs8LQNaCUhN7P0Kz0quC7Q6+/TA==",
  win: "3ZX45wc1m2tT3N/wBIqR2WlsmrdjJXJmjx99iR8PeYEdf0ZnYdSGPXITCanxm9fWG9fGSvi7YePeBhoiM4lqvw==",
};
const tar = (...args) => execFileSync("tar.exe", args, { stdio: "inherit" });
const npm = (...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    stdio: "inherit",
  });
const outputDir = join("release", "版本存档", version);
mkdirSync(outputDir, { recursive: true });
mkdirSync(".tmp", { recursive: true });
const output = [];
const record = (name) => {
  const sum = createHash("sha256")
    .update(readFileSync(join(outputDir, name)))
    .digest("hex");
  const line = sum + "  " + name + "\n";
  output.push(line);
  writeFileSync(join(outputDir, name + ".sha256"), line);
  return sum;
};
for (const os of ["linux", "win32"]) {
  const win = os === "win32",
    tag = win ? "win" : "linux";
  const archive = ".tmp/node-" + tag + "-x64-" + runtime + ".tgz";
  if (!existsSync(archive))
    npm(
      "pack",
      "node-" + tag + "-x64@" + runtime,
      "--ignore-scripts",
      "--pack-destination",
      ".tmp",
      "--silent",
    );
  assert.equal(
    createHash("sha512").update(readFileSync(archive)).digest("base64"),
    hashes[tag],
  );
  const root = mkdtempSync(".tmp/host-" + os + "-");
  for (const f of ["package.json", "package-lock.json"])
    copyFileSync(f, join(root, f));
  npm(
    "ci",
    "--prefix",
    root,
    "--omit=dev",
    "--ignore-scripts",
    "--os=" + os,
    "--cpu=x64",
    "--libc=glibc",
    "--no-audit",
    "--no-fund",
  );
  const node = win ? "node.exe" : "node";
  tar(
    "-xf",
    archive,
    "-C",
    root,
    "--strip-components",
    "2",
    "package/bin/" + node,
  );
  if (!win)
    tar(
      "-xf",
      archive,
      "-C",
      root,
      "--strip-components",
      "1",
      "package/LICENSE",
    );
  else copyFileSync(".tmp/node-license.txt", join(root, "LICENSE"));
  if (!win) copyFileSync(join(root, "LICENSE"), ".tmp/node-license.txt");
  copyFileSync(join(root, "LICENSE"), join(root, "NODE-LICENSE.txt"));
  assert(existsSync(join(root, "node_modules/@img/sharp-" + os + "-x64")));
  cpSync("dist/relay", join(root, "dist/relay"), { recursive: true });
  mkdirSync(join(root, "deploy"));
  for (const f of [
    "huapet.service",
    "huapet-backup.service",
    "huapet-backup.timer",
    "setup.sh",
    "verify-relay.cjs",
    "enroll.sh",
    "huapet.conf",
  ])
    writeFileSync(
      join(root, "deploy", f),
      readFileSync("deploy/" + f, "utf8")
        .replace(/^\uFEFF/, "")
        .replaceAll("\r", ""),
    );
  const name =
    "HuaPet-Relay-" + os + "-x64-" + version + (win ? ".zip" : ".tar.gz");
  tar(
    win ? "-acf" : "-czf",
    resolve(outputDir, name),
    "--exclude=.bin",
    "-C",
    root,
    node,
    "NODE-LICENSE.txt",
    "dist",
    "deploy",
    "node_modules",
    "package.json",
    "package-lock.json",
  );
  const digest = record(name);
  const script = win ? "install.ps1" : "install.sh";
  const text = readFileSync("deploy/" + script, "utf8")
    .replace(/^\uFEFF/, "")
    .replaceAll("\r", "")
    .replaceAll("@VERSION@", version)
    .replaceAll("@SHA256@", digest);
  assert(text.includes(digest));
  writeFileSync(join(outputDir, script), text);
  record(script);
  console.log("Packaged", name, digest);
}
if (existsSync(join(outputDir, "HuaPet-Pajamas.hpu")))
  record("HuaPet-Pajamas.hpu");
for (const f of [
  "HuaPet-Setup-x64-" + version + ".exe",
  "HuaPet-win32-x64-" + version + ".zip",
]) {
  if (existsSync(join(outputDir, f + ".sha256"))) record(f);
}
writeFileSync(join(outputDir, "SHA256SUMS"), output.join(""));
