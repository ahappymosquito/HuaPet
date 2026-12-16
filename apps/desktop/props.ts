// 角色局部坐标中的手持物、抛物线和彩色粒子，跟随动作时钟和左右朝向。
import { pen, type Ink } from "../../packages/animals";
import { activity } from "./activity";
import type { Motion } from "./model";
export function props(c: Ink, m: Motion, t: number, fx: string) {
  const { path, oval, group, fade } = pen(c, "#57363c");
  const a = t * Math.PI * 2,
    s = Math.sin(a),
    b = Math.cos(a);
  const star = (x: number, y: number, r: number) =>
    group(
      x,
      y,
      0.22 * s,
      () =>
        path(
          "M0 -11L3 -4L11 -3L6 2L7 10L0 6L-7 10L-6 2L-11 -3L-3 -4Z",
          "#ffda58",
          1.8,
          "#b46423",
        ),
      r,
      r,
    );
  activity(c, m, t);
  switch (m) {
    case "juggle":
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.69 + i / 3) % 1,
          k = (u * 2) % 1;
        const x = 128 + (u < 0.5 ? 1 : -1) * (k - 0.5) * 181;
        group(x, 155 - 4 * k * (1 - k) * 217, a, () => {
          oval(0, 0, 17, 17, ["#ff8278", "#80dcca", "#faca52"][i], 3.6);
          oval(-5, -6, 5, 4, "#fff9");
        });
      }
      break;
    case "read":
      group(128, 193, 0, () => {
        path(
          "M-65 -19Q-23 -17 0 -3Q23 -17 65 -19L60 33Q20 31 0 42Q-20 31 -60 33Z",
          "#34958b",
        );
        path(
          "M-61 -23Q-25 -25 0 -8Q25 -25 61 -23L61 -14Q24 -14 0 1Q-25 -14 -61 -14Z",
          "#fff3d2",
          3,
        );
        path("M0 -5L0 40", "", 3, "#18625c");
        star(34, 9, 1.2);
        const k = Math.cos(2 * Math.PI * Math.min(1, (t % 2.4) / 1.15));
        group(
          0,
          -9,
          0,
          () => path("M0 0Q29 -29 52 -24L52 -16L0 6Z", "#fff8ec", 2.5),
          k,
          1,
        );
      });
      break;
    case "code":
      group(126, 198, 0, () => {
        path("M-82 25H82V33H-82Z", "#7796b1");
        path(
          "M-56 25L-68 -33Q-71 -44 -58 -44H58Q71 -44 68 -33L56 25Z",
          fade(-44, 26, "#e2f2fc", "#7ab8d8"),
        );
        path(
          "M-7 -8Q-15 -20 -5 -20L0 -16Q7 -25 10 -16Q12 -10 0 -3Z",
          "#fff",
          0,
        );
        for (let i = 0; i < 3; i++)
          oval(
            -42 + i * 8,
            15,
            2,
            2,
            Math.sin(i + 3 * a) > 0 ? "#ffeb85" : "#5c80a4",
          );
      });
      break;
    case "bubbles":
      path("M151 195L173 148", "", 5, "#278375");
      oval(179, 139, 12, 12, "#cdf7ff66", 4, "#278375");
      for (let i = 0; i < 5; i++) {
        const u = (t * 0.38 + i * 0.2) % 1;
        group(
          185 + u * 54 + 10 * Math.sin(8 * u + i),
          129 - 205 * u,
          0,
          () => {
            c.globalAlpha *= Math.min(1, (1 - u) * 6);
            oval(
              0,
              0,
              19,
              19,
              fade(-19, 19, "#81defac4", "#ffffff63", "#f9b6eed8"),
              2.6,
              "#4693bd",
            );
            oval(-7, -9, 5, 3, "#fff");
          },
          0.2 + u,
          0.2 + u,
        );
      }
      break;
    case "kite":
      group(201, -40, 0, () => {
        const x = 27 * s;
        path("M-9 173 Q" + (x - 30) + " 102 " + x + " 16", "", 3, "#644544");
        group(x, 0, 0.3 * b, () => {
          path("M0 -44L34 -6L0 39L-34 -6Z", "#ffb444");
          path("M0 -44L34 -6H0V39L-34 -6H0Z", "#ff686e", 2);
          path("M0 39Q15 53 7 61T6 83", "", 3, "#c94158");
        });
      });
      break;
    case "snack":
    case "munch":
      group(128, 178 + 11 * s, b * 0.17, () => {
        path(
          "M-30 0A30 30 0 1 0 21 -21Q16 -10 6 -17Q-4 -10 -10 -28Q-28 -24 -30 0Z",
          "#efaa51",
        );
        for (const [x, y] of [
          [-14, -7],
          [8, -4],
          [14, 12],
          [-8, 18],
        ])
          oval(x, y, 4, 4, "#8e4d37");
      });
      break;
    case "tea":
      path("M151 174Q189 166 179 192Q176 201 153 201", "", 8, "#674744");
      path("M95 169H160Q162 228 128 226Q93 227 95 169Z", "#a1ddd9");
      oval(128, 171, 32, 7, "#995f34", 4);
      for (let i = 0; i < 2; i++)
        group(120 + i * 14, 158 + 5 * Math.sin(a + i), 0, () =>
          path("M0 0Q-8 -6 0 -14T0 -29", "", 4, "#fffb"),
        );
      break;
    case "flower":
      group(193, 142, s * 0.22, () => {
        path("M0 56V0M0 39Q-28 41 -20 22Q-4 21 0 39Z", "#64bf7a", 4, "#28634b");
        for (let i = 0; i < 6; i++)
          group(0, 0, (i * Math.PI) / 3, () =>
            oval(0, -17, 12, 16, "#ff9eab", 3, "#a23d50"),
          );
        oval(0, 0, 12, 12, "#ffda62", 3);
      });
      break;
    case "rain":
      path("M205 -28V194Q207 214 188 211", "", 6);
      path(
        "M-10 -11Q12 -114 129 -88Q240 -83 266 -11Q232 -34 198 -11Q164 -34 130 -11Q96 -34 62 -11Q26 -34 -10 -11Z",
        "#78c6ea",
      );
      path(
        "M62 -11Q64 -67 129 -88Q189 -67 198 -11Q164 -34 130 -11Q96 -34 62 -11Z",
        "#fff3c9",
      );
      for (let i = 0; i < 9; i++) {
        const y = (t * 310 + 31 * i) % 215;
        const x = (i % 2 === 0 ? 6 : 252) + i * 3;
        path("M" + x + " " + y + "l-3 12", "", 4, "#65b8ea");
      }
      break;
    case "listen":
      path("M44 110C22 9 230 9 210 110", "", 11, "#4a3550");
      for (const x of [46, 208]) {
        oval(x, 119, 17, 30, "#6d79bb", 4);
        oval(x, 119, 10, 18, "#b7ccfc");
      }
      break;
    case "magic":
      path("M191 155L242 45", "", 10);
      star(242, 42, 2.4);
      break;
    case "bell":
      group(192, 151, 0.5 * s, () => {
        oval(0, 10, 8, 8, "#db7136", 3);
        path("M-22 8L-16 -3Q-16 -28 0 -28Q16 -28 16 -3L22 8Z", "#ffcf5d");
      });
      break;
  }
  if (!fx) return;
  for (let i = 0; i < 4; i++) {
    const u = (t * 0.74 + i / 4) % 1;
    group(
      128 + Math.sin(i * 3.7 + u) * 102,
      80 - u * 154,
      0.18 * Math.sin(i + a),
      () => {
        c.globalAlpha *= Math.sin(Math.PI * u);
        if (fx === "♥" || fx === "♡")
          path(
            "M0 12C-42 -14 -9 -29 0 -14C10 -30 40 -13 0 12Z",
            fx === "♡" ? "#fff5ee" : "#ff718c",
            2.8,
            "#ae3956",
          );
        else if (fx === "♫")
          path(
            "M-6 0V-22L14 -26V-5C25 8 1 12 7 -4L9 -5V-17L-2 -15V2C2 17 -23 15 -15 3Z",
            "#9dbaff",
            2.4,
          );
        else if (fx === "z") path("M-10 -11H10L-10 11H10", "", 5, "#466e92");
        else if (fx === "·") oval(0, 0, 5, 5, "#88cafe");
        else star(0, 0, 1.3);
      },
      0.65 + u * 0.45,
      0.65 + u * 0.45,
    );
  }
}
