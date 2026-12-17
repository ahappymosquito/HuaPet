// 使用临时密钥、模拟 GitHub 和静态组件验证双平台更新、故障重试及侧栏行为。
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { gzipSync } from "node:zlib";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { latestRelease, downloadRelease } from "../apps/desktop/github-release";
import { DesktopUpdates } from "../apps/desktop/updates";
import { UpdateButton } from "../apps/desktop/update-button";
import {
  bootPath,
  linuxTarget,
  windowsTarget,
  maxBytes,
  stagePackage,
  unpack,
} from "../apps/desktop/upgrade";
import type { UpdateInfo } from "../apps/desktop/model";
import { Local } from "../apps/desktop/local";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const key = publicKey.export({ format: "pem", type: "spki" }).toString();
const version = "0.6.0";
const prefix =
  "https://github.com/ahappymosquito/HuaPet/releases/download/v" +
  version +
  "/";
function bundle(target = windowsTarget, v = version) {
  const files = Object.fromEntries(
    target.files.map((name) => [
      name,
      Buffer.from(name + v).toString("base64"),
    ]),
  );
  const payload = gzipSync(
    JSON.stringify({ files, version: v, channel: target.channel }),
  );
  return Buffer.concat([sign(null, payload, privateKey), payload]);
}
function metadata(bytes: Buffer, target = windowsTarget) {
  return {
    draft: false,
    prerelease: false,
    tag_name: "v" + version,
    assets: [
      {
        name: target.packageName,
        state: "uploaded",
        browser_download_url: prefix + target.packageName,
        size: bytes.length,
        digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
      },
    ],
  };
}
function setup(t: TestContext, target = windowsTarget) {
  const db = new Local(":memory:");
  const root = mkdtempSync(join(tmpdir(), "huapet-upgrade-"));
  t.after(() => {
    db.db.close();
    rmSync(root, { recursive: true, force: true });
  });
  const bytes = bundle(target);
  const history: UpdateInfo[] = [];
  const calls: string[] = [];
  const cdn =
    "https://release-assets.githubusercontent.com/github-production-release-asset/test?sig=temporary";
  const mock = {
    release: metadata(bytes, target),
    bytes,
    restarts: 0,
    fail: false,
  };
  const request: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    assert.equal(init?.credentials, "omit");
    if (
      url ===
      "https://api.github.com/repos/ahappymosquito/HuaPet/releases/latest"
    ) {
      return Response.json(mock.release);
    }
    assert.equal(init?.redirect, "manual");
    if (url === prefix + target.packageName) return Response.redirect(cdn, 302);
    assert.equal(url, cdn);
    if (mock.fail) throw Error("do not expose temporary url");
    return new Response(new Uint8Array(mock.bytes));
  };
  const updates = new DesktopUpdates(
    db,
    "0.5.1",
    root,
    key,
    (v) => history.push(v),
    () => mock.restarts++,
    request,
    target,
  );
  return { root, db, mock, updates, history, calls };
}
const render = (status: UpdateInfo) =>
  renderToStaticMarkup(
    createElement(UpdateButton, { status, run: () => {}, compact: true }),
  );

for (const target of [windowsTarget, linuxTarget]) {
  test(
    target.channel + " 仅检查时不下载，侧栏单击下载，重启前后均校验签名与清单",
    async (t) => {
      const { root, db, mock, updates, history, calls } = setup(t, target);
      assert.equal(render(updates.state), "");
      await Promise.all([updates.automatic(), updates.check()]);
      assert.equal(calls.length, 1);
      assert.equal(mock.restarts, 0);
      assert(!existsSync(join(root, target.packageName)));
      assert.equal(updates.state.available, version);
      assert.match(render(updates.state), /下载 v0.6.0 并自动重启/);
      const first = updates.install();
      assert.match(render(updates.state), /disabled/);
      await Promise.all([first, updates.install(), updates.check()]);
      assert.equal(calls.length, 3);
      assert(history.some((state) => state.progress === 100));
      assert(!JSON.stringify(history).includes("sig=temporary"));
      assert.equal(mock.restarts, 1);
      assert.equal(updates.state.pending, version);
      updates.restart();
      assert.equal(mock.restarts, 1);
      const program = bootPath(root, key, "0.5.1", target)!;
      assert.equal(readFileSync(program, "utf8"), "program.cjs" + version);
      assert.equal(
        existsSync(join(root, "v" + version, "decode.cjs")),
        target === linuxTarget,
      );
      const next = new DesktopUpdates(
        db,
        version,
        root,
        key,
        () => {},
        () => assert.fail(),
      );
      assert.equal(next.state.pending, undefined);
      assert.equal(render(next.state), "");
      assert.match(next.state.note, /已更新至/);
    },
  );
}
test("可关掉后台检查，手动检查仍可用，较低或相同版本不显示图标", async (t) => {
  const { updates, calls, mock } = setup(t);
  updates.configure({ auto: false });
  await updates.automatic();
  assert.equal(calls.length, 0);
  for (const tag of ["v0.5.1", "v0.4.99"]) {
    mock.release.tag_name = tag;
    await updates.check();
    assert.equal(render(updates.state), "");
    assert.match(updates.state.note, /最新/);
  }
  assert.equal(calls.length, 2);
});
test("拒绝草稿、预发布、非法版本、错误仓库、缺少或重复的附件及超限包", async () => {
  const release = metadata(bundle()),
    a = release.assets[0];
  for (const patch of [
    { draft: true },
    { prerelease: true },
    { tag_name: "v0.6.0-rc.1" },
    { tag_name: "../bad" },
    { assets: [] },
    { assets: [a, a] },
    {
      assets: [{ ...a, browser_download_url: "https://github.com/other/repo" }],
    },
    { assets: [{ ...a, state: "starter" }] },
    { assets: [{ ...a, size: maxBytes + 1 }] },
    { assets: [{ ...a, digest: "bogus" }] },
  ]) {
    await assert.rejects(
      latestRelease("0.5.1", windowsTarget, async () =>
        Response.json({ ...release, ...patch }),
      ),
    );
  }
  await assert.rejects(
    latestRelease(
      "0.5.1",
      windowsTarget,
      async () => new Response(null, { status: 403 }),
    ),
    /受限/,
  );
});
test("拒绝不可信重定向、重定向循环、摘要错误和残缺下载", async () => {
  const bytes = bundle();
  const release = (await latestRelease("0.5.1", windowsTarget, async () =>
    Response.json(metadata(bytes)),
  ))!;
  for (const url of [
    "http://github.com/file",
    "https://github.com.attacker.invalid/x",
    "https://user@github.com/x",
    "https://github.com:444/x",
  ]) {
    let calls = 0;
    await assert.rejects(
      downloadRelease(
        release,
        () => {},
        async () => {
          calls++;
          return Response.redirect(url, 302);
        },
      ),
      /不受信任/,
    );
    assert.equal(calls, 1);
  }
  await assert.rejects(
    downloadRelease(
      release,
      () => {},
      async () => Response.redirect(release.url, 302),
    ),
    /跳转/,
  );
  for (const n of [bytes.length - 1, bytes.length + 1, bytes.length])
    await assert.rejects(
      downloadRelease(
        release,
        () => {},
        async () => new Response(new Uint8Array(n)),
      ),
      /不完整|过大|摘要/,
    );
});
test("下载失败可重试，签名错误、跨平台包和版本错配均不替换可启动版本", async (t) => {
  const { root, updates, mock } = setup(t);
  const initial = bundle(windowsTarget, "0.5.1");
  stagePackage(root, initial, key, "0.5.0");
  const bad = bundle();
  bad[66] ^= 1;
  for (const b of [bad, bundle(linuxTarget), bundle(windowsTarget, "0.7.0")]) {
    mock.bytes = b;
    mock.release = metadata(b);
    await updates.check();
    assert.match((await updates.install())!, /签名|不适用|不一致/);
    assert.equal(mock.restarts, 0);
    assert.deepEqual(
      readFileSync(join(root, windowsTarget.packageName)),
      initial,
    );
    assert.equal(updates.state.pending, undefined);
  }
  mock.bytes = bundle();
  mock.release = metadata(mock.bytes);
  await updates.check();
  mock.fail = true;
  assert.match((await updates.install())!, /重试/);
  assert(!updates.state.note.includes("temporary"));
  mock.fail = false;
  await updates.install();
  assert.equal(mock.restarts, 1);
});
test("自定义源保持独立，Linux 只读本平台文件，用户主动重启后才切换", async (t) => {
  const { updates, root, mock } = setup(t, linuxTarget);
  assert.throws(() => unpack(mock.bytes, key, windowsTarget), /不适用/);
  writeFileSync(join(root, linuxTarget.packageName), mock.bytes);
  updates.configure({ source: root, auto: false, customAuto: true });
  await updates.automatic();
  assert.equal(updates.state.pending, version);
  assert.equal(mock.restarts, 0);
  updates.restart();
  assert.equal(mock.restarts, 1);
});
