// 在临时目录运行两个独立桌面同步进程，用短期本机证书验证 HTTPS/WSS，不启动窗口。
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { build } from "esbuild";

mkdirSync(".tmp", { recursive: true });
const cwd = mkdtempSync(resolve(".tmp", "loopback-"));
const children = [];
function run(side) {
  const child = spawn(process.execPath, ["test.cjs", side, "--loopback"], {
    cwd,
    windowsHide: true,
    timeout: 90000,
    env: { ...process.env, NODE_EXTRA_CA_CERTS: join(cwd, "test.crt") },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let log = "";
  child.stdout.on("data", (chunk) => {
    log += chunk;
    process.stdout.write(side + " " + chunk);
  });
  const finished = once(child, "close");
  children.push({ child, finished });
  return { finished, log: () => log };
}
try {
  cpSync("apps/relay/public", join(cwd, "public"), { recursive: true });
  await build({
    entryPoints: ["scripts/vm-check.ts"],
    outfile: join(cwd, "test.cjs"),
    bundle: true,
    packages: "external",
    platform: "node",
  });
  const openssl =
    process.env.OPENSSL ||
    (process.platform === "win32"
      ? "C:/Program Files/Git/usr/bin/openssl.exe"
      : "openssl");
  execFileSync(
    openssl,
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=HuaPet loopback",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      "test.key",
      "-out",
      "test.crt",
    ],
    { cwd, windowsHide: true, stdio: "ignore" },
  );
  writeFileSync(join(cwd, "test-id"), randomUUID());
  const a = run("A");
  while (!a.log().includes("READY")) {
    const c = children[0].child;
    if (c.exitCode !== null || c.signalCode) throw Error("中转未就绪");
    await new Promise((r) => setTimeout(r, 100));
  }
  const b = run("B");
  await Promise.all(
    [a, b].map(async (p) => {
      const [code] = await p.finished;
      if (code !== 0 || !p.log().includes("PASS")) throw Error("联调失败");
    }),
  );
  const ids = (p) => p.log().match(/outing [0-9a-f]{12}/g);
  if (ids(a)?.length !== 2 || String(ids(a)) !== String(ids(b)))
    throw Error("双方串门记录不一致");
} finally {
  for (const { child } of children) if (child.exitCode === null) child.kill();
  await Promise.allSettled(children.map((c) => c.finished));
  rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
}
