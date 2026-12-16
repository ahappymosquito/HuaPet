// 从离屏舞台的像素验证性格装扮、动作连续性、低动态、信件及自定义轨道。
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { createCanvas, Path2D, loadImage } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { duration } from "../apps/desktop/runtime";
import { paint } from "../apps/desktop/paint";
import { builtin, wishes, responses } from "../packages/protocol";
import { tricks, type Motion } from "../apps/desktop/model";
import { outfits } from "../apps/desktop/artwork";
import { command } from "../apps/desktop/model";
import { leap } from "../apps/desktop/plush";
import { dress } from "../apps/desktop/companion";
import { costume } from "../scripts/costume";
Object.assign(globalThis, { Path2D });
dress((await costume()) as unknown as CanvasImageSource);
function render(scale = 1) {
  const canvas = createCanvas(320 * scale, 320 * scale);
  const c = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
  c.scale(scale, scale);
  const view: Parameters<typeof paint>[1] = {
    width: 320,
    size: 146,
    pet: builtin("fox"),
    body: {
      phase: "still",
      facing: 1,
      foot: { x: 160, y: 292 },
      tilt: 0,
      squash: 0,
      stride: 0,
      asleep: false,
    },
    ms: 0,
    clock: 0,
    side: 1,
    look: 0,
    reduced: false,
    unread: false,
    hint: "",
    load: () => undefined,
  };
  const frame = (ms: number) => {
    view.clock = view.ms = ms;
    c.clearRect(0, 0, 320, 320);
    paint(c, view);
    return canvas.data();
  };
  return { view, frame };
}
test("52 个动作分别在 60fps 时间线上输出动态画面，无空白帧或四边裁切", () => {
  const { view, frame } = render();
  for (const motion of Object.keys({
    ...tricks,
    ...wishes,
    ...responses,
  }) as Motion[]) {
    view.pet = builtin("citrus");
    view.scene = { motion };
    const samples = new Set();
    for (let f = 0; f < 60; f++) {
      const pixels = frame(250 + (1000 * f) / 60);
      samples.add(createHash("sha1").update(pixels).digest("hex"));
      let count = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 100) count++;
      assert.ok(count > 2600, motion + " 缺帧");
      for (let i = 0; i < 320; i++)
        for (const p of [i, i + 319 * 320, i * 320, i * 320 + 319])
          assert.ok(pixels[4 * p + 3] < 50, motion + " 超出边界");
    }
    assert.ok(samples.size >= 48, motion + " 动态帧过少");
  }
});
test("每端始终只绘制本机角色，16 组双向互动均有独立画面且低动态静止", () => {
  for (const d of [1, 1.25, 1.5]) {
    const { view, frame } = render(d);
    view.pet = builtin("plum");
    const interactions = { ...wishes, ...responses };
    for (const motion of Object.keys(
      interactions,
    ) as (keyof typeof interactions)[]) {
      for (const side of [1, -1]) {
        view.side = side;
        const seen = new Set<string>();
        for (const exchange of ["in", "out"] as const) {
          view.scene = { motion, exchange };
          const input = frame(1480);
          const i = 4 * (Math.round(221 * d) * 320 * d + Math.round(160 * d));
          assert.ok(input[i + 3] > 200, motion + " 本机宠物必须留在中心");
          seen.add(createHash("sha1").update(input).digest("hex"));
        }
        assert.equal(seen.size, 2, motion);
      }
    }
    view.reduced = true;
    assert.deepEqual(Buffer.from(frame(200)), Buffer.from(frame(1600)));
  }
});
test("自定义角色接收心意只用本机贴图，切换动作时不闪现默认角色", async () => {
  const { view, frame } = render();
  const strip = createCanvas(80, 80);
  const ink = strip.getContext("2d");
  ink.fillStyle = "#17bd71";
  ink.fillRect(0, 0, 80, 80);
  const image = await loadImage(strip.toBuffer("image/png"));
  view.pet = {
    ...view.pet,
    skin: "custom",
    tracks: {
      idle: { image: "own", frames: 1, fps: 1 },
      wave: { image: "pending", frames: 1, fps: 1 },
    },
  };
  const seen = new Set<string>();
  view.load = (key) => {
    seen.add(key);
    return key === "own" ? (image as unknown as HTMLImageElement) : undefined;
  };
  view.scene = { motion: "flower", exchange: "in" };
  const data = frame(300);
  assert.deepEqual([...seen], ["pending", "own"]);
  assert.deepEqual(
    [...data.subarray((160 + 209 * 320) * 4, (160 + 209 * 320) * 4 + 3)],
    [23, 189, 113],
  );
});
test("自定义双帧横向轨道根据帧率换帧，保持原始透明区", async () => {
  const strip = createCanvas(160, 60),
    ctx = strip.getContext("2d");
  ctx.fillStyle = "red";
  ctx.fillRect(0, 0, 80, 60);
  ctx.fillStyle = "blue";
  ctx.fillRect(80, 0, 80, 60);
  const { view, frame } = render();
  view.pet = {
    ...view.pet,
    skin: "custom",
    tracks: { idle: { fps: 2, image: "test", frames: 2 } },
  };
  const image = await loadImage(strip.toBuffer("image/png"));
  assert.equal(image.naturalWidth, 160);
  view.load = () => image as unknown as HTMLImageElement;
  const i = (160 + 245 * 320) * 4;
  assert.equal(frame(100)[i], 255);
  assert.equal(frame(600)[i + 2], 255);
  assert.equal(frame(100)[3], 0);
});
test("睡衣搭档的 16 组双向互动，准备、传递、回应、待机在分段处无跳变", () => {
  const { view, frame } = render();
  const motions = { ...wishes, ...responses };
  for (const skin of ["citrus", "plum"] as const) {
    view.pet = builtin(skin);
    for (const motion of Object.keys(motions) as (keyof typeof motions)[]) {
      for (const exchange of ["out", "in"] as const) {
        view.side = exchange === "in" ? -1 : 1;
        view.scene = { motion, exchange };
        for (const ms of [850, 2640, 4200]) {
          const before = Buffer.from(frame(ms - 1)),
            after = frame(ms);
          let delta = 0;
          for (let i = 0; i < before.length; i++)
            delta += Math.abs(before[i] - after[i]);
          assert.ok(
            delta < 80000,
            [skin, motion, exchange, ms, delta].join(" "),
          );
        }
      }
    }
  }
});
test("两只角色的 36 个日常动作都平滑退回待机", () => {
  const { view, frame } = render();
  for (const skin of ["citrus", "plum"] as const) {
    view.pet = builtin(skin);
    for (const motion of Object.keys(tricks) as (keyof typeof tricks)[]) {
      view.scene = { motion };
      const ms = duration(motion),
        before = Buffer.from(frame(ms - 1)),
        after = frame(ms);
      let delta = 0;
      for (let i = 0; i < before.length; i++)
        delta += Math.abs(before[i] - after[i]);
      assert.ok(delta < 80000, [skin, motion, ms, delta].join(" "));
    }
  }
});
test("三种内裤只改变噜噜的布料，挥手速度和蹦跳轨迹跟随性格", () => {
  const { view, frame } = render();
  const shirt = new Set(),
    pants = new Set(),
    plum = new Set(),
    gestures = new Set();
  const hash = (pixels: Buffer) =>
    createHash("sha256").update(pixels).digest("hex");
  for (const outfit of outfits) {
    view.pet = { ...builtin("citrus"), outfit };
    view.scene = undefined;
    // 静态模式排除三种性格各自的呼吸、转头节奏，单独检查印花边界。
    view.reduced = true;
    const still = frame(900);
    view.reduced = false;
    shirt.add(hash(still.subarray(0, 320 * 239 * 4)));
    pants.add(hash(still.subarray(320 * 250 * 4)));
    view.scene = { motion: "wave" };
    gestures.add(hash(frame(1230).subarray(0, 320 * 244 * 4)));
    view.pet = { ...builtin("plum"), outfit };
    plum.add(hash(frame(1230)));
  }
  assert.equal(shirt.size, 1);
  assert.equal(pants.size, 3);
  assert.equal(gestures.size, 3);
  assert.equal(plum.size, 1);
  assert.ok(leap(0.8, "sun").height > leap(0.8, "berry").height);
  assert.ok(leap(0.8, "berry").height > leap(0.8, "sea").height);
  for (const id of outfits) {
    assert.equal(leap(1.66, id).height > 0, id === "sun");
    assert.equal(leap(2.6, id).height, 0);
  }
});
test("装扮保存支持旧版未传性格的设置，拒绝任意服装名", () => {
  const base = {
    op: "save",
    skin: "citrus",
    name: "噜噜",
    anchor: { x: 0.5, y: 0.92 },
    prefs: {
      roam: true,
      inertia: true,
      bubbles: true,
      size: 120,
      dnd: false,
      door: true,
      reduced: false,
      side: "left",
    },
  };
  for (const outfit of [undefined, ...outfits])
    assert.ok(command.safeParse({ ...base, outfit }).success);
  assert.ok(!command.safeParse({ ...base, outfit: "other" }).success);
});
