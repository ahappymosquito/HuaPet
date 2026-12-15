// 以单调时钟编排入场、心意、停留和离场，独立计算身体运动与粒子轨迹。
import type { Motion, Scene } from "./model";
import type { Pose } from "../../packages/animals";
export function duration(m: Motion) {
  return [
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
  if (!scene.visit) return ms < duration(scene.motion) ? scene.motion : "idle";
  if (ms < 1050) return "enter";
  if (ms < 2250) return "wave";
  if (ms < 5250) return scene.motion;
  if (ms < 6950) return "wait";
  if (ms < 8000) return "leave";
  return "idle";
}
export function movement(m: Motion, ms: number, side = 1) {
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
    case "enter":
    case "leave": {
      const entering = m === "enter";
      const f = Math.min(1, Math.max(0, (t - (entering ? 0 : 6.95)) / 1.05));
      x = -side * 1.8 * (entering ? (1 - f) ** 2 : f * f);
      mirror = entering ? side : -side;
      pose = "run";
      y = -0.045 * Math.abs(Math.sin(3 * a));
      break;
    }
    case "zoom":
      x = 0.28 * s;
      mirror = c < 0 ? -1 : 1;
      y = -hop * 0.09;
      pose = "run";
      break;
    case "heart":
    case "kiss":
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
      sx = Math.sign(Math.cos(a) || 1) * (0.32 + 0.68 * Math.abs(Math.cos(a)));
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
      pose = "happy";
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
      pose = s > 0 ? "wave" : "blink";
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
    case "wait":
      pose = "blink";
      angle = 0.07 * Math.sin(a * 0.4);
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
