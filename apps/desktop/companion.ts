// 睡衣搭档的二维分层绘制。呼吸和眨眼沿用全局时间，四肢和道具共享动作时间。
import { animal, pen, type Ink, type Pose } from "../../packages/animals";
import type { Pet } from "../../packages/protocol";
import type { Motion } from "./model";
const ramp = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};
export function cameraLift(t: number) {
  const u = t % 2.6;
  return ramp((u - 0.35) / 0.65) * (1 - ramp((u - 1.4) / 0.55));
}
export function drawCompanion(
  c: Ink,
  skin: Pet["skin"],
  pose: Pose,
  t: number,
  look = 0,
  effort = 1,
  motion: Motion = "idle",
  clock = t / 2.5,
  seconds = t / (2 * Math.PI),
) {
  if (skin !== "citrus" && skin !== "plum") {
    animal(c, skin === "bun", pose, t, look, effort);
    return;
  }
  c.lineCap = c.lineJoin = "round";
  const sister = skin === "plum",
    line = "#68371f",
    gold = "#ffd068",
    shade = "#ee983e",
    cream = "#fff8e7",
    pink = "#ffb9bd",
    rose = "#de7280";
  const { oval, path, group } = pen(c, line);
  const { sin, cos } = Math;
  const breath = sin(clock * (sister ? 2.41 : 2.13)),
    sway = sin(clock * 1.64 - 0.4);
  const s = sin(t),
    b = cos(t),
    run = pose === "run",
    up = pose === "air" || pose === "carry";
  const sleep = pose === "sleep" ? effort : 0;
  const peek = motion === "peek" ? ramp((0.2 - s) / 0.65) : 0;
  const joy = ["happy", "embrace", "play", "wave"].includes(pose)
    ? effort * (1 - peek)
    : 0;
  const bounce =
    1.9 * breath +
    16 * sleep +
    effort *
      (up
        ? -6
        : run
          ? -6 * Math.abs(s)
          : pose === "land"
            ? 10
            : pose === "stretch"
              ? 5
              : joy
                ? 2 * s
                : 0);
  const lean =
    0.033 * sway +
    0.052 * look -
    0.14 * sleep +
    effort *
      (pose === "listen"
        ? -0.16
        : pose === "sniff"
          ? 0.1
          : run
            ? 0.08
            : joy
              ? 0.069 * sin(t - 0.4)
              : 0);
  const gaze =
    look * 0.78 +
    effort *
      (motion === "zoom"
        ? cos(seconds * 2 * Math.PI)
        : motion === "spin"
          ? sin(t)
          : motion === "butterfly"
            ? cos(t / 2.8)
            : motion === "basket"
              ? 0.59
              : 0);
  const sides = [-1, 1];
  for (const d of sides) {
    group(
      128 + d * (31 + (run ? effort * 20 * s : 0)),
      218 - (run ? effort * Math.max(0, d * b) * 23 : up ? 7 + 5 * d * s : 0),
      up ? -0.37 * d : run ? effort * 0.32 * b * d : 0,
      () => {
        path("M-17 -19H16Q16 -2 20 4Q24 18 3 18Q-18 18 -18 7Z", gold);
        path("M-16 6Q-11 13 4 12Q17 11 18 5Q21 16 3 16Q-16 16 -16 6", shade, 0);
      },
      d,
      1,
    );
  }
  group(128, 162 + bounce * 0.37, lean * 0.21, () => {
    oval(0, 2, 54, 53, gold, 4);
    if (sister) {
      path(
        "M-46 -28Q-59 -15 -49 16Q-66 47 -49 52Q-21 63 0 54Q19 63 49 52Q65 47 49 16Q59 -15 46 -28Z",
        pink,
      );
      path(
        "M-52 38Q-30 54 0 45Q23 53 53 37L51 48Q25 61 0 52Q-25 60 -51 48Z",
        "#f28b9a",
        0,
      );
      path("M-49 15Q0 25 49 15M-32 23L-36 32M32 23L36 32", "", 2.7, rose);
      for (const d of sides)
        group(
          0,
          -14,
          0,
          () => {
            path("M0 3L43 -15Q44 18 18 15Q9 14 0 3Z", cream, 2.8);
            path("M0 9C32 -13 27 34 0 9Z", "#f68090", 2.7);
          },
          d,
          1,
        );
      oval(0, -4, 6, 6, "#ff9499", 2.5);
      oval(0, 11, 3.5, 3.5, cream, 1.6);
    } else {
      path("M-50 8Q0 18 50 8C73 54 51 62 0 54C-50 62 -72 54 -50 8Z", cream);
      path(
        "M-55 33Q-47 55 0 46Q49 54 55 33Q55 62 0 52Q-55 62 -55 33",
        "#f4ddc1",
        0,
      );
      for (let j = -2; j <= 2; j++)
        group(j * 21, 32 + (j % 2 ? 6 : -5), sin(j * 2) * 0.45, () => {
          path(
            "M0 -6C-13 -12 -10 4 -1 10Q1 11 3 9C11 1 11 -11 0 -6",
            "#f45b54",
            0,
          );
          path(
            "M-7 -9L-2 -8L0 -12L2 -8L7 -9L3 -5L5 -2L0 -4L-5 -2L-3 -5Z",
            "#61894b",
            0,
          );
          oval(-3, 0, 1, 1.4, cream);
          oval(2, 3, 1, 1.3, cream);
        });
    }
  });
  // 双臂用肩与握点连线定位，收势时退回呼吸姿态。
  function arm(d: number) {
    const x = 128 + d * 45,
      y = 155 + bounce * 0.42;
    const ax = d * (55 + 1.6 * sway),
      ay = 181 + breath * 2;
    let dx = ax,
      dy = ay;
    if (pose === "happy" || pose === "air" || (pose === "wave" && d > 0)) {
      dx = d * (85 + 10 * s);
      dy = 125 + 13 * b;
    } else if (pose === "play") {
      dx = d * (67 + 7 * b);
      dy = 164 + 14 * d * s;
    } else if (pose === "read" || pose === "eat") {
      dx = d * 28;
      dy = 173 + 5 * s;
    } else if (pose === "type") {
      dx = d * 36;
      dy = 174 + 9 * d * s;
    } else if (pose === "stretch") {
      dx = d * 79;
      dy = 156;
    } else if (pose === "embrace" || pose === "receive") {
      dx = d * (69 - 49 * (pose === "embrace" ? 1 : ramp(t / 3)));
      dy = 165 + 5 * b;
    } else if (pose === "kiss" && d > 0) {
      dx = 12;
      dy = 142 + 6 * s;
    } else if (run) {
      dx = d * 51 + 23 * s;
      dy = 175 + 9 * d * b;
    } else if (up) {
      dx = d * 56;
      dy = 186 + 4 * d * s;
    }
    switch (motion) {
      case "paint":
        if (d > 0) {
          dx = 85;
          dy = 135;
        }
        break;
      case "magic":
        if (d > 0) {
          dx = 67;
          dy = 147;
        }
        break;
      case "bell":
        if (d > 0) {
          dx = 64;
          dy = 153;
        }
        break;
      case "camera":
        dx = d * 51;
        dy = 183 - 54 * cameraLift(seconds);
        break;
      case "rope":
        dx = d * 85;
        dy = 186;
        break;
      case "guitar":
        dx = d > 0 ? 57 : -28;
        dy = d > 0 ? 172 : 185 + 8 * sin(2 * t);
        break;
      case "drum":
        dx = d * 66;
        dy = 175 + 2 * sin(t * 2);
        break;
      case "basket":
        if (d > 0) {
          dx = 82 + 6 * s;
          dy = 180 - 66 * 4 * (seconds % 1) * (1 - (seconds % 1));
        }
        break;
      case "windmill":
        if (d > 0) {
          dx = 49;
          dy = 185;
        }
        break;
      case "fishing":
        if (d > 0) {
          dx = 48;
          dy = 193;
        }
        break;
      case "noodle":
        if (d > 0) {
          dx = 69;
          dy = 150 - 27 * Math.abs(sin(seconds * 0.65 * Math.PI));
        }
        break;
      case "melon":
        dx = d * 52;
        dy = 187 - 28 * Math.abs(sin(seconds * 0.66 * Math.PI));
        break;
      case "milk":
        dx = d * 38 + 8;
        dy = 184 + 4 * (1 - cos(t / 2.4));
        break;
    }
    if (motion === "peek" && d > 0) {
      dx += (37 - dx) * peek;
      dy += (150 - dy) * peek;
    }
    const vx = 128 + ax + (dx - ax) * effort - x,
      vy = ay + (dy - ay) * effort - y;
    const length = Math.hypot(vx, vy);
    group(x, y, Math.atan2(-vx, vy), () => {
      for (const [color, w] of [
        [line, 34],
        [gold, 26],
      ] as const) {
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, length);
        c.strokeStyle = color;
        c.lineWidth = w;
        c.stroke();
      }
      path("M-10 4Q-10 14 0 13Q12 13 13 1Q8 10 -10 4", shade, 0);
      if (sister) {
        path("M-15 14C-36 -24 36 -24 15 14Q0 21 -15 14Z", pink, 3.4);
        path(
          "M-16 11Q-19 21 -7 18Q0 25 7 18Q19 21 16 11Q0 16 -16 11Z",
          cream,
          2.5,
        );
      }
    });
  }
  for (const d of sides) arm(d);
  // 耳朵与头饰相对头部滞后摆动，眼睑与表情使用连续开合量。
  group(128 + gaze * 3, 142 + bounce, lean, () => {
    const lag =
      0.085 * sin(clock * 2 - 0.7) + (run ? effort : joy) * 0.12 * sin(t - 1);
    for (const d of sides)
      group(d * 62, -80, lag * d, () => {
        oval(0, 0, 15, 16, gold, 4);
        oval(0, 1, 8, 9, "#e9904c");
      });
    const head =
      "M-80 -32C-80 -80 -51 -108 0 -108C51 -108 80 -80 80 -32Q80 8 0 8Q-80 8 -80 -32Z";
    path(head, gold);
    path(
      "M-77 -29Q-65 -1 1 -2Q74 -4 74 -52Q84 6 0 6Q-77 6 -77 -29",
      "#f2a342",
      0,
    );
    if (sister) {
      path(
        "M-77 -49Q-71 -116 0 -115Q71 -116 77 -49Q55 -92 0 -93Q-55 -92 -77 -49Z",
        pink,
        3.6,
      );
      for (let j = -6; j <= 6; j++) {
        const a = j * 0.233;
        group(70 * sin(a), -44 - 54 * cos(a), a * 0.89, () => {
          path("M-10 -4Q0 -14 10 -4L10 2Q0 16 -10 2Z", cream, 2.2, "#a65043");
          path("M-6 0Q0 7 6 0", "", 2.5, pink);
        });
      }
    } else path("M-44 -88Q-36 -94 -24 -95", "", 5, "#ffe697");
    group(0, sister ? -116 : -111, lag, () => {
      if (sister) {
        path(
          "M0 1Q-3 -20 -17 -18Q-20 -7 0 -5Q6 -24 17 -17Q19 -7 0 -5",
          "#93c966",
          2.7,
        );
        oval(0, 3, 17, 7, "#ff9b37", 3);
        oval(0, 7, 29, 5, cream, 3);
      } else {
        path("M1 -10Q2 -24 16 -20Q13 -9 1 -10", "#83b84f", 2.8);
        oval(0, -3, 18, 14, "#ff992c", 3.6);
        oval(-7, -8, 4, 2.8, "#ffe388");
      }
    });
    const u = (clock + (sister ? 1.31 : 0)) % (sister ? 3.98 : 4.37);
    const lid = 1 - ramp(Math.abs(u - 2.36) / 0.126);
    const blink =
      motion === "peek"
        ? peek
        : motion === "camera"
          ? 1 - ramp(Math.abs((seconds % 2.6) - 1.21) / 0.14)
          : pose === "blink"
            ? 1
            : 0;
    const shut = Math.max(lid, sleep, blink * effort);
    group(5 * gaze, 0, 0, () => {
      for (const d of sides) {
        oval(d * 55, -43, 13, 7, sister ? "#ff9290" : "#ff9c6a");
        group(d * 31, -65 - joy * 1.6, 0, () => {
          if (shut < 0.99)
            group(
              0,
              0,
              0,
              () => {
                oval(0, 0, 11.4, 13.3, cream);
                oval(gaze * 2.2, 1, 9.6, 11.9, "#422734");
                oval(gaze * 2.2 - 3, -4, 3.5, 3.5, "#fff");
                oval(gaze * 2.2 + 4, 5, 1.6, 1.6, "#ffc58c");
                if (sister)
                  path(d < 0 ? "M-7 -8L-12 -11" : "M7 -8L12 -11", "", 3.1);
              },
              1,
              1 - shut,
            );
          if (shut > 0) {
            c.globalAlpha *= shut;
            path(sleep ? "M-9 0Q0 8 9 0" : "M-9 2Q0 -6 9 2", "", 3.7);
          }
        });
      }
      oval(0, -21, 59, 29, "#f6a037");
      oval(-1, -23, 57, 27, "#ffb448");
      path("M-38 -40Q-32 -44 -23 -44", "", 4, "#ffcd6b");
      const open = Math.max(
        joy * (0.86 + 0.14 * sin(t * 2)),
        pose === "eat" ? effort * (0.45 + 0.44 * s) : 0,
      );
      group(
        0,
        -19,
        0,
        () => {
          const w = 11 + 10 * open;
          c.beginPath();
          c.moveTo(-w, 0);
          c.quadraticCurveTo(0, 10 - open * 4, w, 0);
          c.quadraticCurveTo(0, 10 + 27 * open, -w, 0);
          c.fillStyle = "#78352c";
          c.strokeStyle = line;
          c.lineWidth = 3.2;
          c.fill();
          c.stroke();
          if (open > 0.05)
            group(
              0,
              0,
              0,
              () => {
                path("M-13 3Q0 6 13 3Q11 9 0 9Q-11 9 -13 3", "#fff8e9", 0);
                oval(0, 14, 7, 2.7, "#ff97a1");
              },
              open,
              open,
            );
        },
        pose === "kiss" ? 1 - effort * 0.62 : 1,
        1,
      );
    });
  });
}
