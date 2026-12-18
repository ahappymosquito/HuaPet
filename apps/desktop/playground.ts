// 桌宠本机游玩的状态、手势、弧形排布与道具命中。时间使用舞台单调时钟，不发送伙伴动作。
import type { Point } from "./physics";
import type { Motion } from "./model";
import { courseDuration } from "./play-poses";
export const labels = {
  rub: "摸摸",
  feed: "喂食",
  games: "玩耍",
  mailbox: "信箱",
  menu: "更多",
  rps: "猜拳",
  bubbles: "泡泡",
  fish: "钓鱼",
  drum: "小鼓",
  course: "跨跳",
  rock: "石头",
  paper: "布",
  scissors: "剪刀",
  photo: "合影",
  album: "相册",
  cookie: "饼干",
  bubble: "泡泡",
  float: "浮标",
  beat: "鼓面",
  fly: "蝴蝶",
  heart: "爱心",
  leaf: "叶子",
  catch: "胖鱼",
  left: "左走",
  right: "右走",
  close: "收起",
};
export type Key = keyof typeof labels;
export type Control = Point & { id: Key; r: number; button?: boolean };
export type Layout = {
  width: number;
  size: number;
  foot: Point;
  builtIn?: boolean;
  reduced?: boolean;
};
type Game =
  | "wheel"
  | "games"
  | "rub"
  | "feed"
  | "rps"
  | "bubbles"
  | "fish"
  | "drum"
  | "course"
  | "fly"
  | "result";
const root: Key[] = ["rub", "feed", "games", "mailbox", "menu"];
const games: Key[] = ["rps", "bubbles", "fish", "drum", "course"];
const hands: Key[] = ["rock", "paper", "scissors"];
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function controlAt(controls: Control[], p: Point) {
  return controls.find((c) => distance(c, p) <= c.r);
}
// 在脚底锚点上方展开。靠顶时翻到下方，靠边时把弧度让给较宽的一侧。
export function arc(
  { width: w, foot, size }: Layout,
  items: Key[] = root,
): Control[] {
  const x = foot.x,
    y = foot.y - size * 0.44,
    up = y >= w / 2 ? 1 : -1;
  const gap = 30,
    room = Math.max(y, w - y) - gap;
  let radius = Math.min(room, Math.max(91, size * 0.66));
  const half = (space: number) =>
    Math.asin(clamp((space - gap) / radius, 0, 1));
  while (
    radius + 1 <= room &&
    radius * (half(x) + half(w - x)) < 54 * (items.length - 1)
  )
    radius++;
  const left = half(x),
    right = half(w - x);
  return items.map((id, i) => {
    const a =
      -left +
      (left + right) * (items.length === 1 ? 0.5 : i / (items.length - 1));
    return {
      id,
      x: x + radius * Math.sin(a),
      y: y - up * radius * Math.cos(a),
      r: 24,
      button: true,
    };
  });
}
export function bodyPart({ foot, size }: Layout, p: Point): Key | undefined {
  const x = (p.x - foot.x) / size,
    y = (foot.y - p.y) / size;
  if (y >= -0.01 && y < 0.14 && Math.abs(x) < 0.24)
    return x < 0 ? "left" : "right";
  if (y > 0.22 && y < 0.41 && Math.abs(x) > 0.13 && Math.abs(x) < 0.36)
    return "rps";
}
export class HoverTrail {
  private points: (Point & { t: number })[] = [];
  clear() {
    this.points = [];
  }
  sample({ foot, size }: Layout, p: Point, now: number) {
    const x = (p.x - foot.x) / size,
      y = (foot.y - p.y) / size;
    if (Math.abs(x) > 1 || y < 0 || y > 1.22 || p.x < 0) {
      this.clear();
      return;
    }
    const prev = this.points.at(-1);
    if (prev && now - prev.t > 240) this.clear();
    else if (prev && distance(prev, { x, y }) < 0.018) return;
    this.points.push({ x, y, t: now });
    this.points = this.points.filter((a) => now - a.t < 1200);
    const a = this.points;
    if (a.length < 4) return;
    if (a.every((q) => q.y >= 0.58 && q.y <= 0.96 && Math.abs(q.x) < 0.39)) {
      let dir = 0,
        turns = 0,
        edge = a[0].x;
      for (const q of a) {
        const dx = q.x - edge;
        if (Math.abs(dx) > 0.115 && Math.sign(dx) !== dir) {
          dir = Math.sign(dx);
          turns++;
          edge = q.x;
        } else if (dx * dir > 0) edge = q.x;
      }
      if (turns >= 3) {
        this.clear();
        return "rub";
      }
      if (turns >= 2) return "blink";
    }
    const circle = a.filter((q) => now - q.t < 800);
    if (circle.length < 8) return;
    const xs = circle.map((q) => q.x),
      ys = circle.map((q) => q.y);
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys);
    if (w < 0.21 || h < 0.21 || Math.min(w, h) < 0.53 * Math.max(w, h)) return;
    const cx = Math.min(...xs) + w / 2,
      cy = Math.min(...ys) + h / 2;
    let turn = 0,
      last = 0;
    for (const [i, q] of circle.entries()) {
      const angle = Math.atan2(q.y - cy, q.x - cx);
      if (i) turn += Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
      last = angle;
    }
    if (
      Math.abs(turn) > 5.35 &&
      distance(circle[0], circle.at(-1)!) < Math.max(w, h) * 0.35
    ) {
      this.clear();
      return "fly";
    }
  }
}
export function mouth({ foot, size }: Layout) {
  return { x: foot.x, y: foot.y - size * 0.51 };
}
export const beatMs = 580;
export class Playground {
  mode?: Game;
  start = 0;
  end = 0;
  count = 0;
  message = "";
  motion: Motion = "idle";
  prize?: Key;
  pair?: [Key, Key];
  dragging?: Point;
  butterfly?: Point;
  private lastMove = 0;
  private lastBeat = 0;
  private firstBeat = 0;
  private lastPop = 0;
  private drumStarted = false;
  private caughtAt = 0;
  private origin?: Point;
  readonly trail = new HoverTrail();
  get menu() {
    return (
      this.mode === "wheel" || this.mode === "games" || this.mode === "rps"
    );
  }
  close() {
    this.mode = undefined;
    this.dragging = undefined;
    this.butterfly = undefined;
    this.prize = undefined;
    this.pair = undefined;
    this.message = "";
    this.count = 0;
    this.motion = "idle";
    this.lastPop = 0;
    this.trail.clear();
    this.drumStarted = false;
    this.caughtAt = 0;
    this.origin = undefined;
  }
  open(mode: Game, now: number) {
    this.close();
    this.mode = mode;
    this.start = now;
    this.end =
      now +
      {
        wheel: 8500,
        games: 8500,
        rub: 1600,
        feed: 5800,
        rps: 9000,
        bubbles: 9000,
        fish: 5600,
        drum: 11000,
        course: courseDuration,
        fly: 5300,
        result: 2250,
      }[mode];
    if (mode === "rub") this.motion = "nuzzle";
    if (mode === "fish") this.motion = "fishing";
    if (mode === "bubbles") this.motion = "bubbles";
    if (mode === "drum") this.motion = "drum";
    if (mode === "fly") {
      this.motion = "wave";
      this.lastMove = now;
    }
  }
  private result(now: number, motion: Motion, message: string, prize?: Key) {
    this.open("result", now);
    this.motion = motion;
    this.message = message;
    this.prize = prize;
    if (motion === "guitar" || motion === "munch") this.end = now + 4100;
  }
  bite(now: number, p: Point, layout: Layout) {
    const fed = distance(p, mouth(layout)) < Math.max(23, layout.size * 0.2);
    this.result(
      now,
      "munch",
      fed ? "啊呜，刚刚好！" : "我捡到啦！",
      fed ? "heart" : undefined,
    );
  }
  choose(id: Key, now: number, random = Math.random) {
    switch (id) {
      case "close":
        this.close();
        break;
      case "rub":
      case "feed":
      case "games":
      case "rps":
      case "bubbles":
      case "fish":
      case "drum":
      case "course":
        this.open(id, now);
        break;
      case "rock":
      case "paper":
      case "scissors": {
        const index = Math.floor(random() * 3),
          diff = (hands.indexOf(id) - index + 3) % 3;
        this.result(
          now,
          diff === 0 ? "wave" : diff === 1 ? "peek" : "spin",
          ["平局，碰个爪！", "你赢啦！", "我赢啦！"][diff],
        );
        this.pair = [id, hands[index]];
        break;
      }
      case "float": {
        const success = this.dipped(now);
        this.result(
          now,
          success ? "jump" : "peek",
          success ? "钓到胖鱼啦！" : "咦，一片叶子",
          success ? "catch" : "leaf",
        );
        break;
      }
      case "bubble":
        if (now - this.lastPop > 2300) this.count = 0;
        this.lastPop = now;
        if (++this.count === 3)
          this.result(now, "heart", "送你一颗心", "heart");
        break;
      case "beat":
        if (!this.drumStarted) {
          this.drumStarted = true;
          this.start = now;
          this.end = now + beatMs * 10;
          this.motion = "drum";
          break;
        }
        if (now < this.start + beatMs * 3.55) break;
        if (this.count === 0) this.firstBeat = now;
        else if (Math.abs(now - this.lastBeat - beatMs) > 190) {
          this.result(now, "wave", "再一起敲一次吧");
          break;
        }
        this.lastBeat = now;
        if (++this.count === 3) this.result(now, "guitar", "合拍！为你弹一曲");
        break;
      default:
        this.close();
        return id;
    }
  }
  dipped(now: number) {
    const t = (now - this.start) % 2800;
    return t >= 1530 && t < 2250;
  }
  actorOffset(l: Layout, look: number, now: number) {
    const { foot, size } = l;
    if (this.mode !== "fly" && this.mode !== "feed") return foot;
    const approach =
      this.mode === "fly"
        ? Math.min(1, (now - this.start) / 450)
        : this.dragging
          ? 1
          : 0;
    const jump = this.caughtAt
      ? Math.sin(Math.PI * clamp((now - this.caughtAt) / 520, 0, 1))
      : 0;
    return {
      x: foot.x + look * size * approach * (0.07 + 0.12 * jump),
      y: foot.y - size * 0.105 * jump,
    };
  }
  // 钓鱼先停留在垂线两帧。无人收竿时才让原画演完，鼓槌按提示的节拍落下。
  sceneTime(now: number) {
    const age = now - this.start;
    if (this.mode === "fish")
      return age < 750
        ? age
        : age < 5000
          ? 965 + 185 * Math.sin(age / 300)
          : age;
    if (this.mode === "drum")
      return this.drumStarted ? 190 + (age % beatMs) * 0.91 : 300;
    if (this.mode === "fly" && this.caughtAt) return now - this.caughtAt;
    return age;
  }
  tick(now: number, l: Layout, p: Point) {
    if (this.mode === "feed" && now >= this.end && !this.dragging)
      this.result(now, "munch", "我自己来啦！");
    if (this.mode === "fly") {
      if (p.x < 0 || distance(p, mouth(l)) > l.size * 1.05) {
        this.close();
        return;
      }
      if (
        !this.caughtAt &&
        (!this.butterfly || distance(p, this.butterfly) > 5)
      ) {
        this.lastMove = now;
        this.butterfly = { ...p };
      }
      if (!this.caughtAt && now - this.lastMove > 420) {
        this.caughtAt = now;
        this.origin = { ...this.butterfly! };
        this.motion = "catch";
        this.end = now + 1600;
      }
      if (this.caughtAt && this.origin) {
        const u = clamp((now - this.caughtAt) / 420, 0, 1),
          v = clamp((now - this.caughtAt - 700) / 850, 0, 1);
        const at = mouth(l);
        this.butterfly = {
          x:
            this.origin.x * (1 - u) +
            at.x * u +
            (at.x < l.width / 2 ? 1 : -1) * v * l.size * 0.58,
          y:
            this.origin.y * (1 - u) +
            (at.y + l.size * 0.19) * u -
            v * l.size * 0.75,
        };
      }
    }
    if (this.mode === "bubbles" && now - this.lastPop > 2300) this.count = 0;
    if (
      this.mode === "drum" &&
      this.drumStarted &&
      this.count &&
      now - this.lastBeat > beatMs + 190
    )
      this.result(now, "wave", "等你再来一遍！");
    if (this.mode && now >= this.end && !this.dragging) this.close();
  }
  hint(now: number) {
    switch (this.mode) {
      case "feed":
        return "把饼干拖到嘴边";
      case "rps":
        return "石头、剪刀、布！";
      case "bubbles":
        return "戳泡泡　" + this.count + " / 3";
      case "fish":
        return this.dipped(now) ? "沉下去啦，快点！" : "等浮标沉下去";
      case "drum": {
        if (!this.drumStarted) return "点鼓面，看我敲三拍";
        const beat = Math.floor((now - this.start) / beatMs);
        return beat < 1
          ? "准备好啦"
          : beat <= 3
            ? "咚　" + beat + " / 3"
            : "轮到你啦　" + this.count + " / 3";
      }
      default:
        return this.message;
    }
  }
  controls(
    l: Layout,
    now: number,
    visitor = false,
    returned = false,
    canJump = true,
  ): Control[] {
    const { foot, size: s, width: w } = l;
    const dir = foot.x < w / 2 ? 1 : -1;
    const prop = (
      id: Key,
      x: number,
      y: number,
      r = 20,
      button = false,
    ): Control => ({
      id,
      x: clamp(foot.x + x * dir, r + 5, w - r - 5),
      y: clamp(foot.y - y, r + 5, w - r - 5),
      r,
      button,
    });
    const age = now - this.start;
    switch (this.mode) {
      case "wheel":
        return arc(
          l,
          l.reduced
            ? ["mailbox", "menu"]
            : visitor
              ? ["photo", "mailbox", "menu"]
              : root,
        );
      case "games":
        return arc(l, canJump ? games : games.slice(0, 4));
      case "rps":
        return arc(l, ["rock", "scissors", "paper"]);
      case "feed":
        return [
          this.dragging
            ? { ...this.dragging, id: "cookie", r: 19 }
            : prop("cookie", Math.max(58, 0.54 * s), s * 0.34),
        ];
      case "fish":
        return [
          prop(
            "float",
            Math.max(46, 0.44 * s),
            s * 0.18 - (this.dipped(now) ? 13 : 0) + Math.sin(age / 130) * 3,
            19,
          ),
        ];
      case "bubbles":
        return [0, 1, 2].slice(0, this.count ? 3 : 1).map((i) => {
          const u =
            ((now - Math.max(this.start, this.lastPop)) / 3000 + i * 0.27) % 1;
          return prop(
            "bubble",
            Math.max(49, s * 0.48) + (i === 1 ? 35 : 0) + Math.sin(u * 6) * 6,
            24 + u * Math.max(118, s * 0.82),
            18,
          );
        });
      case "drum":
        return [
          l.builtIn
            ? prop("beat", 0, s * 0.17, Math.max(18, 0.155 * s))
            : prop("beat", Math.max(58, 0.53 * s), 0.25 * s, 24),
        ];
      default:
        if (!this.mode && visitor)
          return [prop("photo", 0, s * 0.83 + 20, 24, true)];
        if (!this.mode && returned)
          return [prop("album", Math.max(53, s * 0.52), s * 0.48, 24, true)];
        return [];
    }
  }
  beatPulse(now: number) {
    const origin = this.count ? this.firstBeat : this.start;
    return (
      this.drumStarted &&
      now >= this.start + beatMs &&
      (now - origin) % beatMs < 180
    );
  }
}
