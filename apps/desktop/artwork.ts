// 本机装扮、动作槽位、Codex 图集时长和方向选帧。网络宠物包沿用四轨协议。
import type { Pet } from "../../packages/protocol";
export const slots = {
  idle: "待机",
  right: "向右走",
  left: "向左走",
  wave: "挥爪",
  jump: "跳跃",
  failed: "失败",
  waiting: "等待审批",
  running: "专注工作",
  review: "查看回复",
  depart: "出门",
  arrive: "到访",
  return: "回家",
} as const;
export type Slot = keyof typeof slots;
export const slotNames = Object.keys(slots) as Slot[];
export type Strip = { image: string; fps: number; frames: number };
export const outfits = ["berry", "sea", "sun"] as const;
export type Outfit = (typeof outfits)[number];
export const wardrobe = {
  berry: { title: "草莓奶油", trait: "温柔", detail: "慢慢点头，轻轻挥手" },
  sea: {
    title: "海盐蓝格",
    trait: "沉稳",
    detail: "目光停得久，抬手稳，落手慢",
  },
  sun: {
    title: "柠檬汽水",
    trait: "活泼",
    detail: "挥手更快，起跳更高，还会补一小跳",
  },
};
export type Art = {
  outfit?: Outfit;
  atlas?: { version: 1 | 2; image: string };
  bindings?: Partial<Record<Slot, Strip>>;
};
export type LocalPet = Pet & Art;
const timing = (n: number, ms: number, last: number) => [
  ...(Array(n - 1).fill(ms) as number[]),
  last,
];
export const rows = [
  [280, 110, 110, 140, 140, 320],
  timing(8, 120, 220),
  timing(8, 120, 220),
  timing(4, 140, 280),
  timing(5, 140, 280),
  timing(8, 140, 240),
  timing(6, 150, 260),
  timing(6, 120, 220),
  timing(6, 150, 280),
];
const periods = rows.map((row) => row.reduce((a, b) => a + b));
export function pickFrame(
  p: Art,
  slot: Slot | undefined,
  ms: number,
  look?: { x: number; y: number },
) {
  if (!slot) return;
  const binding = p.bindings?.[slot];
  if (binding)
    return {
      image: binding.image,
      cols: binding.frames,
      rows: 1,
      x: Math.floor((ms * binding.fps) / 1000) % binding.frames,
      y: 0,
    };
  if (!p.atlas) return;
  const version = p.atlas.version;
  let y = slotNames.indexOf(slot),
    x = 0;
  if (y >= rows.length || y < 0) return;
  if (
    version === 2 &&
    slot === "idle" &&
    look &&
    Math.hypot(look.x, look.y) > 6
  ) {
    const index =
      (Math.round((Math.atan2(look.x, -look.y) * 8) / Math.PI) + 16) % 16;
    y = 9 + Math.floor(index / 8);
    x = index % 8;
  } else {
    let t = ms % periods[y];
    while (x < rows[y].length - 1 && t >= rows[y][x]) t -= rows[y][x++];
  }
  return { image: p.atlas.image, cols: 8, rows: version === 1 ? 9 : 11, x, y };
}
export function fallback(slot: Slot) {
  return slot === "left" || slot === "right"
    ? "walk"
    : slot === "wave" ||
        slot === "waiting" ||
        slot === "depart" ||
        slot === "arrive"
      ? "wave"
      : slot === "jump" || slot === "return"
        ? "happy"
        : "idle";
}
