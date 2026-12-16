// 以单调时钟编排单角色互动的准备、传递和回应，独立计算身体运动与粒子轨迹。
import type { Motion, Scene } from "./model";
import { exchangeDuration, stepFor } from "./exchange";
import type { Pose } from "../../packages/animals";
export function duration(m: Motion) {
  return [
    "drum",
    "guitar",
    "camera",
    "paint",
    "windmill",
    "butterfly",
    "fishing",
    "basket",
    "rope",
    "skate",
    "bath",
    "quilt",
    "noodle",
    "melon",
    "milk",
    "corn",
    "read",
    "code",
    "juggle",
    "bubbles",
    "kite",
    "listen",
    "magic",
    "munch",
    "sleep",
  ].includes(m)
    ? 5600
    : m === "wake"
      ? 1450
      : 2600;
}
export function timeline(scene: Scene, ms: number): Motion {
  if (scene.exchange)
    return ms < exchangeDuration ? stepFor(scene, ms).motion : "idle";
  return ms < duration(scene.motion) ? scene.motion : "idle";
}
export function movement(m: Motion, ms: number) {
  const t = ms / 1000,
    a = t * Math.PI * 2,
    s = Math.sin(a),
    c = Math.cos(a),
    hop = Math.abs(s);
  let x = 0,
    y = 0,
    angle = 0,
    sx = 1,
    sy = 1,
    mirror = 1,
    pose: Pose = "rest",
    effect = "";
  switch (m) {
    case "held":
      pose = "carry";
      break;
    case "air":
      pose = "air";
      break;
    case "land":
      pose = "land";
      break;
    case "walk":
      pose = "run";
      break;
    case "wake":
      pose = "stretch";
      sy = 1 - 0.17 * Math.max(0, 1 - t);
      effect = "✦";
      break;

    case "drum":
      pose = "type";
      angle = 0.05 * Math.sin(a * 2);
      sy = 1 - 0.045 * hop;
      effect = "♫";
      break;
    case "guitar":
      pose = "play";
      angle = 0.105 * Math.sin(a * 0.75);
      x = 0.025 * s;
      effect = "♫";
      break;
    case "camera":
      pose = "read";
      angle = 0.04 * Math.sin(a * 0.38);
      break;
    case "paint":
      pose = "wave";
      angle = -0.085 * Math.cos(a * 0.25);
      break;
    case "windmill":
      pose = "listen";
      angle = 0.03 * s;
      break;
    case "butterfly":
      pose = "wave";
      x = 0.14 * Math.sin(a / 2.8);
      angle = 0.08 * Math.sin(a / 2.8);
      y = -0.13 * Math.pow(Math.max(0, Math.sin(a / 2.8 - 2.8)), 3);
      break;
    case "fishing": {
      const u = t % 2.8;
      pose = "read";
      angle =
        0.035 * s -
        0.115 * Math.sin(Math.PI * Math.max(0, (u - 1.5) / 1.3)) ** 2;
      break;
    }
    case "basket":
      pose = "play";
      sy = 1 - 0.07 * (1 - c) * 0.5;
      angle = 0.045 * s;
      break;
    case "rope": {
      const k = (t * 1.42) % 1;
      y = -0.215 * Math.max(0, 1 - ((k - 0.5) / 0.39) ** 2);
      sy = 1 - 0.12 * Math.max(0, 1 + y * 22);
      pose = "stretch";
      break;
    }
    case "skate":
      pose = "stretch";
      x = 0.26 * Math.sin(a * 0.39);
      y = -0.058 - 0.055 * Math.pow(hop, 5);
      angle = -0.056 * Math.cos(a * 0.39);
      break;
    case "bath":
      pose = "blink";
      sy = 0.96 + 0.025 * Math.cos(a * 0.4);
      angle = 0.034 * Math.sin(a * 0.4);
      break;
    case "quilt":
      pose = "sleep";
      sy = 0.89 + 0.022 * Math.cos(a * 0.46);
      effect = "z";
      break;
    case "noodle":
      pose = "eat";
      sy = 1 - 0.046 * Math.sin(a * 0.65);
      break;
    case "melon":
      pose = "eat";
      sy = 1 - 0.04 * hop;
      angle = 0.045 * Math.sin(a * 0.5);
      break;
    case "milk":
      pose = "eat";
      angle = 0.046 * Math.sin(a / 2.4);
      break;
    case "corn":
      pose = "read";
      sy = 1 - 0.04 * Math.sin(a / 1.4);
      break;
    case "juggle":
      pose = "play";
      angle = 0.035 * s;
      break;
    case "read":
      pose = "read";
      break;
    case "code":
      pose = "type";
      break;
    case "bubbles":
      pose = "eat";
      break;
    case "munch":
      pose = "eat";
      sy = 1 - 0.028 * hop;
      break;
    case "kite":
      pose = "wave";
      angle = 0.06 * c;
      break;
    case "magic":
      pose = "wave";
      effect = "✦";
      break;
    case "listen":
      pose = "listen";
      angle = 0.09 * s;
      effect = "♫";
      break;
    case "catch":
      pose = "receive";
      sy = 1 - 0.095 * Math.exp(-t * 4) * Math.abs(Math.sin(10 * t));
      angle = 0.05 * s;
      break;
    case "nuzzle":
      pose = "sniff";
      angle = 0.14 * Math.sin(a * 0.57);
      sy = 1 - 0.055 * hop;
      effect = "♡";
      break;
    case "zoom":
      x = 0.28 * s;
      mirror = c < 0 ? -1 : 1;
      y = -hop * 0.09;
      pose = "run";
      break;
    case "kiss":
      pose = "kiss";
      angle = 0.08 * s;
      effect = "♥";
      break;
    case "heart":
    case "pat":
      pose = "happy";
      effect = "♥";
      y = -0.08 * hop;
      angle = 0.09 * s;
      break;
    case "jump":
    case "cheer":
      pose = "happy";
      y = -0.31 * (1 - (2 * ((t * 1.65) % 1) - 1) ** 2);
      sy = 1 - 0.12 * Math.max(0, 1 + y * 9);
      effect = "✦";
      break;
    case "spin":
      sx = 0.54 + 0.46 * c * c;
      pose = "happy";
      y = -0.1 * hop;
      effect = "✧";
      break;
    case "twist":
      pose = "happy";
      x = 0.08 * s;
      angle = 0.21 * Math.cos(a * 2);
      sy = 1 - 0.1 * hop;
      break;
    case "dance":
    case "music":
      pose = "happy";
      angle = 0.18 * s;
      x = 0.12 * s;
      y = -0.08 * hop;
      effect = "♫";
      break;
    case "snack":
      pose = "eat";
      sy = 1 - 0.07 * hop;
      break;
    case "hug":
    case "cuddle":
      pose = "embrace";
      sx = 1 + 0.1 * hop;
      angle = 0.13 * s;
      effect = "♡";
      break;
    case "flower":
      pose = "wave";
      effect = "✧";
      angle = 0.06 * s;
      break;
    case "rain":
      pose = "blink";
      effect = "";
      x = 0.09 * s;
      break;
    case "star":
    case "float":
      pose = "happy";
      y = -0.17 - 0.1 * Math.sin(a * 0.65);
      angle = 0.08 * s;
      effect = "★";
      break;
    case "wave":
    case "bell":
      pose = "wave";
      angle = 0.09 * s;
      effect = m === "bell" ? "♫" : "";
      break;
    case "thanks":
    case "bow":
      pose = "blink";
      sy = 0.93 + 0.1 * c;
      angle = 0.13 * (1 - c);
      effect = m === "thanks" ? "♡" : "";
      break;
    case "peek":
      x = 0.2 * s;
      angle = 0.25 * s;
      sy = 0.85 + 0.15 * c;
      pose = "wave";
      break;
    case "nap":
    case "sleep":
      pose = "sleep";
      sy = 0.88 + 0.025 * s;
      effect = "z";
      break;
    case "tea":
      pose = "sleep";
      effect = "";
      angle = 0.05 * s;
      break;
    case "sneeze":
      pose = "sniff";
      angle = 0.23 * Math.pow(hop, 9);
      sx = 1 + 0.08 * s;
      effect = "·";
      break;
    case "stretch":
      pose = "stretch";
      sx = 1 + 0.13 * hop;
      sy = 1 - 0.12 * hop;
      break;
    case "wiggle":
      pose = "wave";
      angle = 0.08 * Math.sin(a * 2);
      sx = 1 + 0.045 * s;
      break;
    default:
      sy = 1 + 0.017 * Math.sin(a * 0.52);
      pose = (t + 1.3) % 4.3 < 0.15 ? "blink" : "rest";
  }
  return { x, y, sx, sy, angle, mirror, pose, effect };
}
export function clampPosition(
  p: { x: number; y: number },
  area: { x: number; y: number; width: number; height: number },
  size: number,
) {
  return {
    x: Math.round(Math.max(area.x, Math.min(p.x, area.x + area.width - size))),
    y: Math.round(Math.max(area.y, Math.min(p.y, area.y + area.height - size))),
  };
}
