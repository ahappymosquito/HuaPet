// 桌面窗口共享的设置、天气关心、身份、限时消息、Codex 联动和装扮命令，不含中转凭据。
import { displayModes } from "./tasks";
import { slotNames, outfits, type LocalPet, type Slot } from "./artwork";
import type { BodyFrame } from "./physics";
import { z } from "zod";
import {
  anchor,
  skin,
  code,
  doorSetting,
  outingRequest,
  type OutingState,
  interval,
  petName,
  profile,
  shortText,
  retention,
  uuid,
  wish,
  reaction,
  type Letter,
  type Pet,
  type Door,
} from "../../packages/protocol";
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
export const groups = [
  {
    title: "新鲜事",
    items: [
      "bath",
      "fishing",
      "drum",
      "camera",
      "butterfly",
      "rope",
      "guitar",
      "skate",
      "basket",
      "paint",
      "windmill",
      "quilt",
    ],
  },
  {
    title: "小食光",
    items: [
      "noodle",
      "melon",
      "milk",
      "corn",
      "read",
      "code",
      "munch",
      "listen",
      "magic",
      "bubbles",
      "kite",
      "juggle",
    ],
  },
  {
    title: "小表情",
    items: [
      "wave",
      "jump",
      "twist",
      "spin",
      "bow",
      "peek",
      "sleep",
      "zoom",
      "sneeze",
      "stretch",
      "float",
      "wiggle",
    ],
  },
] as const satisfies readonly {
  title: string;
  items: readonly (keyof typeof tricks)[];
}[];
export const trickIcons: Record<keyof typeof tricks, string> = {
  wave: "👋",
  jump: "🎈",
  twist: "🎶",
  spin: "🌀",
  bow: "🌼",
  peek: "🌱",
  sleep: "🌙",
  zoom: "🐾",
  sneeze: "🍃",
  stretch: "☀️",
  float: "☁️",
  wiggle: "🧡",
  juggle: "🤹",
  read: "📖",
  code: "⌨️",
  bubbles: "🫧",
  kite: "🪁",
  munch: "🍪",
  listen: "🎧",
  magic: "🪄",
  drum: "🥁",
  guitar: "🎸",
  camera: "📷",
  paint: "🎨",
  windmill: "🌬️",
  butterfly: "🦋",
  fishing: "🎣",
  basket: "🏀",
  rope: "➰",
  skate: "🛹",
  bath: "♨️",
  quilt: "🛏️",
  noodle: "🍜",
  melon: "🍉",
  milk: "🧋",
  corn: "🍿",
};
export type Motion =
  | keyof typeof tricks
  | z.infer<typeof wish>
  | z.infer<typeof reaction>
  | "idle"
  | "catch"
  | "nuzzle"
  | "held"
  | "air"
  | "land"
  | "walk"
  | "wake";
export const prefs = z.object({
  roam: z.boolean(),
  inertia: z.boolean(),
  bubbles: z.boolean(),
  size: z.int().min(80).max(240),
  autoSize: z.boolean(),
  hideFullscreen: z.boolean(),
  mailHours: retention,
  dnd: z.boolean(),
  door: z.boolean(),
  reduced: z.boolean(),
  side: z.enum(["left", "right"]),
});
const schedule = z.object({
  pair: uuid,
  version: uuid.optional(),
  kind: wish,
  hours: interval,
});
export type Schedule = z.infer<typeof schedule>;
export const command = z.discriminatedUnion("op", [
  // null 关闭，空串使用本机网络位置，其余为用户指定的城市。
  z
    .object({
      op: z.literal("weather"),
      city: z
        .string()
        .trim()
        .max(60)
        .regex(/^[\p{L}\p{M} .,'·，-]*$/u)
        .nullable(),
    })
    .strict(),
  z
    .object({
      op: z.literal("care"),
      pair: uuid,
      reading: uuid,
      action: z.enum(["send", "skip"]),
    })
    .strict(),
  z.object({ op: z.literal("preferences"), patch: prefs.partial().strict() }),
  z.object({ op: z.literal("profile"), patch: profile.partial() }),
  z.object({ op: z.literal("message"), pair: uuid, text: shortText }),
  z.object({ op: z.literal("outfit"), outfit: z.enum(outfits) }),
  z.object({
    op: z.literal("ambient"),
    motion: z.enum(Object.keys(tricks) as (keyof typeof tricks)[]),
  }),
  z.object({
    op: z.literal("upgrade"),
    task: z.enum(["status", "folder", "save", "check", "restart"]),
    auto: z.boolean().optional(),
    https: z.string().max(1024).optional(),
  }),
  z.object({ op: z.literal("simulate"), kind: wish.optional() }),
  z.object({ op: z.literal("outing"), body: outingRequest }),
  z.object({ op: z.literal("outingDemo"), start: z.boolean() }),
  doorSetting.extend({ op: z.literal("door") }),
  schedule.extend({ op: z.literal("schedule") }),
  z.object({ op: z.literal("stopSchedule") }),
  z.object({
    op: z.literal("drop"),
    cancel: z.boolean(),
    click: z.enum(["actor", "badge"]).optional(),
  }),
  z.object({
    op: z.literal("art"),
    action: z.enum(["atlas", "strip", "reset"]),
    skin,
    slot: z.enum(slotNames),
    frames: z.int().min(1).max(32),
    fps: z.number().positive().max(24),
    draft: z.string().optional(),
  }),
  z.object({
    op: z.literal("codexDisplay"),
    display: z.enum(displayModes),
  }),
  z.object({
    op: z.literal("codex"),
    task: z.enum([
      "connect",
      "enable",
      "disable",
      "user",
      "project",
      "remove",
      "probe",
      "open",
      "ignore",
    ]),
    key: z.int().positive().optional(),
  }),
  z.object({
    op: z.literal("save"),
    outfit: z.enum(outfits).optional(),
    draft: z.string().optional(),
    name: petName,
    anchor,
    skin,
  }),
  z.object({
    op: z.literal("do"),
    motion: z.enum(
      Object.keys(tricks) as [keyof typeof tricks, ...(keyof typeof tricks)[]],
    ),
  }),
  z.object({ op: z.literal("enter"), url: z.string().max(240), code }),
  z.object({ op: z.literal("bind"), code }),
  z.object({ op: z.literal("share"), peer: uuid, pair: uuid }),
  z.object({ op: z.literal("send"), kind: wish, pair: uuid }),
  z.object({ op: z.literal("open"), id: uuid }),
  z.object({ op: z.literal("revoke"), id: uuid }),
  z.object({ op: z.literal("respond"), id: uuid, kind: reaction }),
  z.object({
    op: z.enum([
      "invite",
      "introSeen",
      "import",
      "unlink",
      "forget",
      "sync",
      "show",
      "recover",
      "menu",
      "press",
      "drag",

      "pat",
      "state",
      "quit",
    ]),
  }),
]);
export type Command = z.infer<typeof command>;
export type Mail = Letter & {
  seen: boolean;
  mock?: boolean;
  pending?: boolean;
};
export type Snapshot = {
  weather?: import("./weather").WeatherState;
  profile?: z.infer<typeof profile>;
  peerProfile?: z.infer<typeof profile>;
  messages?: boolean;
  intro?: boolean;
  desktopSize?: number;
  outing?: OutingState;
  demo?: boolean;
  push?: boolean;
  lastSync?: number;
  codex?: import("./tasks").CodexState;
  pet: LocalPet;
  prefs: z.infer<typeof prefs>;
  mail: Mail[];
  pending: number;
  online: boolean;
  account?: string;
  peer?: string;
  pair?: string;
  shared?: string;
  actionsOnly: boolean;
  managed?: boolean;
  door?: Door;
  schedule?: Schedule & { next: number };
  error?: string;
  server?: string;
};
export type Interaction = Letter["kind"] | NonNullable<Letter["answer"]>;
// 舞台只从本机 Snapshot 取角色，互动指令不能携带另一端的形象。
export type Scene =
  | {
      motion: Motion;
      exchange?: never;
      letterId?: never;
      slot?: Slot;
      hint?: string;
    }
  | { motion: Interaction; exchange: "in" | "out"; letterId?: string };
declare global {
  interface Window {
    pet: Bridge;
  }
}
export type UpdateInfo = {
  current: string;
  auto: boolean;
  source: string;
  note: string;
  pending?: string;
};
export type Bridge = {
  size: (fn: (size: number, auto: boolean) => void) => void;
  pulse: () => void;
  run: (cmd: Command) => Promise<{
    error?: string;
    code?: string;
    imported?: LocalPet;
    draft?: string;
    state?: Snapshot;
    update?: UpdateInfo;
  }>;
  listen: (fn: (state: Snapshot) => void) => void;
  tasks: (fn: (state: import("./tasks").CodexState) => void) => void;
  play: (fn: (scene: Scene) => void) => void;
  inbox: (fn: (id?: string) => void) => void;
  body: (fn: (body: BodyFrame) => void) => () => void;
  hit: (inside: boolean) => void;
};
