// 在双机测试目录生成离线包。使用临时证书，应用凭据在 A 启动时生成。
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import assert from "node:assert/strict";
const runtime = resolve(process.argv[2]);
const root = resolve(mkdtempSync(".tmp/vm-offline-"));
mkdirSync("release/资料/双机测试", { recursive: true });
const zip = resolve("release/资料/双机测试/HuaPet-VM-Check.zip");
const openssl =
  process.env.OPENSSL || "C:/Program Files/Git/usr/bin/openssl.exe";
assert(existsSync(join(runtime, "node.exe")));
for (const folder of ["node.exe", "node_modules", "NODE-LICENSE.txt"])
  cpSync(join(runtime, folder), join(root, folder), { recursive: true });
cpSync("apps/relay/public", join(root, "public"), { recursive: true });
await build({
  entryPoints: ["scripts/vm-check.ts"],
  outfile: join(root, "test.cjs"),
  bundle: true,
  packages: "external",
  platform: "node",
  minify: true,
});
execFileSync(
  openssl,
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "30",
    "-subj",
    "/CN=HuaPet local verification",
    "-addext",
    "subjectAltName=IP:192.168.65.128,IP:127.0.0.1",
    "-keyout",
    "test.key",
    "-out",
    "test.crt",
  ],
  { cwd: root, windowsHide: true, stdio: "ignore" },
);
writeFileSync(join(root, "test-id"), randomBytes(20).toString("hex"));
for (const side of ["A", "B"]) {
  const script = [
    "@rem Run the isolated HuaPet guest " +
      side +
      " check and report only action names.",
    "@echo off",
    "setlocal",
    'cd /d "%~dp0"',
    'set "NODE_EXTRA_CA_CERTS=%CD%\\test.crt"',
    side === "A"
      ? "powershell.exe -NoProfile -Command \"$ErrorActionPreference='Stop'; $name='HuaPet-VM-'+[guid]::NewGuid().ToString('N'); try {New-NetFirewallRule -Name $name -DisplayName $name -Direction Inbound -Action Allow -Protocol TCP -LocalAddress 192.168.65.128 -LocalPort 18443 -RemoteAddress 192.168.65.129 -Program (Resolve-Path .\\node.exe).Path | Out-Null; & .\\node.exe test.cjs A; $code=$LASTEXITCODE} catch {Write-Host $_.Exception.Message; $code=1} finally {Remove-NetFirewallRule -Name $name -ErrorAction SilentlyContinue}; exit $code\""
      : "node.exe test.cjs B",
    "if errorlevel 1 echo Check failed. Run A.cmd as Administrator on .128 and then B.cmd on .129.",
    "pause",
  ];
  writeFileSync(
    join(root, side + ".cmd"),
    script.join("\r\n") + "\r\n",
    "ascii",
  );
}
copyFileSync("docs/vm-check.md", join(root, "README.md"));
execFileSync(
  "tar.exe",
  [
    "-acf",
    zip,
    "-C",
    root,
    "A.cmd",
    "B.cmd",
    "test.cjs",
    "test.crt",
    "test.key",
    "test-id",
    "README.md",
    "node.exe",
    "node_modules",
    "NODE-LICENSE.txt",
    "public",
  ],
  { windowsHide: true },
);
const hash = createHash("sha256").update(readFileSync(zip)).digest("hex");
writeFileSync(zip + ".sha256", hash + "  HuaPet-VM-Check.zip\n");
console.log("VM package", zip, hash);
