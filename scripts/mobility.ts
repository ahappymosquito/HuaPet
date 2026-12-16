// 复用真实物理积分和角色绘制，以固定鼠标轨迹输出 60 fps 桌面预览。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { costume } from "./costume";
import { dress } from "../apps/desktop/companion";
import { Continuity } from "../apps/desktop/continuity";
import { Body } from "../apps/desktop/physics";
import { paint } from "../apps/desktop/paint";
import { builtin } from "../packages/protocol";
import type { Scene } from "../apps/desktop/model";
Object.assign(globalThis, { Path2D });
dress((await costume()) as unknown as CanvasImageSource);
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
mkdirSync("release/资料/预览", { recursive: true });
const file = "release/资料/预览/HuaPet-" + version + "-desktop";
const width = 1080,
  height = 600,
  size = 268,
  rate = 60;
const screen = createCanvas(width, height),
  c = screen.getContext("2d");
const sheet = createCanvas(1200, 1100),
  d = sheet.getContext("2d");
const clip = spawn(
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
    "1080x600",
    "-r",
    "60",
    "-i",
    "pipe:0",
    "-an",
    "-c:v",
    "libx264",
    "-crf",
    "15",
    "-preset",
    "fast",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    file + ".mp4",
  ],
  { stdio: ["pipe", "ignore", "inherit"], windowsHide: true },
);
const done = once(clip, "close");
const ease = (v: number) => {
  const u = Math.max(0, Math.min(1, v));
  return u * u * (3 - 2 * u);
};
const samples = [
  37, 63, 76, 93, 105, 122, 196, 232, 260, 290, 312, 328, 363, 405, 447, 513,
];
for (const girl of [false, true]) {
  const body = new Body(
    { x: 199, y: 541 },
    { x: 0, y: 0, width, height: 545 },
    size,
  );
  body.facing = 1;
  const flow = new Continuity(),
    pet = builtin(girl ? "plum" : "citrus");
  const bg = c.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, girl ? "#fceee7" : "#fcf4dc");
  bg.addColorStop(1, girl ? "#e6d6d8" : "#e3e0ce");
  for (let frame = 0; frame < 600; frame++) {
    const t = frame / rate;
    if (frame === 27) body.walk(466);
    const drag = frame >= 207 && frame < 306;
    const cursor = {
      x:
        665 -
        286 * ease((t - 3.45) / 0.88) +
        83 * Math.sin((t - 4.33) * 5) * ease((t - 4.33) / 0.28) +
        Math.max(0, t - 4.93) * 1160,
      y:
        420 -
        202 * ease((t - 3.45) / 0.86) +
        53 * ease((t - 4.3) / 0.52) -
        Math.max(0, t - 4.94) * 490,
    };
    if (frame === 207) body.grab(cursor);
    if (frame === 306) body.release(true);
    body.tick(1 / rate, drag ? cursor : undefined);
    let scene: Scene | undefined;
    if (t >= 7.05) scene = { motion: t < 8.15 ? "wave" : "bow" };
    c.fillStyle = bg;
    c.fillRect(0, 0, width, height);
    c.fillStyle = "#ffffff85";
    c.fillRect(0, 546, width, 54);
    c.fillStyle = "#643d32";
    c.font = 'bold 27px "Microsoft YaHei UI"';
    c.textAlign = "left";
    c.fillText(pet.displayName, 44, 57);
    c.font = '19px "Microsoft YaHei UI"';
    c.fillStyle = "#805f52";
    c.fillText(
      t < 3.45
        ? "起步与收步"
        : drag
          ? "抓起与跟手"
          : t < 7.05
            ? "甩出与落地"
            : t < 8.15
              ? "挥手"
              : "收手与鞠躬",
      146,
      56,
    );
    c.textAlign = "right";
    c.font = '17px "Microsoft YaHei UI"';
    c.fillText("花伴    /    睡衣小窝", 1034, 56);
    c.fillStyle = "#ae827a45";
    c.fillRect(0, 596, width, 4);
    c.fillStyle = "#c07b59";
    c.fillRect(0, 596, (width * (t + (girl ? 10 : 0))) / 20, 4);
    paint(c as unknown as CanvasRenderingContext2D, {
      flow,
      width,
      size,
      body: {
        phase: body.phase,
        facing: body.facing,
        foot: body.point,
        stride: body.stride,
        gait: body.gait,
        altitude: 541 - body.point.y,
        tilt: body.tilt,
        squash: body.squash,
        asleep: false,
      },
      scene,
      ms: (t - (t >= 8.15 ? 8.15 : 7.05)) * 1000,
      clock: (t + (girl ? 10 : 0)) * 1000,
      look: 0,
      side: 1,
      pet,
      reduced: false,
      unread: false,
      hint: "",
      load: () => undefined,
    });
    if (drag) {
      c.save();
      c.translate(cursor.x, cursor.y);
      c.fillStyle = "#fff";
      c.strokeStyle = "#4c382d";
      c.lineWidth = 2;
      c.lineJoin = "round";
      const arrow = new Path2D("M0 0L4 29L11 22L18 35L24 32L17 19L27 18Z");
      c.fill(arrow);
      c.stroke(arrow);
      c.restore();
    }
    if (samples.includes(frame)) {
      const i = samples.indexOf(frame);
      if (girl === i >= 8)
        d.drawImage(
          screen,
          Math.min(width - 340, Math.max(0, body.point.x - 170)),
          Math.max(i === 10 ? 31 : 68, body.point.y - 291),
          340,
          312,
          (i % 4) * 300,
          Math.floor(i / 4) * 275,
          300,
          275,
        );
    }
    if (!clip.stdin.write(screen.data())) await once(clip.stdin, "drain");
  }
}
clip.stdin.end();
if ((await done)[0] !== 0) throw Error("渲染失败");
writeFileSync(file + ".png", sheet.toBuffer("image/png"));
