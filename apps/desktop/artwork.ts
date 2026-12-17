// 本机角色与访客的装扮、动作槽位、Codex 图集时长和方向选帧。串门只交换内置编号。
import { builtin, type Pet, type GuestLook } from "../../packages/protocol";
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
export const outfits = ["orange", "berry", "melon"] as const;
export type Outfit = (typeof outfits)[number];
export const skirts = ["strawberry", "snow", "holly"] as const;
export type Skirt = (typeof skirts)[number];
export const skirtNames = {
  strawberry: "草莓粉裙",
  snow: "雪绒白裙",
  holly: "冬青红裙",
};
export const wardrobe = {
  orange: {
    title: "经典橙裤",
    trait: "松弛",
    detail: "仰头看橘子，打个大哈欠",
  },
  berry: { title: "草莓裤", trait: "贴心", detail: "歪头脸红，捧着脸送飞吻" },
  melon: { title: "西瓜裤", trait: "使坏", detail: "斜眼偷瞄，捂嘴笑完装无辜" },
};
// 0.3.10 已选的蓝格和柠檬分别迁移到橙裤与西瓜裤。
export function currentOutfit(id: unknown): Outfit {
  if (id === "sea" || id === "orange") return "orange";
  if (id === "sun" || id === "melon") return "melon";
  return "berry";
}
export type Art = {
  outfit?: Outfit;
  skirt?: Skirt;
  atlas?: { version: 1 | 2; image: string };
  bindings?: Partial<Record<Slot, Strip>>;
};
export type LocalPet = Pet & Art;
export function visitingLook(p: LocalPet): GuestLook | undefined {
  if (p.skin === "plum")
    return { skin: p.skin, skirt: p.skirt ?? "strawberry" };
  if (p.skin === "citrus")
    return { skin: p.skin, outfit: currentOutfit(p.outfit) };
}
export function guestPet(look: GuestLook): LocalPet {
  return { ...builtin(look.skin), ...look };
}
export type Closet = Pick<Art, "outfit" | "skirt"> & {
  names?: Partial<Record<Pet["skin"], string>>;
};

// 装扮舞台与双人状态共用本机的两只角色。当前角色优先，衣柜只记录上次切走时的样子。
export function castPet(
  { pet, closet }: { pet: LocalPet; closet?: Closet },
  skin: "citrus" | "plum",
): LocalPet {
  if (pet.skin === skin) return pet;
  const item = builtin(skin);
  return {
    ...item,
    displayName: closet?.names?.[skin] ?? item.displayName,
    ...(skin === "plum"
      ? { skirt: closet?.skirt }
      : { outfit: closet?.outfit }),
  };
}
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
