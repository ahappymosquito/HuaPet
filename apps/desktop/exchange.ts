// 每封心意只携带动作和方向。两个客户端使用各自的角色，在本机独立完成动作。
import type { Motion, Interaction, Scene } from "./model";
import { pen, type Ink } from "../../packages/animals";
import type { Point } from "./physics";
import { props } from "./props";
type Part = [Motion, Motion, Motion, string];
type Routine = { out: Part; in: Part };
export const routines: Record<Interaction, Routine> = {
  heart: {
    out: ["bow", "wave", "wiggle", "给你一颗心"],
    in: ["peek", "catch", "heart", "接到心意啦"],
  },
  hug: {
    out: ["stretch", "hug", "bow", "抱抱你"],
    in: ["peek", "hug", "nuzzle", "好暖和呀"],
  },
  flower: {
    out: ["peek", "wave", "bow", "刚摘的花"],
    in: ["wave", "nuzzle", "wiggle", "好香呀"],
  },
  snack: {
    out: ["munch", "wave", "wiggle", "分你一半"],
    in: ["peek", "munch", "pat", "咔嚓，真好吃"],
  },
  rain: {
    out: ["listen", "wave", "bell", "出门带把伞"],
    in: ["peek", "rain", "bow", "雨淋不到我啦"],
  },
  star: {
    out: ["jump", "magic", "wave", "摘一颗给你"],
    in: ["listen", "catch", "float", "星星落在手心"],
  },
  dance: {
    out: ["bow", "twist", "dance", "一起跳支舞"],
    in: ["listen", "dance", "spin", "跟上你的节拍"],
  },
  bell: {
    out: ["peek", "bell", "wave", "叮咚，在吗"],
    in: ["listen", "wave", "wiggle", "听见啦"],
  },
  tea: {
    out: ["tea", "wave", "bow", "休息一下吧"],
    in: ["stretch", "tea", "nuzzle", "暖暖的，刚刚好"],
  },
  nap: {
    out: ["stretch", "wave", "nap", "晚安，好梦"],
    in: ["listen", "stretch", "sleep", "梦里见"],
  },
  cheer: {
    out: ["bow", "cheer", "wave", "给你打气！"],
    in: ["peek", "twist", "jump", "又有精神啦"],
  },
  music: {
    out: ["listen", "music", "bow", "唱给你听"],
    in: ["wave", "listen", "twist", "这首好好听"],
  },
  pat: {
    out: ["peek", "wave", "wiggle", "摸摸头"],
    in: ["listen", "nuzzle", "pat", "再摸一下嘛"],
  },
  kiss: {
    out: ["bow", "kiss", "wave", "啵！"],
    in: ["peek", "nuzzle", "heart", "脸红啦"],
  },
  thanks: {
    out: ["catch", "bow", "wave", "谢谢你呀"],
    in: ["listen", "wave", "wiggle", "不客气"],
  },
  cuddle: {
    out: ["stretch", "cuddle", "nuzzle", "也抱抱你"],
    in: ["wave", "catch", "cuddle", "抱紧一点"],
  },
};
export const exchangeDuration = 4200;
export function stepFor(
  scene: Extract<Scene, { exchange: string }>,
  ms: number,
) {
  const beats = routines[scene.motion][scene.exchange];
  const i = ms < 850 ? 0 : ms < 2640 ? 1 : 2;
  return {
    motion: beats[i],
    time: ms - [0, 850, 2640][i],
    length: [850, 1790, exchangeDuration - 2640][i],
    hint: beats[3],
  };
}
const bounded = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => bounded(n) ** 2 * (3 - 2 * bounded(n));
export function parcel(ms: number, out: boolean) {
  const u = bounded(out ? (ms - 950) / 880 : (ms - 150) / 980);
  const flight = out ? u * u : 1 - (1 - u) ** 2;
  return {
    travel: out ? flight : 1 - flight,
    arc: 4 * u * (1 - u),
    show: out ? ease(ms / 290) : 1 - ease((ms - 1720) / 430),
  };
}
// 抛出和接住共用同一个信物。道具从爪边到窗口边缘，另一端独立播放反向轨迹。
export function drawParcel(
  c: Ink,
  kind: Interaction,
  out: boolean,
  ms: number,
  foot: Point,
  size: number,
  dir: number,
  width: number,
) {
  const { travel, arc, show } = parcel(ms, out);
  if (show <= 0 || travel >= 1) return;
  const { path, oval, group, fade } = pen(c, "#62353c");
  const t = ms / 1000;
  const cradle = ["hug", "cuddle", "heart", "thanks", "snack", "tea"].includes(
    kind,
  );
  const slide = out ? ease((ms - 650) / 360) : 1 - ease((ms - 980) / 430);
  const toChest = cradle
    ? 0.04 + 0.165 * slide
    : kind === "flower" && !out
      ? 0.12 + 0.12 * slide
      : 0.235;
  const x0 = foot.x + dir * size * (kind === "pat" && !out ? 0 : toChest);
  const x =
    x0 + (dir > 0 ? width + size * 0.23 - x0 : -size * 0.23 - x0) * travel;
  const head = kind === "pat" && !out;
  const y =
    foot.y -
    size *
      ((head
        ? 0.94
        : kind === "kiss"
          ? 0.44
          : kind === "flower"
            ? 0.38
            : cradle
              ? 0.225
              : 0.31) +
        travel * 0.36 +
        arc * 0.37 +
        0.025 * Math.sin(t * 8));
  const scale = (size / 190) * (1 + 0.13 * arc) * show;
  if (arc > 0.12) {
    for (let i = 1; i <= 4; i++) {
      const dx = (out ? -1 : 1) * dir * i * size * 0.064;
      oval(
        x + dx,
        y + size * (0.014 * i + 0.006 * i * i),
        scale * (6 - i),
        scale * (6 - i),
        "#ffdc87",
        1,
        "#cc7b43",
      );
    }
  }
  group(
    x,
    y,
    dir * (0.13 * Math.sin(t * 6) + arc * 0.28),
    () => {
      c.globalAlpha *= show;
      const heart = (fill: string | CanvasGradient) =>
        path("M0 21 C-58 -14 -14 -39 0 -17 C14 -39 58 -14 0 21Z", fill, 3.6);
      const star = () =>
        path(
          "M0 -26 L8 -9 L27 -8 L13 6 L17 24 L0 15 L-17 24 L-13 6 L-27 -8 L-8 -9Z",
          "#ffda58",
          3.5,
          "#ab5526",
        );
      switch (kind) {
        case "flower":
          group(-193, -144, 0, () => props(c, "flower", t, ""));
          break;
        case "snack":
          group(-128, -178, 0, () => props(c, "snack", t, ""));
          break;
        case "tea":
          group(-128, -188, 0, () => props(c, "tea", t, ""));
          break;
        case "bell":
          group(-192, -151, 0, () => props(c, "bell", t, ""));
          break;
        case "rain":
          path("M0 -8V20Q-6 33 -14 21", "", 4);
          path(
            "M-34 0Q0 -55 34 0Q24 -7 12 0Q0 -6 -12 0Q-22 -7 -34 0Z",
            "#79c6ed",
            3.4,
          );
          path("M-12 0Q-10 -24 0 -27Q10 -24 12 0Q0 -7 -12 0Z", "#fff2be", 2);
          break;
        case "nap":
          path("M9 -28A29 29 0 1 0 28 14Q-10 17 9 -28Z", "#ffdc79", 3.5);
          group(21, -13, 0, star, 0.36, 0.36);
          break;
        case "pat":
          oval(0, 9, 21, 15, "#ffac9f", 3);
          for (const i of [-1, 0, 1])
            oval(i * 17, i === 0 ? -15 : -9, 7, 9, "#ffddd0", 3);
          break;
        case "dance":
        case "music":
          path(
            "M-12 12V-17L20 -26V9Q1 26 2 6Q2 -2 14 -1V-14L-6 -9V16Q-23 33 -27 16Q-27 7 -12 12Z",
            kind === "music" ? "#95c9fd" : "#f495c6",
            3,
          );
          break;
        case "star":
          star();
          break;
        case "cheer":
          path("M-26 0L7 -29L4 -7L24 -7L-12 32L-5 3Z", "#ffcc51", 3.5);
          break;
        case "thanks":
          path("M-31 -19H31V21H-31Z", "#fff2ce", 3);
          path("M-31 -19L0 6L31 -19", "#ffd19b", 3);
          group(0, 4, 0, () => heart("#ff8291"), 0.43, 0.43);
          break;
        case "hug":
        case "cuddle":
          heart(kind === "hug" ? "#ff9b9e" : "#a2d9fc");
          for (const d of [-1, 1]) oval(d * 19, 5, 11, 8, "#fff0da", 3);
          break;
        case "kiss":
        case "heart":
          heart(fade(-20, 20, "#ff9ea7", "#ef4468"));
          oval(-12, -12, 5, 3, "white");
          if (kind === "kiss")
            group(21, -19, 0.2, () => heart("#ffadc7"), 0.48, 0.48);
          break;
      }
    },
    scale,
    scale,
  );
}
