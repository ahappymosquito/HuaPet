// 客户端与中转共享角色默认名、串门合影与装扮白名单、配对、永久私信、心意和同步契约。
import { z } from "zod";
export const wishes = {
  heart: "送爱心",
  hug: "抱一抱",
  flower: "送花花",
  snack: "分饼干",
  rain: "来撑伞",
  star: "摘星星",
  dance: "跳支舞",
  bell: "打招呼",
  tea: "喝口茶",
  nap: "道晚安",
  cheer: "加加油",
  music: "唱首歌",
} as const;
export const responses = {
  pat: "摸摸头",
  kiss: "亲一下",
  thanks: "收下啦",
  cuddle: "抱回去",
} as const;
export const wish = z.enum(
  Object.keys(wishes) as [keyof typeof wishes, ...(keyof typeof wishes)[]],
);
export const reaction = z.enum(
  Object.keys(responses) as [
    keyof typeof responses,
    ...(keyof typeof responses)[],
  ],
);
export const uuid = z.uuid();
export const code = z.string().regex(/^[\w-]{16,100}$/);
export const anchor = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export const petName = z
  .string()
  .trim()
  .min(1)
  .max(18)
  .regex(/^[^\p{C}]+$/u);
export const track = z.object({
  frames: z.int().min(1).max(32),
  fps: z.number().positive().max(24),
  image: z
    .string()
    .min(1)
    .max(14 * 1024 * 1024),
});
export const tracks = z
  .object({
    idle: track,
    walk: track.optional(),
    happy: track.optional(),
    wave: track.optional(),
  })
  .strict();
export const companions = {
  fox: "橘子",
  bun: "雪团",
  citrus: "噜噜",
  plum: "撸妹",
} as const;
export const skin = z.enum(["fox", "bun", "citrus", "plum", "custom"]);
export const pet = z
  .object({
    schemaVersion: z.literal(1),
    displayName: petName,
    anchor,
    skin,
    tracks: tracks.optional(),
  })
  .strict()
  .refine((p) => (p.skin === "custom" ? !!p.tracks : !p.tracks));
export type Pet = z.infer<typeof pet>;
export const builtin = (skin: keyof typeof companions): Pet => ({
  schemaVersion: 1,
  skin,
  displayName: companions[skin],
  anchor: { x: 0.5, y: 0.92 },
});
// 门牌仅公开收件人选择的最短间隔。0 只允许手动来信。
export const interval = z.literal([6, 12, 24]);
export const doorSetting = z
  .object({ pair: uuid, hours: z.union([z.literal(0), interval]) })
  .strict();
export const door = z.object({
  hours: doorSetting.shape.hours,
  peerHours: doorSetting.shape.hours,
  current: uuid.nullable(),
  lastAuto: z.int().nonnegative().nullable(),
});
export type Door = z.infer<typeof door>;
export const hour = 3600000;
export const messageLimit = 60;
export const countChars = (s: string) => Array.from(s).length;
export const workStates = {
  unset: "未设置",
  available: "有空聊聊",
  focus: "专注工作",
  codex: "等 Codex 跑完",
  meeting: "开会中",
  break: "休息一下",
  away: "暂时离开",
  done: "下班啦",
} as const;
export const profile = z
  .object({
    name: z.union([petName, z.literal("")]),
    status: z.enum(
      Object.keys(workStates) as [
        keyof typeof workStates,
        ...(keyof typeof workStates)[],
      ],
    ),
  })
  .strict();
export type Profile = z.infer<typeof profile>;
export const shortText = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]+$/u);
export const newMessage = shortText.refine(
  (s) => countChars(s) <= messageLimit,
);
// 已保存的旧版长消息仍可读取，旧版投递附带的期限只用于兼容识别。
export const note = z.union([
  z.object({ text: newMessage }).strict(),
  z.object({ text: shortText, hours: z.literal([1, 24, 72, 168]) }).strict(),
]);
export const send = z
  .object({
    pair: uuid,
    nonce: uuid,
    version: uuid.optional(),
    kind: wish,
    note: note.optional(),
    automatic: z.literal(true).optional(),
  })
  .strict()
  .refine((b) => !b.note || (b.kind === "bell" && !b.automatic && !b.version));
export const reply = z
  .object({ pair: uuid, nonce: uuid, kind: reaction })
  .strict();
export const version = z.object({
  id: uuid,
  sha: z.string().regex(/^[a-f0-9]{64}$/),
  size: z
    .int()
    .positive()
    .max(15 * 1024 * 1024),
});
export const letter = z.object({
  text: shortText.optional(),
  id: uuid,
  pair: uuid,
  nonce: uuid,
  incoming: z.boolean(),
  automatic: z.literal(true).optional(),
  kind: wish,
  created: z.int(),
  asset: version.nullable(),
  answer: reaction.nullable(),
  answeredAt: z.int().nullable().optional(),
});
export type Letter = z.infer<typeof letter>;
export const hospitality = z.enum(["off", "ask", "allow"]);
export const outingAction = z.enum([
  "invite",
  "accept",
  "decline",
  "recall",
  "sendHome",
  "gift",
]);
// 邀请只附带内置形象的枚举值。旧端没有这两个字段时仍能邀请和接待。
export const guestLook = z.discriminatedUnion("skin", [
  z
    .object({
      skin: z.literal("citrus"),
      outfit: z.enum(["orange", "berry", "melon"]),
    })
    .strict(),
  z
    .object({
      skin: z.literal("plum"),
      skirt: z.enum(["strawberry", "snow", "holly"]),
    })
    .strict(),
]);
export type GuestLook = z.infer<typeof guestLook>;
export const postcard = z
  .object({ guest: guestLook, host: guestLook })
  .strict();
export const outingRequest = z.union([
  z.object({ pair: uuid, mode: hospitality }).strict(),
  z
    .object({
      pair: uuid,
      id: uuid,
      action: z.literal("invite"),
      guest: guestLook.optional(),
    })
    .strict(),
  z
    .object({
      pair: uuid,
      id: uuid,
      action: z.literal("gift"),
      hostLook: guestLook.optional(),
    })
    .strict(),
  z
    .object({
      pair: uuid,
      id: uuid,
      action: outingAction.exclude(["invite", "gift"]),
    })
    .strict(),
]);
export type OutingRequest = z.infer<typeof outingRequest>;
export const outingState = z.object({
  guestLooks: z.literal(true).optional(),
  postcards: z.literal(true).optional(),
  mode: hospitality,
  peerMode: hospitality,
  now: z.number(),
  current: z
    .object({
      id: uuid,
      host: z.boolean(),
      guest: guestLook.optional(),
      card: postcard.optional(),
      phase: z.enum(["pending", "away", "gift", "ended"]),
      expires: z.number(),
    })
    .optional(),
  gifts: z.int().nonnegative(),
});
export type OutingState = z.infer<typeof outingState>;
export const outingDuration = 30000;
export const page = z.object({
  messages: z.literal(true).optional(),
  permanentMail: z.literal(true).optional(),
  peerProfile: profile.optional(),
  outing: outingState.optional(),
  pair: uuid.nullable(),
  peer: uuid.nullable(),
  cursor: z.int().nonnegative(),
  reset: z.boolean(),
  more: z.boolean(),
  letters: z.array(letter),
  revoked: z.array(uuid),
  door: door.optional(),
  actionsOnly: z.literal(true).optional(),
  managed: z.boolean().optional(),
});
export const lifetime = 7 * 86400000;
export const maxFile = 10 * 1024 * 1024;
export const maxWire = 15 * 1024 * 1024;
export const defaultServer = "https://pet.tingle272.xyz";
