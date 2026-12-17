// 使用合成的透明帧和独立访客验证图集清洗、方向、覆盖顺序与离屏舞台。
import { builtin } from "../packages/protocol";
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { createCanvas, loadImage, Path2D } from "@napi-rs/canvas";
import { importAtlas, bindStrip } from "../apps/desktop/import-art";
import { pickFrame, rows } from "../apps/desktop/artwork";
import { paint } from "../apps/desktop/paint";
Object.assign(globalThis, { Path2D });
async function atlas(height: number, invalid?: "blank" | "extra") {
  const canvas = createCanvas(1536, height),
    ctx = canvas.getContext("2d");
  for (let r = 0; r < height / 208; r++) {
    for (let c = 0; c < 8; c++) {
      if (
        c >= (rows[r]?.length ?? 8) &&
        !(r === 0 && c === 6 && invalid === "extra")
      )
        continue;
      if (invalid === "blank" && r === 1 && c === 0) continue;
      ctx.fillStyle = "rgb(" + (10 + r * 20) + "," + (20 + c * 20) + ",180)";
      ctx.fillRect(c * 192 + 40, r * 208 + 40, 112, 134);
    }
  }
  return sharp(canvas.toBuffer("image/png"))
    .webp({ lossless: true })
    .toBuffer();
}
test("两版图集逐格校验与注视帧，绑定单条动作不覆盖其他槽位", async () => {
  const p = await importAtlas(await atlas(2288));
  assert.equal(p.atlas?.version, 2);
  assert.equal(pickFrame(p, "idle", 279)?.x, 0);
  assert.equal(pickFrame(p, "idle", 280)?.x, 1);
  assert.equal(pickFrame(p, "idle", 1100)?.x, 0);
  for (let i = 0; i < 16; i++) {
    const t = (Math.PI * i) / 8;
    const f = pickFrame(p, "idle", 0, {
      x: 100 * Math.sin(t),
      y: -100 * Math.cos(t),
    });
    assert.equal(f?.y, 9 + Math.floor(i / 8));
    assert.equal(f?.x, i % 8);
  }
  const strip = Buffer.from(p.tracks!.idle.image, "base64");
  await assert.rejects(bindStrip(p, "waiting", strip, 5, 8));
  const valid = await sharp({
    create: { width: 4, height: 2, channels: 4, background: "#00000000" },
  })
    .composite([
      {
        input: {
          create: { width: 4, height: 1, channels: 4, background: "#ff0000" },
        },
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  await assert.rejects(bindStrip(p, "waiting", strip, 8, 8), /需要有角色/);
  const bound = await bindStrip(p, "waiting", valid, 4, 8);
  assert.equal(pickFrame(bound, "waiting", 375)?.x, 3);
  assert.equal(pickFrame(bound, "waiting", 375)?.rows, 1);
  assert.equal(pickFrame(bound, "running", 0)?.y, 7);
  assert.equal(pickFrame(bound, "return", 0), undefined);
  await assert.rejects(
    importAtlas(await atlas(1872, "blank")),
    /第 2 行第 1 格/,
  );
  await assert.rejects(
    importAtlas(await atlas(1872, "extra")),
    /第 1 行第 7 格/,
  );
});
test("舞台按方向和事件选帧，跳跃不叠加位移，低动态回到待机，访客并排", async () => {
  const p = await importAtlas(await atlas(1872));
  assert.equal(p.atlas?.version, 1);
  const img = await loadImage(Buffer.from(p.atlas!.image, "base64"));
  const canvas = createCanvas(320, 320),
    ctx = canvas.getContext("2d");
  const v: Parameters<typeof paint>[1] = {
    width: 320,
    size: 146,
    pet: p,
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
    load: () => img as unknown as HTMLImageElement,
  };
  function sample(x = 160, y = 224) {
    ctx.clearRect(0, 0, 320, 320);
    paint(ctx as unknown as CanvasRenderingContext2D, v);
    return ctx.getImageData(x, y, 1, 1).data;
  }
  for (const [slot, row] of [
    ["left", 2],
    ["right", 1],
    ["failed", 5],
    ["review", 8],
  ] as const) {
    v.preview = slot;
    assert.equal(sample()[0], 10 + row * 20);
  }
  v.preview = undefined;
  v.scene = { motion: "wave", slot: "waiting" };
  v.ms = 300;
  assert.equal(sample()[0], 130);
  v.scene = { motion: "jump" };
  v.ms = 470;
  assert.equal(sample(160, 258)[0], 90);
  v.reduced = true;
  assert.equal(sample()[0], 10);
  v.reduced = false;
  v.visitor = builtin("bun");
  v.scene = undefined;
  assert.equal(sample(214, 240)[0], 10);
  assert.ok(sample(106, 240)[3] > 0);
});
