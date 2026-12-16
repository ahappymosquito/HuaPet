// 离线复测指定版本 Codex 的个人菜单回调，只运行已核对的三个片段，用记录器代替窗口。
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { join, normalize } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { extractFile } from "@electron/asar";

const root = process.argv[2];
if (!root) throw new Error("请传入 Codex 的 app/resources 目录");
function read(archive, file) {
  return extractFile(join(root, archive + ".asar"), normalize(file)).toString(
    "utf8",
  );
}

const version = JSON.parse(read("app", "package.json")).version;
assert.equal(version, "26.1212.41730", "未核对的 Codex 版本，停止复测");
const menu = read("webview", "webview/assets/async/905004.2a305a7244.js");
const main = read("app", ".vite/build/early-bootstrap-916-bfeb7a0114e5adf2.js");

// 拒绝运行内容发生变化的片段。升级后先人工复核调用关系和变量含义。
function checked(source, start, end, digest) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, "未定位到已核对的代码");
  const snippet = source.slice(from, to);
  assert.equal(createHash("sha256").update(snippet).digest("hex"), digest);
  return snippet;
}

const click = checked(
  menu,
  "()=>{tI(),ex.r(ef.appServices?.avatarOverlay?.toggle",
  ":void 0",
  "5262f1a0db7985a55199fd89f91e8f0be0c59beb8123eb0e2c3f47ea28832955",
);
const service = checked(
  main,
  "toggle({open:e}){return this.manager.toggle(this.origin,e)}",
  "requestOpenState()",
  "7ad60259dd611da8bbab5157923ccd476548d22783543e0889ead1312e597b35",
);
const toggle = checked(
  main,
  "async toggle(e,t){if(!this.petsEnabled)",
  "async toggleFromHotkey()",
  "1349a839f717af99393e9290181a5aaff49b66a27f61c39f795f4e1da44bc527",
);

test("个人菜单绑定显示回调，原生窗口路由与快捷键入口可定位", () => {
  assert.ok(menu.includes("codex.profileFooter.showPet"));
  assert.ok(menu.includes("onTogglePet:o,petShortcut:i"));
  assert.ok(menu.includes("keyboardShortcut:d,onClick:o,children:t"));
  assert.ok(menu.includes("i=tk&&tN?" + click));
  assert.ok(menu.includes("onTogglePet:i,petShortcut:nW"));
  assert.ok(main.includes("avatarOverlay:new RX("));
  assert.ok(main.includes("await this.ensureWindow(s)"));
  assert.ok(main.includes("this.openingWindowPromise=this.createWindow()"));
  assert.ok(main.includes('initialRoute:"/avatar-overlay"'));
  assert.ok(main.includes("toggleAvatarOverlay:()=>x.toggleFromHotkey()"));
});

for (const [title, visible, enabled, reserved, expected] of [
  ["显示智能伙伴", false, true, false, ["open"]],
  ["隐藏智能伙伴", true, true, false, ["dismiss"]],
  ["禁用智能伙伴", false, false, false, []],
  ["实时会话占用", false, true, true, []],
]) {
  test(title, async () => {
    const calls = [];
    const manager = {
      petsEnabled: enabled,
      isNotchEnabled: false,
      realtimeController: { isSessionReserved: () => reserved },
      window: visible ? { isVisible: () => true } : null,
      shouldPresentWindow: () => true,
      open(origin, options) {
        assert.equal(origin, "profile");
        assert.equal(options.forcePetView, true);
        assert.equal(options.intentionalOpen, true);
        calls.push("open");
      },
      dismiss: () => calls.push("dismiss"),
      toggleFromHotkey: () => calls.push("hotkey"),
    };
    const nativeToggle = runInNewContext(`({${toggle}}).toggle`, {
      fX: { $: Boolean },
    });
    manager.toggle = (origin, open) => {
      calls.push(open ? "requestShow" : "requestHide");
      return nativeToggle.call(manager, origin, open);
    };
    const avatarOverlay = runInNewContext(
      `({${service}, manager, origin: "profile"})`,
      { manager },
    );
    let pending;
    const onClick = runInNewContext(click, {
      tj: visible,
      tI: () => calls.push("closeMenu"),
      ef: { appServices: { avatarOverlay } },
      ex: {
        r: (result) => {
          pending = result;
        },
      },
    });
    onClick();
    await pending;
    assert.deepEqual(calls, [
      "closeMenu",
      visible ? "requestHide" : "requestShow",
      ...expected,
    ]);
  });
}
