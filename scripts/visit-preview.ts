// 将模拟投递的双端串门短片写入预览目录，不读取个人配置或发信。
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { builtin, type Letter } from "../packages/protocol";
import { drawActor } from "../apps/desktop/paint";
import { dress } from "../apps/desktop/companion";
import { drawParcel } from "../apps/desktop/exchange";
import { room } from "../apps/desktop/room";
import type { Motion } from "../apps/desktop/model";
import { costume } from "./costume";
import { VisitLab } from "./visit-lab";

Object.assign(globalThis, { Path2D });
dress((await costume()) as unknown as CanvasImageSource);
const invitation: Letter = {
  id: "demo",
  pair: "lab",
  nonce: "trip",
  kind: "bell",
  incoming: true,
  answer: null,
  asset: null,
  created: 0,
};
const trip = new VisitLab(invitation.pair, invitation.nonce);
const home = builtin("citrus"),
  friend = builtin("plum");
const canvas = createCanvas(1120, 660);
const ctx = canvas.getContext("2d");
const ink = ctx as unknown as CanvasRenderingContext2D;
const background = createCanvas(520, 520);
room(
  background.getContext("2d") as unknown as CanvasRenderingContext2D,
  520,
  520,
);
const fps = 30;
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const name = "release/资料/预览/HuaPet-" + version + "-visit";
const output = existsSync(name + ".mp4")
  ? name + "-" + Date.now() + ".mp4"
  : name + ".mp4";
mkdirSync("release/资料/预览", { recursive: true });
const encoder = spawn(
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
    "1120x660",
    "-r",
    String(fps),
    "-i",
    "pipe:0",
    "-an",
    "-c:v",
    "libx264",
    "-crf",
    "16",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    output,
  ],
  { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] },
);
const done = once(encoder, "close");
const ease = (x: number) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
function label(
  text: string,
  x: number,
  y: number,
  size: number,
  color = "#55384a",
) {
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.font = "bold " + size + 'px "Microsoft YaHei UI", sans-serif';
  ctx.fillText(text, x, y);
}
function sparkle(x: number, ms: number) {
  if (ms < 0 || ms >= 650) return;
  const u = ms / 650;
  ctx.save();
  ctx.globalAlpha = 1 - u * u;
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.4 + u * 0.42,
      r = (28 + 115 * ease(u)) * (i % 2 ? 1 : 0.78);
    ctx.save();
    ctx.translate(x + Math.cos(angle) * r, 335 + Math.sin(angle) * r - u * 34);
    ctx.rotate(angle);
    ctx.fillStyle = i % 3 ? "#fffce7" : "#ffc059";
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4,
        radius = (k % 2 ? 3 : 11) * (1 - u * 0.55);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
function actor(
  clock: number,
  pet: typeof home,
  x: number,
  dir: number,
  motion: Motion,
  ms: number,
  gift = false,
) {
  const foot = { x, y: 458 },
    size = 224;
  const body = {
    phase: "still" as const,
    foot,
    facing: dir < 0 ? (-1 as const) : (1 as const),
    tilt: 0,
    squash: 0,
    stride: ms / 1500,
    asleep: false,
  };
  drawActor(
    ink,
    pet,
    motion,
    ms,
    foot,
    size,
    {
      width: 520,
      size,
      body,
      pet,
      ms,
      clock,
      look: 0,
      reduced: false,
      side: 1,
      unread: false,
      hint: "",
      load: () => undefined,
    },
    dir,
  );
  if (gift)
    drawParcel(
      ink,
      "thanks",
      false,
      1510,
      { x, y: 448 + 3 * Math.sin(clock / 180) },
      size,
      dir,
      520,
    );
}
function frame(now: number) {
  if (now === 2400) trip.observe("host", invitation, 2400);
  if (now === 7800)
    trip.observe(
      "guest",
      { ...invitation, incoming: false, answer: "thanks" },
      7800,
    );
  const state = trip.frame(now);
  const ms = state.ms;
  const captions = [
    "噜噜想去找噜妹玩",
    "一眨眼，噜噜出门了",
    "叮咚！有客人来啦",
    "噜妹送了一封心意信",
    "带上回礼，准备回家",
    "回来啦！还带了一封信",
  ];
  const step = [2400, 3050, 5000, 6850, 8400].filter((at) => now >= at).length;
  ctx.fillStyle = "#fff8ee";
  ctx.fillRect(0, 0, 1120, 660);
  label(captions[step], 560, 52, 30);
  for (const side of [0, 1]) {
    ctx.save();
    ctx.translate(28 + 544 * side, 83);
    ctx.beginPath();
    ctx.roundRect(0, 0, 520, 520, 28);
    ctx.clip();
    ctx.drawImage(background, 0, 0);
    ctx.fillStyle = "#fffaf1ef";
    ctx.beginPath();
    ctx.roundRect(146, 24, 228, 46, 23);
    ctx.fill();
    label(side ? "B  ·  噜妹的小窝" : "A  ·  噜噜的小窝", 260, 55, 21);
    if (!side) {
      if (state.phase === "home") actor(now, home, 260, 1, "wave", now);
      if (state.phase === "visiting") sparkle(260, ms);
      if (state.phase === "returned" && ms >= 600) {
        sparkle(260, ms - 600);
        actor(now, home, 260, 1, "hug", (ms - 600) % 2300, state.gift);
      }
    } else {
      const here = state.phase === "visiting";
      const shift = here
        ? ease(ms / 700)
        : state.phase === "returned"
          ? 1 - ease(ms / 750)
          : 0;
      const x = 260 + 109 * shift;
      const offering = here && ms >= 2600 && ms < 3950;
      actor(
        now,
        friend,
        x,
        -1,
        offering ? "hug" : here ? "wave" : "idle",
        offering ? ms - 2600 : ms % 2500,
      );
      if (here && ms >= 650) {
        sparkle(150, ms - 650);
        actor(
          now,
          home,
          150,
          1,
          ms < 2600 ? "wave" : "hug",
          ms < 2600 ? ms - 650 : ms - 2600,
          ms >= 3950,
        );
        if (offering) {
          const u = ease((ms - 2600) / 1350);
          ctx.save();
          ctx.globalAlpha = ease((ms - 2600) / 240);
          drawParcel(
            ink,
            "thanks",
            false,
            1510,
            { x: 345 - 195 * u, y: 448 - 65 * 4 * u * (1 - u) },
            224,
            1,
            520,
          );
          ctx.restore();
        }
      }
      if (state.phase === "returned") sparkle(150, ms);
    }
    ctx.restore();
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i <= step ? "#bd5a50" : "#e9d7c9";
    ctx.beginPath();
    ctx.roundRect(401 + i * 54, 629, 48, 6, 3);
    ctx.fill();
  }
}
for (let i = 0; i < 12 * fps; i++) {
  frame((i * 1000) / fps);
  if (!encoder.stdin.write(canvas.data())) await once(encoder.stdin, "drain");
}
encoder.stdin.end();
if ((await done)[0] !== 0)
  throw Error("串门短片编码失败，请检查 FFmpeg 或目标文件是否已存在");
console.log(output);
