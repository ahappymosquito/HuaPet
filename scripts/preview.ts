// 用两块彼此隔离的离屏画布演示送出、接收、手动回礼，画面中的两列代表不同设备。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { routines, exchangeDuration } from "../apps/desktop/exchange";
import { paint } from "../apps/desktop/paint";
import { builtin } from "../packages/protocol";
import type { Scene, Interaction } from "../apps/desktop/model";
Object.assign(globalThis, { Path2D });
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
mkdirSync("release", { recursive: true });
const name = "release/HuaPet-" + version + "-motion";
const W = 1080,
  H = 620,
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
const boards = [createCanvas(520, 520), createCanvas(520, 520)];
const events: [Interaction, number, string][] = [
  ["flower", 0, "送一朵花"],
  ["pat", 1, "主动回礼 · 摸摸头"],
  ["star", 1, "摘星星"],
  ["cuddle", 0, "主动回礼 · 抱回去"],
];
const label = (
  txt: string,
  x: number,
  y: number,
  pt: number,
  color: string,
) => {
  c.fillStyle = color;
  c.textAlign = "center";
  c.font = "bold " + pt + 'px "Microsoft YaHei UI", sans-serif';
  c.fillText(txt, x, y);
};
for (let frame = 0; frame < 24 * rate; frame++) {
  const ms = (frame * 1000) / rate,
    t = ms % 6000;
  const [motion, from, title] = events[Math.floor(ms / 6000)];
  c.fillStyle = "#faf7f1";
  c.fillRect(0, 0, W, H);
  label(title, W / 2, 52, 28, "#432e35");
  for (const i of [0, 1]) {
    const out = i === from;
    const elapsed = t - (out ? 0 : 1570);
    const active = elapsed >= 0 && elapsed < exchangeDuration;
    const scene: Scene | undefined = active
      ? { motion, exchange: out ? "out" : "in" }
      : undefined;
    const pet = builtin(i === 0 ? "fox" : "bun");
    const left = 14 + i * 532;
    c.save();
    c.beginPath();
    c.roundRect(left, 84, 520, 520, 25);
    c.clip();
    const grad = c.createLinearGradient(0, 84, 0, 604);
    grad.addColorStop(0, i ? "#c3e6f9" : "#ffddb4");
    grad.addColorStop(1, i ? "#f5fcff" : "#fff8e9");
    c.fillStyle = grad;
    c.fillRect(left, 84, 520, 520);
    for (const d of [-1, 1]) {
      c.fillStyle = i ? "#c4e5db" : "#f5ca99";
      c.beginPath();
      c.ellipse(left + 260 + d * 235, 632, 389, 110, 0, 0, 2 * Math.PI);
      c.fill();
    }
    c.fillStyle = i ? "#dcece3" : "#ffeac9";
    c.beginPath();
    c.ellipse(left + 260, 644, 403, 110, 0, 0, 2 * Math.PI);
    c.fill();
    const local = boards[i];
    const ink = local.getContext("2d") as unknown as CanvasRenderingContext2D;
    ink.clearRect(0, 0, 520, 520);
    paint(ink, {
      width: 520,
      size: 268,
      pet,
      body: {
        foot: { x: 260, y: 456 },
        phase: "still",
        facing: i ? -1 : 1,
        squash: 0,
        tilt: 0,
        stride: 0,
        asleep: false,
      },
      ms: Math.max(0, elapsed),
      clock: ms,
      look: 0,
      scene,
      side: from === 0 ? 1 : -1,
      reduced: false,
      hint: "",
      unread: false,
      load: () => undefined,
    });
    canvas.getContext("2d").drawImage(local, left, 84);
    label(
      (i ? "B" : "A") + " 端  ·  " + pet.displayName,
      left + 260,
      136,
      23,
      i ? "#265071" : "#843f21",
    );
    if (active)
      label(
        routines[motion][out ? "out" : "in"][3],
        left + 260,
        181,
        20,
        "#573d37",
      );
    c.restore();
  }
  if (frame === rate * 3)
    writeFileSync(name + ".png", canvas.toBuffer("image/png"));
  if (!pipe.stdin.write(canvas.data())) await once(pipe.stdin, "drain");
}
pipe.stdin.end();
const [exit] = await finished;
if (exit !== 0) throw Error("预览编码失败");
console.log(name + ".mp4", rate * 24, "frames");
