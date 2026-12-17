// 两端共用的动作白名单、无坐标拖动提示、位置授权与相对坐标协议，仅供实时连接使用。
import { z } from "zod";
export const tricks = {
  wave: "挥爪",
  jump: "蹦高",
  twist: "扭扭舞",
  spin: "转圈",
  bow: "鞠躬",
  peek: "躲猫猫",
  sleep: "打盹",
  zoom: "小跑",
  sneeze: "打喷嚏",
  stretch: "伸懒腰",
  float: "乘风",
  wiggle: "摇尾巴",
  juggle: "抛彩球",
  read: "读绘本",
  code: "敲键盘",
  bubbles: "吹泡泡",
  kite: "放风筝",
  munch: "啃饼干",
  listen: "听音乐",
  magic: "变魔术",
  drum: "敲小鼓",
  guitar: "弹吉他",
  camera: "拍立得",
  paint: "画彩虹",
  windmill: "转风车",
  butterfly: "追蝴蝶",
  fishing: "钓小鱼",
  basket: "拍皮球",
  rope: "跳绳",
  skate: "滑板",
  bath: "泡温泉",
  quilt: "裹被子",
  noodle: "嗦面条",
  melon: "吃西瓜",
  milk: "喝奶茶",
  corn: "爆米花",
} as const;
export const action = z.enum(["ask", "accept", "decline", "stop"]);
export const motion = z.enum([
  ...(Object.keys(tricks) as (keyof typeof tricks)[]),
  "pat",
] as const);
export const move = z.discriminatedUnion("type", [
  z.object({ type: z.literal("act"), motion }).strict(),
  z.object({ type: z.literal("drag") }).strict(),
  z
    .object({ type: z.literal("walk"), distance: z.number().min(-4).max(4) })
    .strict(),
  z
    .object({
      type: z.literal("place"),
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
    })
    .strict(),
]);
export type Move = z.infer<typeof move>;
export const mode = z.enum(["motion", "asking", "asked", "linked"]);
const pair = z.uuid();
export const upstream = z.union([
  z.object({ type: z.literal("hello"), pair }).strict(),
  z
    .object({
      type: z.literal("control"),
      pair,
      action,
      request: z.uuid().optional(),
    })
    .strict(),
  z.object({ type: z.literal("move"), pair, move }).strict(),
]);
export const downstream = z.union([
  z
    .object({
      type: z.literal("state"),
      pair,
      mode: mode.optional(),
      leader: z.boolean(),
      request: z.uuid().optional(),
    })
    .strict(),
  z.object({ type: z.literal("move"), pair, move }).strict(),
]);
export type DuetState = Extract<z.infer<typeof downstream>, { type: "state" }>;
