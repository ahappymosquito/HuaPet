// 在柔光背景中逐帧调用桌面绘制器输出性格试装、Codex 动作与两只宠物的同屏预览。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { builtin } from "../packages/protocol";
import { outfits, wardrobe, type LocalPet } from "../apps/desktop/artwork";
import { dress } from "../apps/desktop/companion";
import { paint } from "../apps/desktop/paint";
import type { Motion } from "../apps/desktop/model";
import { costume } from "./costume";
Object.assign(globalThis, { Path2D });
dress((await costume()) as unknown as CanvasImageSource);
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const w = 1280,
  h = 720,
  fps = 60,
  seconds = 18;
const stage = createCanvas(w, h),
  c = stage.getContext("2d") as unknown as CanvasRenderingContext2D;
const background = createCanvas(w, h),
  b = background.getContext("2d");
const wall = b.createLinearGradient(0, 0, 0, h);
for (const [at, color] of [
  [0, "#e1d1c2"],
  [0.55, "#efdecb"],
  [0.7, "#dfc5ac"],
  [0.84, "#efd5ba"],
  [1, "#f9e5d2"],
] as const)
  wall.addColorStop(at, color);
b.fillStyle = wall;
b.fillRect(0, 0, w, h);
const sun = b.createRadialGradient(265, 216, 12, 265, 216, 810);
sun.addColorStop(0, "#fffcf1cf");
sun.addColorStop(1, "#fffcf100");
b.fillStyle = sun;
b.fillRect(0, 0, w, h);
b.save();
b.transform(1, 0, -0.43, 1, 0, 0);
for (const x of [65, 470, 870]) {
  const light = b.createLinearGradient(x, 0, x + 370, 0);
  light.addColorStop(0, "#fff6dc00");
  light.addColorStop(0.18, "#fffae835");
  light.addColorStop(0.73, "#fffae860");
  light.addColorStop(1, "#fffae800");
  b.fillStyle = light;
  b.fillRect(x, 0, 370, h);
}
b.restore();
const label = (s: string, x: number, y: number, size: number, bold = false) => {
  c.fillStyle = bold ? "#56382b" : "#78574a";
  c.textAlign = "center";
  c.font = (bold ? "bold " : "") + size + 'px "Microsoft YaHei UI", sans-serif';
  c.fillText(s, x, y);
};
function actor(
  p: LocalPet,
  x: number,
  y: number,
  size: number,
  clock: number,
  motion: Motion,
  t: number,
  face: 1 | -1,
) {
  c.save();
  c.translate(x + size * 0.055, y + size * 0.003);
  c.scale(size * 0.49, size * 0.059);
  const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, "#67341f56");
  shadow.addColorStop(1, "#67341f00");
  c.fillStyle = shadow;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  paint(c, {
    pet: p,
    width: w,
    size,
    body: {
      foot: { x, y },
      facing: face,
      asleep: false,
      tilt: 0,
      squash: 0,
      stride: 0,
      phase: "still",
    },
    scene: { motion },
    ms: t * 1000,
    clock: clock * 1000,
    side: 1,
    reduced: false,
    unread: false,
    load: () => undefined,
    hint: "",
    look: 0,
  });
}
const pets = outfits.map((outfit) => ({ ...builtin("citrus"), outfit }));
function frame(i: number) {
  const now = i / fps;
  c.drawImage(background as unknown as CanvasImageSource, 0, 0);
  if (now < 6) {
    for (const [j, item] of pets.entries()) {
      const x = 227 + 413 * j;
      const offset = now - j * 0.14;
      const jumping = offset >= 3,
        act = jumping ? offset - 3 : offset - 0.2;
      actor(
        item,
        x,
        551,
        414,
        now,
        act < 0 ? "idle" : jumping ? "jump" : "wave",
        Math.max(0, act),
        -1,
      );
      const style = wardrobe[item.outfit];
      label(style.title, x, 622, 26, true);
      label(style.trait, x, 661, 19);
    }
  } else {
    const task = now < 12;
    const t = now - (task ? 6 : 12);
    actor(
      pets[task ? 1 : 2],
      361,
      603,
      task ? 554 : 500,
      now,
      task ? "code" : t < 2.6 ? "wave" : "jump",
      task ? t : t < 2.6 ? t : t - 2.6,
      -1,
    );
    actor(
      builtin("plum"),
      915,
      603,
      task ? 549 : 498,
      now,
      task ? "read" : t < 1 ? "idle" : t < 3.6 ? "wave" : "jump",
      task ? t : t < 1 ? t : t < 3.6 ? t - 1 : t - 3.6,
      1,
    );
    label(task ? "专注工作" : "噜噜", 361, 673, 25, true);
    label(task ? "查看回复" : "噜妹", 915, 673, 25, true);
  }
}
mkdirSync("release", { recursive: true });
const target = "release/HuaPet-" + version + "-wardrobe";
const name =
  existsSync(target + ".mp4") || existsSync(target + ".png")
    ? target + "-" + Date.now()
    : target;
frame(0);
writeFileSync(name + ".png", stage.toBuffer("image/png"), { flag: "wx" });
const proc = spawn(
  "ffmpeg",
  [
    "-v",
    "error",
    "-n",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-s",
    w + "x" + h,
    "-r",
    String(fps),
    "-i",
    "pipe:0",
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "15",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    name + ".mp4",
  ],
  { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] },
);
const completed = once(proc, "close");
for (let i = 0; i < fps * seconds; i++) {
  frame(i);
  if (!proc.stdin.write(stage.data())) await once(proc.stdin, "drain");
}
proc.stdin.end();
if ((await completed)[0] !== 0) throw Error("预览编码失败");
console.log(name + ".mp4");
