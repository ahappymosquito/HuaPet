// 在 Windows 或 Linux 构建 Linux x64 桌面包，签署应用更新并校验依赖、文件清单和执行权限。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { publicKey, signUpdate } from "./signing.mjs";
import { runtime as nodeVersion, hashes } from "./node-runtime.mjs";
import * as tar from "tar";
import { tsImport } from "tsx/esm/api";

const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const { version } = json("package.json");
const electron = json("node_modules/electron/package.json").version;
const zip = "electron-v" + electron + "-linux-x64.zip";
const expected = json("node_modules/electron/checksums.json")[zip];
assert.match(expected, /^[a-f0-9]{64}$/);
const sha = async (file) => {
  const hash = createHash("sha256");
  for await (const data of createReadStream(file)) hash.update(data);
  return hash.digest("hex");
};
mkdirSync(".tmp", { recursive: true });
const work = mkdtempSync(".tmp/desktop-linux-");
const runtime = join(work, "HuaPet");
const root = join(runtime, "resources/app");
const archive = resolve(process.env.HUAPET_ELECTRON_ZIP || ".tmp", zip);
if (!existsSync(archive)) {
  const response = await fetch(
    "https://github.com/electron/electron/releases/download/v" +
      electron +
      "/" +
      zip,
  );
  if (!response.ok) throw Error("Electron " + response.status);
  const part = join(work, zip);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(part));
  assert.equal(await sha(part), expected);
  mkdirSync(resolve(archive, ".."), { recursive: true });
  copyFileSync(part, archive);
}
assert.equal(await sha(archive), expected);
mkdirSync(runtime);
if (process.platform === "win32")
  execFileSync("tar.exe", ["-xf", archive, "-C", runtime]);
else execFileSync("unzip", ["-q", archive, "-d", runtime]);
renameSync(join(runtime, "electron"), join(runtime, "HuaPet"));
mkdirSync(join(root, "dist"), { recursive: true });
for (const f of ["package.json", "package-lock.json"])
  copyFileSync(f, join(root, f));
execFileSync(
  process.execPath,
  [
    process.env.npm_execpath,
    "ci",
    "--prefix",
    resolve(root),
    "--omit=dev",
    "--ignore-scripts",
    "--os=linux",
    "--cpu=x64",
    "--libc=glibc",
    "--no-audit",
    "--no-fund",
  ],
  { stdio: "inherit" },
);
const { bundleFiles } = await tsImport(
  "../apps/desktop/upgrade.ts",
  import.meta.url,
);
const files = ["main.cjs", ...bundleFiles];
for (const f of files) copyFileSync(join("dist", f), join(root, "dist", f));
// 仅替换 Linux 主进程的导入入口，图像原生库只在独立的 Node 中加载。
const target = join(root, "dist");
const common = {
  bundle: true,
  minify: true,
  platform: "node",
  format: "cjs",
  external: ["electron", "sharp", "koffi"],
};
const define = {
  DESKTOP_VERSION: JSON.stringify(version),
  UPDATE_KEY: JSON.stringify(publicKey),
  HOOK_EXE: '""',
};
await build({
  ...common,
  entryPoints: ["apps/desktop/boot.ts"],
  outfile: join(target, "main.cjs"),
  define,
});
await build({
  ...common,
  entryPoints: ["apps/desktop/linux-decode.ts"],
  outfile: join(target, "decode.cjs"),
});
const result = await build({
  ...common,
  entryPoints: ["apps/desktop/main.ts"],
  outfile: join(target, "program.cjs"),
  define,
  metafile: true,
  plugins: [
    {
      name: "linux-art",
      setup(builder) {
        builder.onResolve({ filter: /\/(import-art|petpack)$/ }, (args) => {
          if (args.importer.endsWith("main.ts"))
            return { path: resolve("apps/desktop/linux-art.ts") };
        });
      },
    },
  ],
});
assert(
  !Object.values(result.metafile.outputs).some((out) =>
    out.imports.some((i) => i.path === "sharp"),
  ),
);
const node = ".tmp/node-linux-x64-" + nodeVersion + ".tgz";
if (!existsSync(node))
  execFileSync(
    process.execPath,
    [
      process.env.npm_execpath,
      "pack",
      "node-linux-x64@" + nodeVersion,
      "--ignore-scripts",
      "--pack-destination",
      ".tmp",
      "--silent",
    ],
    { stdio: "inherit" },
  );
assert.equal(
  createHash("sha512").update(readFileSync(node)).digest("base64"),
  hashes.linux,
);
await tar.x({ file: node, cwd: target, strip: 2, strict: true }, [
  "package/bin/node",
]);
await tar.x({ file: node, cwd: target, strip: 1, strict: true }, [
  "package/LICENSE",
]);
renameSync(join(target, "LICENSE"), join(target, "NODE-LICENSE.txt"));
files.push("decode.cjs", "NODE-LICENSE.txt");
const modules = "resources/app/node_modules/";
const sharp = modules + "@img/sharp-linux-x64/lib/";
const native = [
  modules + "@koromix/koffi-linux-x64/linux_x64/koffi.node",
  sharp + readdirSync(join(runtime, sharp)).find((f) => f.endsWith(".node")),
];
const executables = [
  "HuaPet",
  "chrome_crashpad_handler",
  "chrome-sandbox",
  "resources/app/dist/node",
];
for (const f of [...executables, ...native]) {
  const data = readFileSync(join(runtime, f));
  assert.equal(data.readUInt32BE(), 0x7f454c46, f);
  assert.equal(data.readUInt16LE(18), 62, f);
}
const dir = join("release", "版本存档", version);
mkdirSync(dir, { recursive: true });
const name = "HuaPet-linux-x64-" + version + ".tar.gz";
const file = join(dir, name);
const run = new Set(executables.map((f) => "HuaPet/" + f));
await tar.c(
  {
    cwd: work,
    file,
    gzip: true,
    portable: true,
    strict: true,
    filter: (path) =>
      !/(^|\/)\.bin($|\/)|default_app\.asar$/.test(path.replaceAll("\\", "/")),
    onWriteEntry(entry) {
      entry.stat.mode =
        entry.type === "Directory" || run.has(entry.path) ? 0o755 : 0o644;
    },
  },
  ["HuaPet"],
);
const members = new Set();
await tar.t({
  file,
  strict: true,
  onReadEntry(entry) {
    assert(!entry.path.includes("\\") && entry.path.startsWith("HuaPet/"));
    assert(
      !/\.exe$|default_app\.asar$|\/dist\/relay\/|\/\.bin\//i.test(entry.path),
      entry.path,
    );
    if (run.has(entry.path))
      assert.equal(entry.mode & 0o777, 0o755, entry.path);
    members.add(entry.path);
  },
});
for (const f of [
  ...executables,
  ...native,
  "resources/app/package.json",
  ...files.map((f) => "resources/app/dist/" + f),
])
  assert(members.has("HuaPet/" + f), f);
await signUpdate(version, "linux", target, dir);
const digest = await sha(file);
writeFileSync(file + ".sha256", digest + "  " + name + "\n");
console.log("Linux x64 verified", members.size, name, digest);
