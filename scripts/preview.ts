// 用两块独立画布生成噜噜和噜妹的动作、寄信与回礼预览，存入预览目录。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { routines, exchangeDuration } from "../apps/desktop/exchange";
import { room } from "../apps/desktop/room";
import { Continuity } from "../apps/desktop/continuity";
import { paint } from "../apps/desktop/paint";
import { builtin } from "../packages/protocol";
import { tricks, type Scene, type Interaction } from "../apps/desktop/model";
import { dress } from "../apps/desktop/companion";
import { costume } from "../scripts/costume";
Object.assign(globalThis, { Path2D });
dress((await costume()) as unknown as CanvasImageSource);
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
mkdirSync("release/资料/预览", { recursive: true });
const name = "release/资料/预览/HuaPet-" + version + "-motion";
const W = 1080,
  H = 620,
  rate = 60;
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
const interior = createCanvas(520, 520);
room(
  interior.getContext("2d") as unknown as CanvasRenderingContext2D,
  520,
  520,
);
const flows = [new Continuity(), new Continuity()];
const boards = [createCanvas(520, 520), createCanvas(520, 520)];
const events: [Interaction, number, string][] = [
  ["flower", 0, "送一朵花"],
  ["pat", 1, "主动回礼 · 摸摸头"],
  ["star", 1, "摘星星"],
  ["cuddle", 0, "主动回礼 · 抱回去"],
];
const days = [
  ["bath", "quilt"],
  ["camera", "paint"],
  ["guitar", "drum"],
  ["butterfly", "windmill"],
  ["basket", "rope"],
  ["fishing", "skate"],
  ["noodle", "milk"],
  ["melon", "corn"],
] as const;
const sheet = createCanvas(1120, 1160),
  draw = sheet.getContext("2d");
draw.fillStyle = "#f8f5ec";
draw.fillRect(0, 0, 1120, 1160);
const seconds = (events.length + days.length) * 6;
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
for (let frame = 0; frame < seconds * rate; frame++) {
  const ms = (frame * 1000) / rate,
    t = ms % 6000;
  const n = Math.floor(ms / 6000),
    day = n < days.length ? days[n] : undefined;
  const [motion, from, title] = events[day ? 0 : n - days.length];
  c.fillStyle = "#faf7f1";
  c.fillRect(0, 0, W, H);
  label(
    day ? "睡衣小窝  ·  " + String(n + 1).padStart(2, "0") : title,
    W / 2,
    52,
    28,
    "#432e35",
  );
  for (const i of [0, 1]) {
    const out = i === from;
    const elapsed = day ? t : t - (out ? 0 : 1570);
    const active = elapsed >= 0 && elapsed < exchangeDuration;
    const scene: Scene | undefined = day
      ? { motion: day[i] }
      : active
        ? { motion, exchange: out ? "out" : "in" }
        : undefined;
    const pet = builtin(i === 0 ? "citrus" : "plum");
    const left = 14 + i * 532;
    c.save();
    c.beginPath();
    c.roundRect(left, 84, 520, 520, 25);
    c.clip();
    canvas.getContext("2d").drawImage(interior, left, 84);
    const local = boards[i];
    const ink = local.getContext("2d") as unknown as CanvasRenderingContext2D;
    ink.clearRect(0, 0, 520, 520);
    paint(ink, {
      flow: flows[i],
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
      i ? "#9b4c48" : "#843f21",
    );
    if (day) {
      label(tricks[day[i]], left + 260, 181, 20, "#573d37");
      const still = [2, 1.21, 1.35, 2.47, 1.05, 2.08, 1.3, 1.23][n];
      if (frame % (rate * 6) === Math.round(still * rate)) {
        const p = n * 2 + i,
          dx = (p % 4) * 280,
          dy = Math.floor(p / 4) * 290;
        draw.fillStyle = i ? "#ffe9e1" : "#ffedcf";
        draw.beginPath();
        draw.roundRect(dx + 5, dy + 5, 270, 280, 23);
        draw.fill();
        draw.drawImage(local, dx + 6, dy, 268, 268);
        draw.fillStyle = "#4c3b37";
        draw.textAlign = "center";
        draw.font = 'bold 18px "Microsoft YaHei UI", sans-serif';
        draw.fillText(tricks[day[i]], dx + 140, dy + 264);
      }
    } else if (active)
      label(
        routines[motion][out ? "out" : "in"][3],
        left + 260,
        181,
        20,
        "#573d37",
      );
    c.restore();
  }
  if (frame === rate * 49 + 20)
    writeFileSync(name + ".png", canvas.toBuffer("image/png"));
  if (!pipe.stdin.write(canvas.data())) await once(pipe.stdin, "drain");
}
pipe.stdin.end();
writeFileSync(name + "-sheet.png", sheet.toBuffer("image/png"));
const [exit] = await finished;
if (exit !== 0) throw Error("预览编码失败");
console.log(name + ".mp4", rate * seconds, "frames");
