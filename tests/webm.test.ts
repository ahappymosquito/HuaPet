// 生成纯色透明测试片，核对本地转包后的时长、像素、轨道及禁止覆盖行为。
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { importFile } from "../packages/petpack";
import { convert } from "../scripts/webm";

test("透明 VP9 离线转为多轨宠物包，保留透明区、变化帧和循环时长", async (t) => {
  const tools = ["ffmpeg", "ffprobe"];
  if (
    tools.some(
      (tool) => spawnSync(tool, ["-version"], { windowsHide: true }).error,
    )
  ) {
    t.skip("本机未安装 FFmpeg 和 ffprobe");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "huapet-vp9-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "片段.webm"),
    output = join(dir, "小花.petpack");
  const pixels = Buffer.alloc(32 * 32 * 4 * 4);
  for (let f = 0; f < 4; f++)
    for (let y = 8; y < 24; y++)
      for (let x = 4 * f; x < 4 * f + 10; x++)
        pixels.writeUInt32BE(0xff8877ff, ((f * 32 + y) * 32 + x) * 4);
  const clip = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-f",
      "rawvideo",
      "-pixel_format",
      "rgba",
      "-video_size",
      "32x32",
      "-framerate",
      "4",
      "-i",
      "pipe:0",
      "-c:v",
      "libvpx-vp9",
      "-lossless",
      "1",
      "-pix_fmt",
      "yuva420p",
      file,
    ],
    { input: pixels, windowsHide: true },
  );
  assert.equal(clip.status, 0, clip.stderr.toString());
  await convert(output, "小花", file, "-", file);
  const original = readFileSync(output);
  const pet = await importFile(original, true);
  assert.equal(pet.displayName, "小花");
  assert.equal(pet.tracks?.walk, undefined);
  const idle = pet.tracks!.idle;
  assert.deepEqual(pet.tracks?.wave, idle);
  assert.equal(idle.frames, 12);
  assert.equal(idle.fps, 12);
  const { data, info } = await sharp(Buffer.from(idle.image, "base64"))
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 32 * idle.frames);
  assert.equal(data[3], 0);
  const alpha = (x: number) => data[(12 * info.width + x) * 4 + 3];
  assert.ok(alpha(5) > 200);
  assert.ok(alpha(11 * 32 + 5) < 16);
  assert.ok(alpha(11 * 32 + 16) > 200);
  await assert.rejects(convert(output, "小花", file), { code: "EEXIST" });
  assert.deepEqual(readFileSync(output), original);
});
