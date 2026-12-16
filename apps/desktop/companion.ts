// 用原图曲面驱动睡衣搭档，关节与道具共享动作时间，切换时保留惯性。
import { animal, type Ink, type Pose } from "../../packages/animals";
import type { Pet } from "../../packages/protocol";
import type { Motion } from "./model";
import type { Continuity } from "./continuity";
import { Plush, type Limb } from "./plush";
import type { Outfit } from "./artwork";
let rig: Plush;
export function dress(texture: CanvasImageSource) {
  rig = new Plush(texture);
}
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
  flow?: Continuity,
  outfit: Outfit = "berry",
  still = false,
) {
  if (skin !== "citrus" && skin !== "plum") {
    animal(c, skin === "bun", pose, t, look, effort);
    return;
  }
  c.lineCap = c.lineJoin = "round";
  const sister = skin === "plum";
  const legs: Limb[] = [];
  const joint = (name: string, v: number) => flow?.value(name, v) ?? v;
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
  const lift = joint(
    "hip",
    run ? effort * (-5.2 * s * s + 1.5) : bounce * 0.33,
  );
  const hip = joint("roll", run ? effort * 0.049 * sin(t - 0.4) : lean * 0.15);
  const hang = pose === "carry" || pose === "air";
  for (const d of sides) {
    // 支撑脚与地面相对静止，摆动脚沿回弧前送，中段抬离桌面。
    const f = (((t / (2 * Math.PI) + (d > 0 ? 0.5 : 0)) % 1) + 1) % 1;
    const u = Math.max(0, 2 * f - 1);
    const advance =
      f < 0.5 ? 0.5 - 2 * f : -0.5 - u + 6 * u * u - 4 * u * u * u;
    const arc = Math.sin(Math.PI * u) ** 2;
    const dx = joint(
      "footX" + d,
      run
        ? (advance * 42 - 7 * d) * effort
        : hang
          ? effort * (d * 5 + 7 * s)
          : 0,
    );
    const dy = joint(
      "footY" + d,
      run ? -12 * arc * effort : hang ? effort * (-6 + 4 * d * b) : 0,
    );
    const footAngle = joint(
      "heel" + d,
      run
        ? effort * (-0.28 * Math.sin(u * 2 * Math.PI))
        : hang
          ? -0.28 * d * effort
          : 0,
    );
    legs.push({ dx, dy, angle: footAngle, handX: 0, handY: 0 });
  }
  // 双臂用肩与握点连线定位，收势时退回呼吸姿态。
  function arm(d: number) {
    const x = 128 + d * 33,
      y = 147 + lift;
    const ax = d * (60 + 2.3 * sway),
      ay = 178 + breath * 2;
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
      dx = d * 56 + 19 * sin(t - 0.32);
      dy = 176 + 7 * d * cos(t - 0.32);
    } else if (up) {
      dx = d * 56;
      dy = 186 + 4 * d * s;
    }
    switch (motion) {
      case "paint":
        if (d > 0) {
          dx = 71;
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
        dx = d * 64;
        dy = 173;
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
    const handX = joint("handX" + d, vx),
      handY = joint("handY" + d, vy);
    Object.assign(legs[d > 0 ? 1 : 0], { handX, handY });
  }
  for (const d of sides) arm(d);
  // 面部直接来自用户参考图。眨眼沿眼睑闭合，帽饰随头部惯性运动。
  const headY = joint("neck", bounce + (run ? lift * 0.7 : 0));
  const angle = joint(
    "head",
    lean + (run ? effort * 0.037 * sin(t - 0.58) : 0),
  );
  const u = (clock + (sister ? 1.31 : 0)) % (sister ? 3.98 : 4.37);
  const shut = joint(
    "lid",
    Math.max(
      sleep,
      1 - ramp(Math.abs(u - 2.36) / 0.12),
      effort *
        (motion === "camera"
          ? 1 - ramp(Math.abs((seconds % 2.6) - 1.21) / 0.14)
          : pose === "blink"
            ? 1
            : peek),
    ),
  );
  rig.draw(c, sister, {
    legs,
    clock,
    seconds,
    lift,
    hip,
    neck: headY,
    roll: angle,
    gaze: joint("look", gaze),
    blink: Math.max(flow?.turn ?? 0, shut),
    motion,
    effort,
    outfit,
    still,
  });
}
