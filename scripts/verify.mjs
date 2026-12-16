// 校验便携分发包、独立 Hook、原生模块、版本和归档完整性，复制到原项目 release。
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { strict as assert } from "node:assert";
import yauzl from "yauzl";
import { once } from "node:events";
const version = JSON.parse(readFileSync("package.json")).version;
const lock = JSON.parse(readFileSync("package-lock.json"));
assert.equal(lock.version, version);
assert.equal(lock.packages[""].version, version);
const name = "HuaPet-win32-x64-" + version + ".zip";
const path = join("out/make/zip/win32/x64", name);
const root = "out/HuaPet-win32-x64/resources/app";
const helper = readFileSync(join(root, "dist", "HuaPetHook.exe"));
assert.equal(helper.toString("ascii", 0, 2), "MZ");
assert.ok(helper.equals(readFileSync("dist/HuaPetHook.exe")));
assert.ok(
  readFileSync(join(root, "dist", "program.cjs"), "utf8").includes(
    helper.toString("base64"),
  ),
);
const req = createRequire(
  new URL("../" + root + "/package.json", import.meta.url),
);
for (const mod of ["sharp", "koffi"]) {
  assert.ok(req.resolve(mod).replaceAll("\\", "/").includes(root));
  req(mod);
}
const zip = await new Promise((resolve, reject) =>
  yauzl.open(path, { lazyEntries: true }, (e, file) =>
    e ? reject(e) : resolve(file),
  ),
);
const items = new Set();
const end = once(zip, "end");
zip.on("entry", (entry) => {
  items.add(entry.fileName);
  if (entry.fileName.endsWith("/")) {
    zip.readEntry();
    return;
  }
  zip.openReadStream(entry, (e, stream) => {
    if (e) throw e;
    const digest = createHash("sha256");
    stream.on("data", (data) => digest.update(data));
    stream.on("end", () => {
      const original = readFileSync(
        join("out/HuaPet-win32-x64", entry.fileName),
      );
      assert.equal(
        digest.digest("hex"),
        createHash("sha256").update(original).digest("hex"),
      );
      zip.readEntry();
    });
  });
});
zip.readEntry();
await end;
for (const f of [
  "HuaPet.exe",
  ...[
    "main.cjs",
    "HuaPetHook.exe",
    "program.cjs",
    "preload.cjs",
    "ui.js",
    "index.html",
    "style.css",
    "icon.png",
    "room.png",
    "costume.png",
  ].map((f) => "resources/app/dist/" + f),
])
  assert.ok(items.has(f), f);
assert.ok(
  ![...items].some(
    (f) =>
      f.includes("/dist/relay/") ||
      f.endsWith(".sqlite") ||
      f.includes("/.git/"),
  ),
);
assert.equal(JSON.parse(readFileSync(root + "/package.json")).version, version);
mkdirSync("release", { recursive: true });
const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
copyFileSync(path, join("release", name));
writeFileSync(join("release", name + ".sha256"), hash + "  " + name + "\n");
console.log(items.size, "entries verified", name, hash);
