// 透明舞台上的手绘菜单、游戏道具、节奏与胜负反馈。图形和鼠标共用同一组命中点。
import { pen, type Ink } from "../../packages/animals";
import {
  labels,
  controlAt,
  mouth,
  type Key,
  type Control,
  type Layout,
  type Playground,
} from "./playground";
import type { Point } from "./physics";
const ink = "#653820",
  pink = "#ff8798",
  cream = "#fffaf0",
  mint = "#72d3bc",
  gold = "#ffbd54";
function icon(c: Ink, key: Key) {
  const { oval, path, group } = pen(c, ink);
  const line = (d: string) => path(d, "", 1.65);
  c.lineJoin = "round";
  c.lineCap = "round";
  switch (key) {
    case "feed":
    case "cookie":
      path("M1 -10 Q1 -5 6 -5 Q5 0 10 0 A10 10 0 1 1 1 -10Z", "#ffc778", 1.7);
      for (const [x, y] of [
        [-4, -4],
        [-6, 2],
        [1, 5],
        [2, 0],
      ])
        oval(x, y, 1.4, 1.5, "#995332");
      break;
    case "rub":
    case "rps":
      for (const j of [-1, 1]) {
        oval(3 * j, -6, 2.2, 3, pink, 1.4);
        oval(8 * j, -2, 2, 2.6, pink, 1.4);
      }
      path(
        "M-7 6 Q-7 3 -3 1 Q0 -3 3 1 Q7 3 7 6 Q6 10 0 8 Q-6 10 -7 6Z",
        pink,
        1.5,
      );
      break;
    case "games":
      path(
        "M-10 3 Q-9 -9 -3 -6 Q0 -5 4 -6 Q9 -8 11 5 Q10 12 4 6 L-4 6 Q-12 12 -10 3Z",
        mint,
        1.7,
      );
      line("M-7 0H-2 M-4.5 -2.5V2.5");
      oval(4, 1, 1.35, 1.35, ink);
      oval(7, -2, 1.2, 1.2, ink);
      break;
    case "mailbox":
      path("M-10 -6H10V8H-10Z", "#ffdf98", 1.55);
      line("M-10 -6L0 2L10 -6");
      group(0, 1, 0, () => icon(c, "heart"), 0.44, 0.44);
      break;
    case "menu":
      for (let i = -1; i <= 1; i++) oval(7 * i, 0, 2.35, 2.35, ink);
      break;
    case "bubbles":
    case "bubble":
      oval(-1, 1, 8, 8, "#b3f3f4da", 1.6, "#477d8c");
      oval(-4, -3, 2, 1.6, "white");
      if (key === "bubbles") oval(6, -6, 4, 4, "#ffc7e7", 1.4, "#955b6b");
      else path("M-6 5Q-2 10 4 5", "", 1.55, "#ffb8d9");
      break;
    case "fish":
    case "catch":
      path("M-5 -1L-10 -6V6L-5 2 C3 12 15 2 8 -4Q2 -10 -5 -1Z", "#ffa26c", 1.6);
      oval(6, -1, 1.3, 1.35, ink);
      line("M2 -5Q-1 1 2 5");
      break;
    case "float":
      oval(0, 6, 12, 3, "#99dfeb", 1.2, "#477d8c");
      line("M0 -12V-4");
      oval(0, 0, 4, 8, cream, 1.4);
      path("M-4 0Q-4 -8 0 -8 Q4 -8 4 0Z", "#ff7770", 1);
      break;
    case "drum":
    case "beat":
      path("M-9 -3V6Q0 12 9 6V-3Z", "#fe8a72", 1.55);
      path("M-8 0L-4 7L0 1L4 7L8 0", "", 1.2, cream);
      oval(0, -3, 9, 4, "#ffe4ab", 1.5);
      line("M-10 -10L-3 -4M10 -10L3 -4");
      break;
    case "course":
      path("M0 -10L3 -4L10 -3L5 2L6 9L0 6L-6 9L-5 2L-10 -3L-3 -4Z", gold, 1.6);
      oval(-2, -1, 1, 1.4, ink);
      oval(2, -1, 1, 1.4, ink);
      break;
    case "heart":
      path("M0 9 C-17 -2 -7 -13 0 -6 C7 -13 17 -2 0 9Z", pink, 1.5);
      break;
    case "photo":
    case "album":
      path("M-10 -5H-5L-3 -8H3L5 -5H10V8H-10Z", "#ffbe77", 1.6);
      oval(0, 1, 4.4, 4.4, "#a5e0e8", 1.6);
      oval(-1, 0, 1.3, 1.3, "white");
      break;
    case "fly":
      for (const j of [-1, 1])
        group(
          0,
          0,
          0,
          () => {
            oval(6, -4, 5, 6, "#ffa1ae", 1.5);
            oval(5, 4, 4.5, 4, mint, 1.5);
            oval(7, -5, 1.7, 1.7, cream);
          },
          j,
          1,
        );
      oval(0, 0, 2, 5, ink);
      break;
    case "leaf":
      path("M-7 7Q-12 -5 9 -9Q7 11 -7 7Z", mint, 1.5);
      line("M-10 10L2 -2");
      break;
    case "rock":
      path(
        "M-8 -4 Q-7 -9 -4 -6 Q-1 -10 2 -6 Q5 -8 7 -4 L8 3Q6 10 -3 8Q-11 7 -8 -4Z",
        gold,
        1.5,
      );
      line("M-7 -1L1 0Q3 3 -2 4");
      break;
    case "scissors":
      path(
        "M-7 4L-9 -1Q-9 -5 -5 -3L-7 -9Q-6 -13 -3 -10L0 -3L4 -10Q8 -12 8 -8L5 -2Q10 -3 8 4Q6 10 -1 9Q-5 9 -7 4Z",
        gold,
        1.6,
      );
      line("M-5 -3L-2 2M5 -2L2 2");
      break;
    case "paper":
      path(
        "M-7 5L-11 -1Q-11 -5 -7 -3L-5 -1L-6 -8Q-4 -12 -2 -8L-1 -4L-1 -10Q1 -13 3 -10L3 -4L5 -9Q8 -10 8 -7L7 -2Q11 -6 10 0L8 5Q5 11 -2 9Z",
        gold,
        1.5,
      );
      break;
  }
}
function caption(c: Ink, text: string, x: number, y: number) {
  c.font = 'bold 11px "Microsoft YaHei UI",sans-serif';
  c.fillStyle = ink;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y);
}
export function drawPlay(
  c: Ink,
  l: Layout,
  game: Playground,
  items: Control[],
  p: Point,
  now: number,
  quiet: boolean,
  part?: Key,
) {
  const { group, oval, path } = pen(c, ink),
    { foot, size: s, width: w } = l;
  const age = now - game.start;
  const hover = controlAt(items, p);
  const draw = (key: Key, x: number, y: number, r: number, angle = 0) =>
    group(x, y, angle, () => icon(c, key), r / 11, r / 11);
  c.save();
  if (part) {
    const sign = p.x < foot.x ? -1 : 1;
    const x = foot.x + sign * s * (part === "rps" ? 0.24 : 0.12);
    const y = foot.y - s * (part === "rps" ? 0.33 : 0.09);
    group(
      x,
      y,
      0,
      () => {
        oval(0, 0, 12, 10, "#ffdfa766", 1.4, "#fff5dc");
        if (part === "rps") draw(part, 0, 0, 9);
        else path("M-5 0H5M1 -4L5 0L1 4", "", 2.5, ink);
      },
      sign,
      1,
    );
  }
  for (const [i, b] of items.entries()) {
    const selected = hover === b;
    if (b.button) {
      const u =
        quiet || !game.menu
          ? 1
          : Math.min(1, Math.max(0, (age - i * 19) / 180));
      const k =
        (1 + (u - 1) ** 3 + 1.8 * (u - 1) ** 2 * u) *
        (selected && !quiet ? 1.065 : 1);
      const ease = 1 - (1 - u) ** 3;
      const x = b.x + (foot.x - b.x) * (1 - ease),
        y = b.y + (foot.y - s * 0.42 - b.y) * (1 - ease);
      if (k <= 0) continue;
      group(
        x,
        y,
        0,
        () => {
          c.shadowColor = "#56261145";
          c.shadowBlur = 4;
          c.shadowOffsetY = 2;
          oval(
            0,
            0,
            22.5,
            22.5,
            selected ? "#ffe3b4" : cream,
            1.7,
            selected ? "#9f552e" : "#ab7654",
          );
          c.shadowColor = "transparent";
          oval(0, 0, 20, 20, "", 1, "#fff");
          draw(b.id, 0, -6, 11);
          caption(c, labels[b.id], 0, 10);
        },
        k,
        k,
      );
    } else {
      const pulse = b.id === "beat" && game.beatPulse(now);
      if (b.id === "beat" && l.builtIn) {
        oval(
          b.x,
          b.y,
          b.r,
          b.r * 0.78,
          pulse ? "#fff0a57a" : "",
          selected || pulse ? 3 : 1.5,
          pulse ? "#ffb842" : "#fff4d9",
        );
        if (pulse) draw("course", b.x + b.r, b.y - b.r, 8);
        continue;
      }
      if (pulse || selected)
        oval(b.x, b.y, b.r, b.r, "#fff4bfaa", 1.8, "#ffac53");
      draw(
        b.id,
        b.x,
        b.y,
        b.r * (pulse ? 1 : 0.9),
        b.id === "cookie" ? -0.15 : 0,
      );
    }
  }
  if (game.butterfly) {
    const q = game.butterfly;
    group(
      q.x,
      q.y,
      Math.sin(age / 200) * 0.22,
      () => icon(c, "fly"),
      1 + 0.3 * Math.sin(age / 52),
      1.19,
    );
  }
  if (game.prize) {
    const t = Math.min(1, age / 1100),
      at = mouth(l);
    const side = foot.x < w / 2 ? 1 : -1;
    const heart = game.prize === "heart";
    draw(
      game.prize,
      at.x + side * s * 0.42 * (heart ? 1 - t : 1),
      at.y - s * 0.18 * Math.sin(t * Math.PI),
      heart ? 11 : 17,
      -0.18,
    );
  }
  if (game.pair) {
    const y = foot.y - s * 0.44;
    game.pair.forEach((hand, i) => {
      const x = Math.max(
        25,
        Math.min(w - 25, foot.x + (i ? 1 : -1) * Math.max(47, s * 0.43)),
      );
      oval(x, y, 22, 22, cream, 1.5);
      draw(hand, x, y - 5, 11);
      caption(c, i ? "宠物" : "你", x, y + 10);
    });
  }
  c.restore();
}
