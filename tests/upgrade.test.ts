// 离线验证固定便携入口、更新包、启动前重验以及动作中断时的舞台位移衔接。
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { gzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import {
  channel,
  packageName,
  bundleFiles,
  stagePackage,
  bootPath,
  unpack,
  newer,
  fetchPackage,
} from "../apps/desktop/upgrade";
import { Continuity } from "../apps/desktop/continuity";
import { refreshPortable } from "../scripts/portable";
const pair = generateKeyPairSync("ed25519");
const key = pair.publicKey.export({ format: "pem", type: "spki" }).toString();
const sample = (version: string, target = channel) => {
  const files = Object.fromEntries(
    bundleFiles.map((name) => [
      name,
      Buffer.from(name + version).toString("base64"),
    ]),
  );
  const data = gzipSync(JSON.stringify({ version, channel: target, files }));
  return Buffer.concat([sign(null, data, pair.privateKey), data]);
};
test("固定入口跟随新版，保留已展开的同版缓存，不改写自定义入口", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "花伴 便携版 "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(refreshPortable(dir, key), undefined);
  const app = join(dir, "app", "resources", "app");
  const updates = join(app, "updates");
  const source = join(dir, "updates", packageName);
  const launcher = join(dir, "启动花伴.cmd");
  mkdirSync(join(app, "dist"), { recursive: true });
  mkdirSync(dirname(source));
  writeFileSync(join(dir, "app", "HuaPet.exe"), "mock");
  writeFileSync(
    join(app, "package.json"),
    JSON.stringify({ name: "huapet", version: "0.3.15" }),
  );
  writeFileSync(join(app, "dist", "main.cjs"), key);
  writeFileSync(source, sample("0.3.16"));
  assert.throws(() => refreshPortable(dir, "different"), /密钥/);
  assert.equal(refreshPortable(dir, key), "0.3.16");
  assert.match(readFileSync(launcher, "utf8"), /start "" "\.\\HuaPet\.exe"/);
  const program = bootPath(updates, key, "0.3.15")!;
  assert.equal(readFileSync(program, "utf8"), "program.cjs0.3.16");
  const changed = unpack(sample("0.3.16"), key);
  changed.files["ui.js"] = Buffer.from("changed").toString("base64");
  const bytes = gzipSync(JSON.stringify(changed));
  writeFileSync(
    source,
    Buffer.concat([sign(null, bytes, pair.privateKey), bytes]),
  );
  assert.equal(refreshPortable(dir, key), "0.3.16");
  assert.equal(bootPath(updates, key, "0.3.15"), program);
  writeFileSync(source, sample("0.3.17"));
  assert.equal(refreshPortable(dir, key), "0.3.17");
  assert.equal(
    readFileSync(bootPath(updates, key, "0.3.15")!, "utf8"),
    "program.cjs0.3.17",
  );
  writeFileSync(launcher, "custom");
  assert.throws(() => refreshPortable(dir, key), /启动文件已修改/);
  assert.equal(readFileSync(launcher, "utf8"), "custom");
});
test("本地更新源在重启前只暂存，启动再验签与比对应用内容", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pet-updates-")),
    root = join(dir, "app");
  writeFileSync(join(dir, packageName), sample("0.3.10"));
  const bytes = await fetchPackage(dir);
  assert.equal(stagePackage(root, bytes, key, "0.3.3"), "0.3.10");
  assert.equal(stagePackage(root, sample("0.3.9"), key, "0.3.3"), "0.3.10");
  const program = bootPath(root, key, "0.3.3")!;
  assert.equal(readFileSync(program, "utf8"), "program.cjs0.3.10");
  assert.equal(bootPath(root, key, "0.3.11"), undefined);
  assert.equal(bootPath(root, key, "0.3.3"), program);
  writeFileSync(join(dirname(program), "ui.js"), "tampered");
  assert.throws(() => bootPath(root, key, "0.3.3"), /校验/);
});
test("拒绝跨渠道、签名损坏、降级、明文 HTTP 和带密钥的地址", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pet-invalid-"));
  const invalid = sample("0.4.0");
  invalid[100] ^= 1;
  assert.throws(() => unpack(invalid, key), /签名/);
  assert.throws(() => unpack(sample("0.4.0", "public"), key), /不适用/);
  assert.equal(stagePackage(dir, sample("0.3.1"), key, "0.3.3"), undefined);
  assert.equal(newer("0.4.0", "0.3.95"), true);
  assert.throws(() => newer("v1", "1.0.0"));
  await assert.rejects(fetchPackage("http://example.invalid/"), /HTTPS/);
  await assert.rejects(
    fetchPackage("https://example.invalid/?test=1"),
    /HTTPS/,
  );
});
test("突然拖拽、反向与松手，从上一帧实际位置接续并在 165ms 内收敛", () => {
  const track = new Continuity();
  assert.equal(track.begin("walk", 100, 1), 1);
  assert.equal(track.value("foot", 21), 21);
  assert.equal(track.begin("held", 110, -1), 1);
  assert.equal(track.value("foot", -6), 21);
  let previous = 21;
  for (let t = 111; t <= 275; t++) {
    track.begin("held", t, -1);
    const x = track.value("foot", -6);
    assert.ok(x <= previous && previous - x < 0.4);
    previous = x;
  }
  assert.equal(previous, -6);
  assert.equal(track.begin("air", 355, -1), -1);
  assert.equal(track.value("foot", 5), -6);
  track.begin("air", 520, -1);
  assert.equal(track.value("foot", 5), 5);
});
