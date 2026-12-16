// 在无图形界面的 Node 环境检查所有姿势、入场时序、多屏边界和归档限制。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import sharp from "sharp";
import { ZipFile } from "yazl";
import { animal, type Pose } from "../packages/animals";
import { builtin, wishes, responses, maxFile } from "../packages/protocol";
import { importFile } from "../packages/petpack";
import { idleDeck } from "../apps/desktop/behavior";
import { groups, trickIcons, tricks, type Motion } from "../apps/desktop/model";
import { movement, timeline, clampPosition } from "../apps/desktop/runtime";

Object.assign(globalThis, { Path2D });
function sprite(bunny: boolean, pose: Pose, n: number) {
  const canvas = createCanvas(256, 256);
  animal(
    canvas.getContext("2d") as unknown as CanvasRenderingContext2D,
    bunny,
    pose,
    (n * Math.PI) / 4,
  );
  return canvas.toBuffer("image/png");
}
test("52 个自主动作、心意和回礼，19 种姿势各采样两只宠物的 8 个关键帧", async () => {
  const motions = Object.keys({
    ...tricks,
    ...wishes,
    ...responses,
  }) as Motion[];
  assert.equal(motions.length, 52);
  const poses = new Set<Pose>([
    "rest",
    "blink",
    "receive",
    "carry",
    "land",
    "air",
  ]);
  for (const m of motions)
    for (let i = 0; i < 2600; i += 50) {
      const f = movement(m, i);
      assert.ok([f.x, f.y, f.sx, f.sy, f.angle].every(Number.isFinite));
      poses.add(f.pose);
    }
  assert.equal(poses.size, 19);
  for (const p of poses)
    for (const bunny of [false, true])
      for (let n = 0; n < 8; n++) {
        const { data, info } = await sharp(sprite(bunny, p, n))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        assert.equal(info.channels, 4);
        assert.equal(data[3], 0);
        assert.ok(data[(128 * 256 + 128) * 4 + 3] > 0);
      }
});
test("单角色互动分段与负坐标显示器约束", () => {
  const scene = { motion: "flower", exchange: "in" } as const;
  assert.deepEqual(
    [0, 1200, 2900, 4200].map((t) => timeline(scene, t)),
    ["wave", "nuzzle", "wiggle", "idle"],
  );
  assert.deepEqual(
    [0, 1200, 2900, 4200].map((t) =>
      timeline({ ...scene, exchange: "out" }, t),
    ),
    ["peek", "wave", "bow", "idle"],
  );
  assert.deepEqual(
    clampPosition(
      { x: -2200, y: 980 },
      { x: -1920, y: -240, width: 1920, height: 1080 },
      220,
    ),
    { x: -1920, y: 620 },
  );
});
async function pack(name: string, image: Buffer, frames = 2) {
  const zip = new ZipFile();
  zip.addBuffer(
    Buffer.from(
      JSON.stringify({
        schemaVersion: 1,
        displayName: "桃桃",
        anchor: { x: 0.5, y: 0.9 },
        tracks: { idle: { image: name, frames, fps: 12 } },
      }),
    ),
    "manifest.json",
  );
  zip.addBuffer(image, "cat.png");
  zip.end();
  const bytes = [];
  for await (const c of zip.outputStream) bytes.push(Buffer.from(c));
  return Buffer.concat(bytes);
}
test("宠物包规范、单图重编码、拒绝越界和无效格式", async () => {
  const buf = await sharp(sprite(true, "rest", 0))
    .webp()
    .toBuffer();
  const p = await importFile(await pack("cat.png", buf), true);
  assert.equal(p.tracks?.idle.frames, 2);
  assert.equal(
    (await sharp(Buffer.from(p.tracks!.idle.image, "base64")).metadata())
      .format,
    "png",
  );
  for (const path of [
    "../cat.png",
    "https://x/cat.png",
    "/cat.png",
    "abc.svg",
  ]) {
    const bytes = await pack(path, buf);
    await assert.rejects(() => importFile(bytes, true));
  }
  await assert.rejects(async () =>
    importFile(await pack("cat.png", buf, 3), true),
  );
  await assert.rejects(() => importFile(Buffer.from("<svg/>"), false));
  await assert.rejects(() => importFile(Buffer.alloc(maxFile + 1), true));
});
test("动作列表与图标齐全，35 个待机动作不重复且跨轮不连放", () => {
  const items = groups.flatMap((g) => [...g.items]).sort();
  assert.deepEqual(items, Object.keys(tricks).sort());
  assert.deepEqual(items, Object.keys(trickIcons).sort());
  const choose = idleDeck(() => 0.38);
  let last: string | undefined;
  for (let k = 0; k < 5; k++) {
    const deck = Array.from({ length: 35 }, choose);
    assert.equal(new Set(deck).size, 35);
    assert.ok(!deck.includes("zoom"));
    assert.notEqual(deck[0], last);
    last = deck.at(-1);
  }
});
