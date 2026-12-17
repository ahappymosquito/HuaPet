// 离线验证发布范围、安全升级、固定附件清单和 GitHub 草稿断点恢复，不访问真实仓库。
import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, previousTag, plan, assets } from "../scripts/release-plan";
import { pending, uploadDraft } from "../scripts/release-github";
import { basename, join } from "node:path";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { collect } from "../scripts/release-artifacts";

test("只取正式基线，忽略同版本草稿标签和预发布，缺失基线或跨次版本时全量", () => {
  assert.equal(
    previousTag(
      ["plum", "v0.5.1", "v0.5.12-rc", "v0.5.11", "v0.5.9", "v0.5.10"],
      "0.5.11",
    ),
    "v0.5.10",
  );
  assert.equal(plan("0.5.3", undefined, [], "patch").mode, "full");
  assert.equal(plan("0.6.0", "v0.5.2", [], "patch").mode, "full");
  assert.throws(() => plan("0.5.3", "v0.5.4", [], "patch"));
});
test("单纯升版本不会触发全量，启动器、原生依赖、运行时和未知变更均保守升级", () => {
  for (const name of ["package.json", "package-lock.json"]) {
    const old = JSON.stringify({
      version: "0.5.2",
      packages: { "": { version: "0.5.2" } },
      dependencies: { sharp: "1" },
    });
    const next = old.replaceAll("0.5.2", "0.5.3");
    assert.equal(classify(name, old, next), "patch");
    assert.equal(classify(name, old, next.replace('"1"', '"2"')), "full");
  }
  for (const path of [
    "apps/desktop/boot.ts",
    "apps/desktop/upgrade.ts",
    "apps/desktop/updates.ts",
    "apps/desktop/github-release.ts",
    "forge.config.js",
    "scripts/node-runtime.mjs",
    "deploy/desktop.nsi",
    "apps/desktop/new.node",
    "new-file",
  ]) {
    assert.equal(classify(path), "full", path);
  }
});
test("小版本默认 3 个附件，中转 7 个，全量 10 个；手动模式不能降低检测出的级别", () => {
  const auto = (files: string[]) => plan("0.5.3", "v0.5.2", files, "patch");
  const p = auto([
    "apps/desktop/ui.tsx",
    "apps/desktop/art/frames.png",
    "apps/hook/HuaPetHook.cs",
    "tests/relay.test.ts",
    "docs/releases/v0.5.3.md",
  ]);
  assert.equal(p.mode, "patch");
  assert.equal(p.loopback, false);
  assert.deepEqual(p.files, [
    "HuaPet-Pajamas.hpu",
    "HuaPet-Pajamas-linux-x64.hpu",
    "SHA256SUMS",
  ]);
  assert.equal(auto(["apps/desktop/sync.ts"]).loopback, true);
  for (const path of [
    "apps/relay/start.ts",
    "apps/relay/public/index.html",
    "packages/protocol.ts",
    "packages/duet.ts",
    "deploy/install.sh",
  ]) {
    const p = auto([path]);
    assert.equal(p.mode, "relay", path);
    assert.equal(p.loopback, true);
    assert.equal(p.files.length, 7);
    assert.ok(
      p.files.includes("install.ps1") &&
        !p.files.some((f) => f.endsWith(".exe")),
    );
  }
  assert.equal(plan("0.5.3", "v0.5.2", [], "relay").mode, "relay");
  assert.equal(
    plan("0.5.3", "v0.5.2", ["deploy/desktop.nsi"], "relay").mode,
    "full",
  );
  assert.equal(assets("0.5.3", "full").length, 10);
});
const files = ["one", "two", "three"].map((name) => ({
  name,
  digest: "sha256:" + name,
  size: 20,
}));
const uploaded = files.map((file) => ({ ...file, state: "uploaded" }));
test("同名损坏、多余、重复、未完成附件都不能直接公开", () => {
  for (const changes of [
    { digest: "wrong" },
    { size: 0 },
    { name: "extra" },
    { state: "starter" },
  ]) {
    assert.throws(() => pending(files, [{ ...uploaded[0], ...changes }]));
  }
  assert.throws(() => pending(files, [uploaded[0], uploaded[0]]));
});
test("草稿恢复只上传缺失文件，回包超时先核对，重试一次，全部校验通过才发布", () => {
  const draft = {
    databaseId: 1,
    tagName: "v0.5.3",
    body: "notes\r\n",
    isDraft: true,
    isPrerelease: false,
    assets: [uploaded[0]],
  };
  const attempts: string[] = [];
  uploadDraft(draft.tagName, "dir", files, "notes\n", (command, tag, path) => {
    assert.equal(tag, draft.tagName);
    if (command === "view") return JSON.stringify(draft);
    if (command === "upload") {
      const name = basename(path);
      attempts.push(name);
      if (name === "three" && attempts.length === 2) throw Error("timeout");
      draft.assets.push(uploaded.find((a) => a.name === name)!);
      if (name === "two") throw Error("timeout");
    } else {
      assert.equal(command, "edit");
      assert.equal(draft.assets.length, 3);
      draft.isDraft = false;
    }
    return "";
  });
  assert.deepEqual(attempts, ["two", "three", "three"]);
  assert.equal(draft.isDraft, false);
});
test("说明不匹配或重试后仍缺附件时保留草稿", () => {
  for (const notes of ["different", "notes"]) {
    let uploads = 0;
    let edits = 0;
    assert.throws(() =>
      uploadDraft("v0.5.3", "dir", files, notes, (cmd) => {
        if (cmd === "view")
          return JSON.stringify({
            tagName: "v0.5.3",
            databaseId: 1,
            body: "notes",
            isDraft: true,
            isPrerelease: false,
            assets: [],
          });
        if (cmd === "upload") {
          uploads++;
          throw Error("timeout");
        }
        edits++;
        return "";
      }),
    );
    assert.equal(edits, 0);
    assert.equal(uploads, notes === "notes" ? 2 : 0);
  }
});

test("附件清单隔离旧安装包，续传不能更改文件内容和清单", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "huapet-artifacts-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const names = assets("0.5.3", "patch");
  for (const name of [...names.slice(0, 2), "old.exe"]) {
    writeFileSync(join(dir, name), name);
    writeFileSync(
      join(dir, name + ".sha256"),
      createHash("sha256").update(name).digest("hex") + "  " + name + "\n",
    );
  }
  const record = collect(dir, names, false);
  assert.deepEqual(
    record.map((f) => f.name),
    names,
  );
  assert.deepEqual(collect(dir, names, true), record);
  writeFileSync(join(dir, "SHA256SUMS"), "changed");
  assert.throws(() => collect(dir, names, true));
  writeFileSync(join(dir, names[0]), "changed");
  assert.throws(() => collect(dir, names, false));
});
