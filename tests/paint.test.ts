// 测试舞台真正输出的像素，涵盖动画连续性、低动态、访客同框与非方形自定义轨道。
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { createCanvas, Path2D, loadImage } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { paint } from "../apps/desktop/paint";
import { builtin, wishes, responses } from "../packages/protocol";
import { tricks, type Motion } from "../apps/desktop/model";
Object.assign(globalThis, { Path2D });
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
test("36 个动作分别在 30fps 时间线上输出动态画面，无空白帧或四边裁切", () => {
  const { view, frame } = render();
  for (const motion of Object.keys({
    ...tricks,
    ...wishes,
    ...responses,
  }) as Motion[]) {
    view.scene = { pet: view.pet, motion };
    const samples = new Set();
    for (let f = 0; f < 30; f++) {
      const pixels = frame(250 + (1000 * f) / 30);
      samples.add(createHash("sha1").update(pixels).digest("hex"));
      let count = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 100) count++;
      assert.ok(count > 2600, motion + " 缺帧");
      for (let i = 0; i < 320; i++)
        for (const p of [i, i + 319 * 320, i * 320, i * 320 + 319])
          assert.ok(pixels[4 * p + 3] < 50, motion + " 超出边界");
    }
    assert.ok(samples.size >= 24, motion + " 动态帧过少");
  }
});
test("1 / 1.25 / 1.5 倍离屏画布同时保留主人与访客，低动态帧静止", () => {
  for (const d of [1, 1.25, 1.5]) {
    const { view, frame } = render(d);
    view.scene = { pet: builtin("bun"), motion: "flower", visit: true };
    for (const side of [1, -1]) {
      view.side = side;
      const pixels = frame(3470);
      for (const x of [100, 220]) {
        const i = 4 * (Math.round(236 * d) * 320 * d + Math.round(x * d));
        assert.ok(pixels[i + 3] > 200);
      }
    }
    view.scene = { pet: view.pet, motion: "jump" };
    view.reduced = true;
    assert.deepEqual(Buffer.from(frame(200)), Buffer.from(frame(600)));
  }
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
