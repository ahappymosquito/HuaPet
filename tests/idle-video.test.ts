// 模拟媒体元素和透明探针，检查草莓裤素材优先级、播放生命周期与解码降级。
import { test } from "node:test";
import assert from "node:assert/strict";
import { builtin } from "../packages/protocol";
import { berryIdle, IdleVideo } from "../apps/desktop/idle-video";

test("仅在未覆盖待机素材的草莓裤噜噜上启用", () => {
  const p = builtin("citrus");
  const strip = { image: "override", frames: 1, fps: 1 };
  assert.ok(berryIdle(p));
  assert.ok(berryIdle({ ...p, outfit: "berry", bindings: { wave: strip } }));
  assert.ok(!berryIdle({ ...p, outfit: "orange" }));
  assert.ok(!berryIdle({ ...p, outfit: "melon" }));
  assert.ok(!berryIdle(builtin("plum")));
  assert.ok(!berryIdle({ ...p, bindings: { idle: strip } }));
  assert.ok(!berryIdle({ ...p, tracks: { idle: strip } }));
  assert.ok(!berryIdle({ ...p, atlas: { version: 2, image: "sheet" } }));
});

test("视频按需加载、暂停、回收，透明背景丢失时停止重试", (t) => {
  const events = new EventTarget();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  });
  let plays = 0,
    pauses = 0,
    releases = 0,
    alpha = 0;
  const video = {
    onloadeddata: null as null | (() => void),
    readyState: 2,
    play: async () => {
      plays++;
    },
    pause: () => pauses++,
    removeAttribute: (name: string) => assert.equal(name, "src"),
    load: () => releases++,
  };
  const probe = {
    getContext: () => ({
      drawImage() {},
      getImageData: () => ({ data: [0, 0, 0, alpha, 0, 0, 0, 255] }),
    }),
  };
  const doc = Object.assign(events, {
    hidden: false,
    createElement: (tag: string) => (tag === "video" ? video : probe),
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: doc,
  });
  const clip = new IdleVideo("test");
  assert.equal(clip.frame(false), undefined);
  assert.equal(plays, 0);
  assert.equal(clip.frame(true), undefined);
  video.onloadeddata!();
  assert.equal(clip.frame(true), video);
  assert.equal(plays, 1);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(pauses, 1);
  doc.hidden = false;
  assert.equal(clip.frame(true), video);
  assert.equal(plays, 2);
  clip.dispose();
  assert.equal(releases, 1);
  alpha = 255;
  const opaque = new IdleVideo("test");
  opaque.frame(true);
  video.onloadeddata!();
  assert.equal(opaque.frame(true), undefined);
  assert.equal(releases, 2);
  assert.equal(plays, 3);
});
