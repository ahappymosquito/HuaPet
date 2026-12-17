// 调用桌面绘制器，将两位角色的服装、Codex 动作与同屏短片写入预览目录。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { builtin } from "../packages/protocol";
import {
  outfits,
  wardrobe,
  skirts,
  skirtNames,
  type LocalPet,
} from "../apps/desktop/artwork";
import { dress } from "../apps/desktop/companion";
import { paint } from "../apps/desktop/paint";
import { duration } from "../apps/desktop/runtime";
import { groups, tricks, type Motion } from "../apps/desktop/model";
import { costume } from "./costume";
Object.assign(globalThis, { Path2D });
dress((await costume()) as unknown as CanvasImageSource);
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const all = process.argv.includes("--all");
const w = 1280,
  h = all ? 1020 : 720,
  fps = 60,
  seconds = all ? 6 * groups.length : 26.6;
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
const sisters = skirts.map((skirt) => ({ ...builtin("plum"), skirt }));
const cast = [...pets, builtin("plum")];
function showcase(now: number) {
  const page = Math.floor(now / 6);
  const elapsed = Math.round((now - page * 6) * 1000);
  for (const [index, motion] of groups[page].items.entries()) {
    const col = index % 4,
      row = Math.floor(index / 4);
    const x = 160 + col * 320,
      y = row * 340 + 282;
    const ms = elapsed % duration(motion);
    const size = [
      "float",
      "jump",
      "rope",
      "kite",
      "juggle",
      "butterfly",
      "spin",
      "magic",
      "zoom",
    ].includes(motion)
      ? 199
      : 242;
    actor(
      cast[(page + row + col) % 4],
      x,
      y,
      size,
      now,
      motion,
      ms / 1000,
      col < 2 ? 1 : -1,
    );
    label(tricks[motion], x, y + 39, 21, true);
  }
}
function frame(i: number) {
  const now = i / fps;
  c.drawImage(background as unknown as CanvasImageSource, 0, 0);
  if (all) return showcase(now);
  if (now < 4.6) {
    const looks = now < 2.3 ? pets : sisters;
    for (const [j, item] of looks.entries()) {
      const x = 227 + 413 * j;
      actor(item, x, 551, 440, now, "idle", now, 1);
      const title =
        "skirt" in item ? skirtNames[item.skirt] : wardrobe[item.outfit].title;
      label(title, x, 622, 26, true);
    }
    return;
  }
  const beats: [number, number, Motion, Motion, string, string][] = [
    [4.6, 2, "wave", "peek", "眨眼比耶", "躲猫猫"],
    [7.2, 1, "spin", "jump", "转个圈", "蹦一下"],
    [9.8, 2, "code", "read", "专注工作", "查看回复"],
    [15.4, 2, "melon", "noodle", "西瓜噜吃西瓜", "噜妹嗦面"],
    [21, 0, "guitar", "drum", "橘子吉他手", "小鼓手"],
  ];
  const [start, index, left, right, a, b] = beats.findLast(
    ([at]) => now >= at,
  )!;
  const t = now - start;
  actor(pets[index], 357, 594, 517, now, left, t, 1);
  actor(
    sisters[index],
    923,
    594,
    right === "jump" ? 452 : 477,
    now,
    right,
    t,
    -1,
  );
  label(a, 357, 667, 25, true);
  label(b, 923, 667, 25, true);
}
mkdirSync("release/资料/预览", { recursive: true });
const target =
  "release/资料/预览/HuaPet-" + version + (all ? "-actions" : "-wardrobe");
const name =
  existsSync(target + ".mp4") || existsSync(target + ".png")
    ? target + "-" + Date.now()
    : target;
frame(Math.round(2.38 * fps));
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
