// 桌面窗口共享的启动页、设置、待办、天气、舞台手势、串门合影、更新、身份、衣柜、信箱、Codex 任务场景和装扮命令，不含中转凭据。
import { targets } from "./gesture";
import { displayModes } from "./tasks";
import {
  slotNames,
  outfits,
  skirts,
  type LocalPet,
  type Slot,
  type Closet,
} from "./artwork";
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
  newMessage,
  uuid,
  wish,
  reaction,
  type Letter,
  type Pet,
  type Door,
} from "../../packages/protocol";
import { action, tricks, type DuetState } from "../../packages/duet";
export { tricks };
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
  previewMessages: z.boolean(),
  autoStart: z.boolean(),
  dnd: z.boolean(),
  door: z.boolean(),
  reduced: z.boolean(),
  side: z.enum(["left", "right"]),
});
export type Todo = {
  id: string;
  text: string;
  done: boolean;
  created: number;
};
export type TodoApi = {
  endpoint: string;
  configured: boolean;
};
const todoText = z.string().trim().min(1).max(120);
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
  z.object({
    op: z.literal("todoApi"),
    action: z.enum(["save", "add"]),
    endpoint: z.string().trim().max(1024).optional(),
    key: z.string().max(2048).optional(),
    text: todoText.optional(),
  }),
  z.object({
    op: z.literal("todo"),
    action: z.enum(["add", "toggle", "remove"]),
    id: z.string().max(64).optional(),
    text: todoText.optional(),
  }),
  z.object({ op: z.literal("profile"), patch: profile.partial() }),
  z.object({ op: z.literal("message"), pair: uuid, text: newMessage }),
  z.object({ op: z.literal("outfit"), outfit: z.enum(outfits) }),
  z.object({ op: z.literal("skirt"), skirt: z.enum(skirts) }),
  z.object({
    op: z.literal("selectPet"),
    skin: z.enum(["citrus", "plum", "custom"]),
  }),
  z.object({
    op: z.literal("backdrop"),
    action: z.enum(["read", "choose", "reset"]),
  }),
  z.object({ op: z.literal("import") }),
  z.object({
    op: z.literal("ambient"),
    motion: z.enum(Object.keys(tricks) as (keyof typeof tricks)[]),
  }),
  z.object({
    op: z.literal("upgrade"),
    task: z.enum([
      "status",
      "folder",
      "save",
      "check",
      "custom",
      "install",
      "restart",
    ]),
    auto: z.boolean().optional(),
    customAuto: z.boolean().optional(),
    https: z.string().max(1024).optional(),
  }),
  z.object({ op: z.literal("simulate"), kind: wish.optional() }),
  z.object({
    op: z.literal("duet"),
    action,
    request: uuid.optional(),
    pair: uuid,
  }),
  z
    .object({ op: z.literal("outing"), body: outingRequest })
    .refine((c) => !("hostLook" in c.body), "分享合影请先确认"),
  z.object({
    op: z.literal("card"),
    action: z.enum(["save", "share"]),
    id: z.string().max(64),
  }),
  z.object({
    op: z.literal("footstep"),
    direction: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.object({ op: z.literal("engaged"), active: z.boolean() }),
  z.object({ op: z.literal("outingDemo"), start: z.boolean() }),
  doorSetting.extend({ op: z.literal("door") }),
  schedule.extend({ op: z.literal("schedule") }),
  z.object({ op: z.literal("stopSchedule") }),
  z.object({
    op: z.literal("drop"),
    cancel: z.boolean(),
    click: z.enum(targets).optional(),
  }),
  z.object({
    op: z.literal("art"),
    action: z.enum(["atlas", "strip", "reset"]),
    skin,
    slot: z.enum(slotNames),
    frames: z.int().min(1).max(32),
    fps: z.number().positive().max(24),
  }),
  z.object({ op: z.literal("codexManualApprovals"), enabled: z.boolean() }),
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
    name: petName.optional(),
    anchor: anchor.optional(),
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
      "unlink",
      "forget",
      "sync",
      "show",
      "recover",
      "menu",
      "press",
      "home",
      "mailbox",
      "photo",
      "album",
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
  linux?: boolean;
  weather?: import("./weather").WeatherState;
  todos?: Todo[];
  todoApi?: TodoApi;
  profile?: z.infer<typeof profile>;
  peerProfile?: z.infer<typeof profile>;
  messages?: boolean;
  intro?: boolean;
  duet?: DuetState;
  peerActivity?: "pat" | "drag";
  desktopSize?: number;
  outing?: OutingState;
  card?: import("./postcard").Card;
  album?: import("./postcard").Card[];
  demo?: boolean;
  push?: boolean;
  lastSync?: number;
  codex?: import("./tasks").CodexState;
  pet: LocalPet;
  closet?: Closet;
  prefs: z.infer<typeof prefs>;
  mail: Mail[];
  preview?: { id: string; label: string };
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
// 信件使用本机角色。实时访客的内置装扮来自串门状态，不经过信件或动作指令。
export type Scene =
  | {
      motion: Motion;
      localGame?: "feed" | "fish" | "drum" | "bubbles";
      exchange?: never;
      letterId?: never;
      mailId?: string;
      slot?: Slot;
      outing?: true;
      // 提问与审批使用同一个可覆盖的 waiting 槽，内置演出区分两种手势。
      question?: boolean;
      hint?: string;
    }
  | { motion: Interaction; exchange: "in" | "out"; letterId?: string };
declare global {
  interface Window {
    pet: Bridge;
  }
}
export type UpdateInfo = {
  available?: string;
  progress?: number;
  checking: boolean;
  customAuto: boolean;
  current: string;
  auto: boolean;
  source: string;
  note: string;
  pending?: string;
};
export type Bridge = {
  update: (fn: (info: UpdateInfo) => void) => void;
  size: (fn: (size: number, auto: boolean) => void) => void;
  pulse: () => void;
  run: (cmd: Command) => Promise<{
    error?: string;
    code?: string;
    state?: Snapshot;
    wheel?: boolean;
    startPage?: "wardrobe" | "pair" | "interaction";
    backdrop?: string | null;
    update?: UpdateInfo;
  }>;
  listen: (fn: (state: Snapshot) => void) => void;
  tasks: (fn: (state: import("./tasks").CodexState) => void) => void;
  play: (fn: (scene: Scene) => void) => void;
  home: (fn: (album?: boolean) => void) => void;
  inbox: (fn: (id?: string) => void) => void;
  body: (fn: (body: BodyFrame) => void) => () => void;
  hit: (inside: boolean) => void;
};
