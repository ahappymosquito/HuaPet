// 按时间或步幅选择原画和补帧，编排选角待机，处理撸妹裙装配色与换格混合，保留狐狸和兔子的矢量绘制。
import { animal, type Ink, type Pose } from "../../packages/animals";
import type { Pet } from "../../packages/protocol";
import { outfits, type Outfit, type Skirt } from "./artwork";
import type { Motion } from "./model";
export const frameSize = 176,
  originalFrames = 180,
  frameCount = originalFrames + 24,
  columns = 6;
// 保留前 30 行的旧编号。追加的四行按每套装扮连续编址。
export const extra = { idle: 180, walk: 186, wave: 192, code: 196, read: 200 };
let sheet: CanvasImageSource;
let layer: Ink;
let makeCanvas: () => HTMLCanvasElement;
const tinted = new Map<string, HTMLCanvasElement>();
export function prepareTransition(create: () => HTMLCanvasElement) {
  makeCanvas = create;
  const canvas = create();
  canvas.width = canvas.height = frameSize;
  layer = canvas.getContext("2d")!;
}
export function dress(texture: CanvasImageSource) {
  sheet = texture;
  tinted.clear();
}

// 在 176 像素原画坐标中避开低头时的帽檐、手中道具和遮住裙子的被子、浴桶。
function fabricArea(index: number, x: number, y: number) {
  const row = index >= extra.read ? 5 : Math.floor(index / columns),
    pose = index % columns;
  if (row === 21 || row === 22) return false;
  if (row === 2) return y >= [132, 108, 94, 110, 110, 132][pose];
  if (row === 7) return y >= [112, 118, 130, 142, 120, 110][pose];
  if (row === 9 && pose >= 3)
    return y >= 132 - (pose === 5 ? (x - 82) * 0.32 : 0);
  if (row === 6 && y < 117) return false;
  if (y < 107) return false;
  switch (row) {
    case 5:
      return x < 65 || x > 134 || y > 156 - Math.abs(x - 99) * 0.45; // 绘本
    case 13:
      return Math.abs(x - 95) > 25 - Math.max(0, y - 129) * 0.5 || y > 151; // 面碗
    case 14:
      return Math.abs(x - 94) > (y < 122 ? 5 : y < 139 ? 16 : 13); // 奶茶
    case 17:
      return x < 65 || x > 116 || y < 131; // 小鼓
    case 19: {
      // 相机抬起、放下，最后一格手里只剩照片。
      const cx = [90, 91, 92, 78, 90, 89][pose];
      if (pose === 4 && Math.abs(x - cx) < 13 && y > 145) return false;
      return (
        Math.abs(x - cx) > (pose === 5 ? 15 : 23) ||
        y > [164, 160, 131, 124, 159, 148][pose]
      );
    }
    case 20:
      return Math.abs(x - 92) > (y < 138 ? 24 : 20); // 爆米花
    case 26:
      return x < 106; // 画架
    case 27:
      return x < 119; // 钓鱼
    default:
      return true;
  }
}
// 仅对内置噜妹的粉色布料换色。保留草莓印花、毛色和透明度。
function skirtFrame(index: number, skirt: Skirt, x: number, y: number) {
  const key = skirt + index;
  const cached = tinted.get(key);
  if (cached) return cached;
  const canvas = makeCanvas();
  canvas.width = canvas.height = frameSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(sheet, x, y, frameSize, frameSize, 0, 0, frameSize, frameSize);
  const top = 94;
  const pixels = ctx.getImageData(0, top, frameSize, frameSize - top);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (
      !d[i + 3] ||
      !fabricArea(
        index,
        (i / 4) % frameSize,
        top + Math.floor(i / 4 / frameSize),
      )
    )
      continue;
    const r = d[i],
      g = d[i + 1],
      b = d[i + 2];
    // 粉布比橙色毛发更偏蓝，比白色领口更偏红。
    const a = Math.max(
      0,
      Math.min(
        1,
        (r - g - 12) / 22,
        (b - g + 48) / 24,
        (b - 76) / 48,
        (g - 74) / 48,
      ),
    );
    if (!a) continue;
    const snow = skirt === "snow";
    d[i] += a * (snow ? 12 : -15);
    d[i + 1] += a * (snow ? 43 : -g * 0.62);
    d[i + 2] += a * (snow ? 65 : -b * 0.54);
  }
  ctx.putImageData(pixels, 0, top);
  // 缓存最近的帧，避免每次刷新都读回像素。
  if (tinted.size >= 24) tinted.delete(tinted.keys().next().value!);
  tinted.set(key, canvas);
  return canvas;
}

// 数字取原画，A–F 取该动作的补帧，重复字符保留停顿。
function row(index: number, order = "012345", start = 0) {
  return [...order].map((n) =>
    n >= "A" ? start + n.charCodeAt(0) - 65 : index * columns + Number(n),
  );
}
const wave = row(1, "0A1B2B1B2B1B2C333D4442B1A5", extra.wave),
  bow = row(7, "011233324455"),
  dance = row(11, "0122134431");
const clips: Record<Motion, number[]> = {
  idle: row(0),
  walk: row(3, "0A1B2C3D4E5F", extra.walk),
  zoom: row(3, "1B2C3D4E5F0A", extra.walk),
  wave,
  jump: row(2),
  cheer: row(2),
  held: row(2, "3443"),
  air: row(2, "2343"),
  land: row(2, "45501"),
  code: row(4, "00A1B2B1B2C3C2C3C2C3C2B1B2C3D44455554D3C2B1A0", extra.code),
  read: row(5, "000111A22BB333C444555544D10", extra.read),
  spin: row(6, "00123455"),
  twist: dance,
  wiggle: row(6, "1233321"),
  bow,
  peek: row(8, "01112211333344555"),
  sleep: row(9, "00111223344455555554444555543210"),
  wake: row(9, "543210").concat(row(11, "55430")),
  sneeze: row(7, "0011041233345"),
  stretch: row(11, "001234555554310"),
  float: row(2, "234432"),
  juggle: dance,
  bubbles: row(23, "012233445554321"),
  kite: row(1, "122342"),
  munch: row(15, "00122334344555"),
  listen: row(18, "01234321012345"),
  magic: row(24, "0112344554321"),
  drum: row(17, "01234321234345"),
  guitar: row(16, "012343212345"),
  camera: row(19, "001122333445555"),
  paint: row(26, "0011223344555"),
  windmill: row(25, "00122343455"),
  butterfly: row(1, "51123442"),
  fishing: row(27, "000111223344555"),
  basket: row(29, "0123454321"),
  rope: row(2),
  skate: row(28, "012343215"),
  bath: row(22, "0011223334455"),
  quilt: row(21, "00112233344455554432"),
  noodle: row(13, "0112233344555"),
  melon: row(12, "00112233344455"),
  milk: row(14, "001223334455"),
  corn: row(20, "001223344555"),
  heart: row(10, "01233445"),
  hug: row(10, "001122333355"),
  flower: wave,
  snack: row(15),
  rain: row(0, "012210"),
  star: row(2, "1234432"),
  dance,
  bell: row(1, "12123442"),
  tea: row(10, "12234435"),
  nap: row(9, "01234455"),
  music: row(11, "122143445"),
  pat: row(1, "1B2C3D424", extra.wave),
  kiss: row(10, "122344445"),
  thanks: bow,
  cuddle: row(10, "01123335"),
  catch: row(10, "00112233"),
  nuzzle: row(10, "23355532"),
};
const idle = {
  orange: row(0, "0000000000A11B22C3333D44E55555F000000", extra.idle),
  berry: row(0, "00000000A11B22C333D44E555E4F0000000", extra.idle),
  melon: row(0, "000000A11B22C3333D44E555F1A00000000", extra.idle),
  plum: row(0, "0000000A11B222C33D44E55E4F2B1A00000", extra.idle),
};
const cycles: Partial<Record<Motion, number>> = {
  wave: 1,
  spin: 3,
  twist: 2,
  wiggle: 3,
  zoom: 5,
  drum: 4,
  guitar: 3,
  code: 2,
  read: 2,
  listen: 5,
  juggle: 4,
  bubbles: 3,
  kite: 5,
  munch: 3,
  magic: 4,
  camera: 2,
  paint: 2,
  windmill: 5,
  butterfly: 4,
  fishing: 2,
  basket: 5,
  skate: 4,
  bath: 3,
  quilt: 2,
  noodle: 3,
  melon: 3,
  milk: 3,
  corn: 4,
  dance: 2,
  music: 2,
  bell: 2,
};
function sample(frames: number[], phase: number) {
  return frames[Math.floor((phase % 1) * frames.length)];
}
export function poseFrame(
  m: Motion,
  ms: number,
  length: number,
  clock: number,
  style: Outfit | "plum",
  stride: number,
  asleep: boolean,
) {
  const rest = sample(idle[style], clock / 4600);
  if (m === "idle") return rest;
  if (m === "walk") return sample(clips.walk, (stride * 256) / 84);
  if (m === "held" || m === "air" || m === "land")
    return sample(clips[m], ms / 480);
  if (m === "sleep" && asleep) return sample([58, 59, 59, 58], clock / 3000);
  // 每段以同一时刻的待机帧衔接，切换到互动或退回桌面时对齐。
  const t = ms / length;
  if (t < 0.025 || t >= 0.975) return rest;
  if (m === "jump" || m === "cheer" || m === "rope") {
    const phase =
      m === "rope" ? (ms * 0.00142) % 1 : (t * (style === "melon" ? 3 : 2)) % 1;
    return sample(clips.jump, phase);
  }
  return sample(clips[m], ((t - 0.025) / 0.95) * (cycles[m] ?? 1));
}
type Transition = { from: number; to: number; amount: number };
export function poseTransition(
  m: Motion,
  ms: number,
  length: number,
  clock: number,
  style: Outfit | "plum",
  stride: number,
  asleep: boolean,
): number | Transition {
  // 短互动中的挥爪也要留出完整姿势，混合区间不能跨过相邻两次换格。
  const at = (offset: number) =>
    poseFrame(
      m,
      Math.max(0, ms + offset),
      length,
      Math.max(0, clock + offset),
      style,
      Math.max(0, stride + (m === "walk" ? (offset * 84) / (720 * 256) : 0)),
      asleep,
    );
  const radius =
    m === "wave" || m === "flower" || m === "code" || m === "read"
      ? Math.min(36, (length * 0.45) / (clips[m].length * (cycles[m] ?? 1)))
      : m === "idle"
        ? 36
        : 24;
  const from = at(-radius),
    to = at(radius);
  if (from === to) return from;
  // 复用播放表找到换格时刻，按绝对时间计算权重，跳帧后也不积累延迟。
  let lo = -radius,
    hi = radius;
  for (let i = 0; i < 8; i++) {
    const middle = (lo + hi) / 2;
    if (at(middle) === from) lo = middle;
    else hi = middle;
  }
  const u = (radius - hi) / (2 * radius);
  return { from, to, amount: u * u * (3 - 2 * u) };
}
// 舞台挥一次手，停在眨眼和笑脸。时刻表示到达该姿势的时间，重复帧用来停留。
type Beat = [number, number];
const greeting: Beat[] = [
  [0, 0],
  [200, 0],
  [360, extra.wave],
  [520, 7],
  [680, extra.wave + 1],
  [850, 8],
  [1030, extra.wave + 2],
  [1290, 9],
  [1470, extra.wave + 3],
  [1630, 10],
  [1900, 10],
  [2080, 8],
  [2220, extra.wave + 1],
  [2370, 7],
  [2500, extra.wave],
  [2680, 0],
  [3000, 0],
];
function castingFrame(beats: Beat[], ms: number): number | Transition {
  const next = beats.findIndex(([time]) => time > ms);
  if (next <= 0) return beats[0][1];
  const [start, from] = beats[next - 1],
    [end, to] = beats[next];
  if (from === to) return from;
  // 让清晰的姿势停留一拍，避免整段都叠着两张脸。
  const blend = Math.min(125, end - start);
  const u = (ms - end + blend) / blend;
  if (u <= 0) return from;
  return { from, to, amount: u * u * (3 - 2 * u) };
}
// 各套服装保留自己的表情顺序。展开到 6.4 秒，原画间插入补帧，不再压缩待机或穿插快速扭身。
function idleBeats(style: Outfit | "plum"): Beat[] {
  const frames = idle[style];
  return frames.map((frame, i) => [(i * 6400) / (frames.length - 1), frame]);
}
const rests = {
  orange: idleBeats("orange"),
  berry: idleBeats("berry"),
  melon: idleBeats("melon"),
  plum: idleBeats("plum"),
};
export function castingPose(
  ms: number,
  style: Outfit | "plum",
  selected: boolean,
) {
  const sister = style === "plum";
  const clock = selected
    ? ms % 15800
    : (ms * 0.88 + (sister ? 650 : 980)) % 6400;
  const frame =
    selected && clock < 3000
      ? castingFrame(greeting, clock)
      : castingFrame(rests[style], (selected ? clock - 3000 : clock) % 6400);
  const phase = ms * (sister ? 0.0019 : 0.0017) + (sister ? 1.5 : 0);
  return {
    frame,
    tilt: Math.sin(phase * 0.5) * 0.012,
    breath: 1 + 0.007 * Math.sin(phase),
  };
}
export function drawCompanion(
  c: Ink,
  skin: Pet["skin"],
  pose: Pose,
  t: number,
  look = 0,
  effort = 1,
  frame: number | Transition = 0,
  outfit: Outfit = "berry",
  skirt: Skirt = "strawberry",
) {
  if (skin !== "citrus" && skin !== "plum") {
    animal(c, skin === "bun", pose, t, look, effort);
    return;
  }
  const group = skin === "plum" ? outfits.length : outfits.indexOf(outfit);
  const cell = frameSize;
  function tile(ctx: Ink, index: number, x: number, width: number) {
    const sx = (group * columns + (index % columns)) * cell;
    const sy = Math.floor(index / columns) * cell;
    if (skin === "plum" && skirt !== "strawberry")
      ctx.drawImage(skirtFrame(index, skirt, sx, sy), x, 0, width, width);
    else ctx.drawImage(sheet, sx, sy, cell, cell, x, 0, width, width);
  }
  if (typeof frame === "number") return tile(c, frame, 8, 240);
  // 两张透明原画在独立小画布上按权重相加，避免身体变透或背景被提亮。
  layer.clearRect(0, 0, cell, cell);
  layer.globalCompositeOperation = "lighter";
  layer.globalAlpha = 1 - frame.amount;
  tile(layer, frame.from, 0, cell);
  layer.globalAlpha = frame.amount;
  tile(layer, frame.to, 0, cell);
  c.drawImage(layer.canvas, 8, 0, 240, 240);
}
