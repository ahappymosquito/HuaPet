// 将真实动作与桌面物理按固定时间步离屏合成到示意背景，输出可重复检查的 MP4。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Body, windowFor } from "../apps/desktop/physics";
import { paint } from "../apps/desktop/paint";
import { builtin } from "../packages/protocol";
import type { Scene } from "../apps/desktop/model";
Object.assign(globalThis, { Path2D });
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
mkdirSync("release", { recursive: true });
const name = "release/HuaPet-" + version + "-motion";
const W = 960,
  H = 540,
  rate = 30;
const canvas = createCanvas(W, H);
const c = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
const pipe = spawn(
  "ffmpeg",
  [
    "-v",
    "error",
    "-y",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-s",
    W + "x" + H,
    "-r",
    String(rate),
    "-i",
    "pipe:0",
    "-an",
    "-c:v",
    "libx264",
    "-crf",
    "16",
    "-preset",
    "fast",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    name + ".mp4",
  ],
  { stdio: ["pipe", "ignore", "inherit"], windowsHide: true },
);
const finished = once(pipe, "close");
const area = { x: 0, y: 0, width: W, height: 456 };
const size = 180,
  fox = builtin("fox"),
  bun = builtin("bun");
const body = new Body({ x: 744, y: 452 }, area, size);
body.walk(-405);
function background() {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#bce8fc");
  g.addColorStop(0.8, "#fff9eb");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  for (const [x, y, r] of [
    [190, 117, 38],
    [760, 82, 34],
    [890, 204, 18],
  ]) {
    c.fillStyle = "#ffffffa0";
    c.beginPath();
    c.ellipse(x, y, r * 2, r * 0.56, 0, 0, 7);
    c.ellipse(x - r * 0.4, y - r * 0.35, r, r, 0, 0, 7);
    c.ellipse(x + r * 0.6, y - r * 0.4, r * 0.72, r * 0.7, 0, 0, 7);
    c.fill();
  }
  for (const [x, y, col] of [
    [20, 620, "#a9dac6"],
    [930, 635, "#93cdbd"],
    [520, 708, "#d3e9ab"],
  ] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, 745, 300, 0, 0, 7);
    c.fill();
  }
  for (let i = 0; i < 30; i++) {
    c.fillStyle = i % 3 ? "#fffdee" : "#ffb878";
    c.beginPath();
    c.ellipse(18 + i * 37, 485 + 30 * Math.sin(i * 5), 4, 2, -0.45, 0, 7);
    c.fill();
  }
}
for (let frame = 0; frame < 24 * rate; frame++) {
  const t = frame / rate;
  if (frame === 96) body.grab({ ...body.point });
  if (frame === 118) body.release(true);
  const u = Math.max(0, t - 3.2);
  body.tick(1 / rate, { x: 339 + 460 * u * u, y: 452 - 350 * u });
  const { x, y, width, foot } = windowFor(body.point, area, size);
  background();
  const show = t >= 7;
  const visit = t >= 16;
  const start = visit ? 16 : t >= 13 ? 13 : t >= 10 ? 10 : 7;
  const pet = t >= 10 && t < 13 ? bun : fox;
  const scene: Scene | undefined = show
    ? {
        motion: visit
          ? "flower"
          : t >= 13
            ? "juggle"
            : t >= 10
              ? "read"
              : "bubbles",
        visit,
        pet: visit ? bun : pet,
      }
    : undefined;
  const ms = (t - start) * 1000;
  const hint =
    ms < 1500
      ? visit
        ? "我来串门啦"
        : start === 10
          ? "再翻一页"
          : start === 13
            ? "一、二、三！"
            : "呼——"
      : visit && ms > 2400 && ms < 4200
        ? "刚摘的小花"
        : "";
  c.save();
  c.translate(show ? (W - width) / 2 : x, y);
  c.beginPath();
  c.rect(0, 0, width, width);
  c.clip();
  paint(c, {
    width,
    size,
    body: {
      foot: show ? { x: width / 2, y: width - 4 } : foot,
      phase: body.phase,
      tilt: body.tilt,
      squash: body.squash,
      stride: body.stride,
      facing: show ? 1 : body.facing,
      asleep: false,
    },
    clock: t * 1000,
    ms: show ? ms : 0,
    scene,
    pet,
    look: 0,
    side: 1,
    reduced: false,
    unread: false,
    hint: show ? hint : "",
    load: () => undefined,
  });
  c.restore();
  if (frame === 19 * rate)
    writeFileSync(name + ".png", canvas.toBuffer("image/png"));
  if (!pipe.stdin.write(canvas.data())) await once(pipe.stdin, "drain");
}
pipe.stdin.end();
const [exit] = await finished;
if (exit !== 0) throw Error("预览编码失败");
console.log(name + ".mp4", rate * 24, "frames");
