// 模拟媒体与透明探针，验证任务选片、自定义优先级、播放交接与降级。
import { test } from "node:test";
import assert from "node:assert/strict";
import { builtin } from "../packages/protocol";
import {
  berryMovie,
  VideoClip,
  CompanionVideo,
} from "../apps/desktop/companion-video";

test("仅在未覆盖待机素材的草莓裤噜噜上启用", () => {
  const p = builtin("citrus");
  const strip = { image: "override", frames: 1, fps: 1 };
  for (const slot of ["idle", "running", "waiting", "review"] as const) {
    assert.equal(berryMovie(p, slot), slot);
    assert.equal(berryMovie({ ...p, bindings: { wave: strip } }, slot), slot);
    assert.ok(!berryMovie({ ...p, bindings: { [slot]: strip } }, slot));
    assert.ok(!berryMovie({ ...p, outfit: "orange" }, slot));
    assert.ok(!berryMovie({ ...p, outfit: "melon" }, slot));
    assert.ok(!berryMovie(builtin("plum"), slot));
    assert.ok(!berryMovie({ ...p, tracks: { idle: strip } }, slot));
    assert.ok(
      !berryMovie({ ...p, atlas: { version: 2, image: "sheet" } }, slot),
    );
  }
  assert.equal(berryMovie(p, "waiting", true), "input");
  assert.ok(
    !berryMovie({ ...p, bindings: { waiting: strip } }, "waiting", true),
  );
  assert.ok(!berryMovie(p, "wave"));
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
    videoWidth: 384,
    currentTime: 1.5,
    loop: false,
    src: "",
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
  const clip = new VideoClip("test");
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
  const opaque = new VideoClip("test");
  opaque.frame(true);
  video.onloadeddata!();
  assert.equal(opaque.frame(true), undefined);
  assert.equal(releases, 2);
  assert.equal(plays, 3);
  alpha = 0;
  const player = new CompanionVideo({
    idle: "a",
    input: "b",
    waiting: "c",
    running: "d",
    review: "e",
  });
  player.frame("idle");
  video.onloadeddata!();
  assert.equal(player.frame("idle"), video);
  assert.ok(video.loop);
  assert.equal(player.frame("input"), probe);
  assert.equal(video.src, "b");
  assert.equal(video.loop, false);
  video.onloadeddata!();
  assert.equal(player.frame("input"), video);
  player.restart();
  assert.equal(video.currentTime, 0);
  assert.equal(player.frame("input"), video);
  player.frame("waiting", true);
  assert.equal(video.src, "c");
  assert.ok(video.loop);
  alpha = 255;
  video.onloadeddata!();
  assert.equal(player.frame("waiting"), undefined);
  player.frame("review");
  const before = plays;
  assert.equal(player.frame("waiting"), undefined);
  assert.equal(plays, before);
  player.dispose();
});
