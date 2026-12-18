// 草莓裤噜噜的提起、落地和玩具跨跳分镜，使用离屏审核过的透明图集与关节摆动。
import type { Ink } from "../../packages/animals";
import type { BodyFrame, Point } from "./physics";
declare const PLAY_SHEET: string;
export function loadPlaySheet() {
  if (typeof PLAY_SHEET === "undefined") return;
  const image = new Image();
  image.src = PLAY_SHEET;
  return image;
}
export const courseDuration = 8260;
export type PerformanceKind =
  "press" | "held" | "air" | "land" | "course" | "rub" | "blink";
export function playPose(
  ctx: Ink,
  atlas: HTMLImageElement,
  kind: PerformanceKind,
  at: Point,
  scale: number,
  width: number,
  ms: number,
  body: BodyFrame,
  quiet = false,
  alternate?: (frame: number) => void,
) {
  const { sin, PI, abs } = Math;
  const clamp = (x: number, l: number, h: number) =>
    Math.min(h, Math.max(l, x));
  const ease = (v: number) => ((v = clamp(v, 0, 1)), v * v * (3 - 2 * v));
  const S =
      kind === "course" ? Math.min(scale * 0.864, at.y / 1.52) : scale * 0.864,
    t = ms / 1000;
  const lift =
    kind === "held"
      ? ease(t / 0.16)
      : kind === "land"
        ? 1 - ease(t / 0.145)
        : 0;
  const p = {
    x: at.x,
    y:
      at.y -
      (quiet ? 0 : lift * Math.min(0.121 * S, Math.max(0, at.y - S * 1.04))),
    t,
    angle: body.swing?.angle ?? 0,
    hip: body.swing?.hip ?? 0,
    knee: body.swing?.knee ?? 0,
    home: at.x,
    rest: at.y,
    face: at.x < width * 0.42 ? -1 : 1,
    frame: 6,
    roll: 0,
  };
  // 元组依次是原画中轴、足底和归一化高度。落地帧身体更矮，脚底保持不动。
  const poses = [
    [267, 485, 466],
    [249, 478, 465],
    [244, 482, 469],
    [256, 484, 470],
    [242, 457, 466],
    [240, 492, 474],
    [256, 503, 473],
    [256, 503, 473],
    [256, 503, 473],
    [264, 479, 465],
    [249, 479, 465],
    [273, 474, 465],
    [251, 423, 465],
    [242, 460, 465],
    [249, 482, 465],
  ];
  function cell(i: number) {
    const unit = atlas.width / 3;
    ctx.drawImage(
      atlas,
      (i % 3) * unit,
      Math.floor(i / 3) * unit,
      unit,
      unit,
      0,
      0,
      512,
      512,
    );
  }
  function full(i: number, x: number, y: number, angle = 0) {
    const [cx, fy, size] = poses[i];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(S / size, S / size);
    ctx.translate(-cx, -fy);
    cell(i);
    ctx.restore();
  }
  function oval(x: number, y: number, rx: number, ry: number, color: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(89,43,15,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function path(d: string, fill: string, stroke = "", size = 0) {
    const line = new Path2D(d);
    ctx.fillStyle = fill;
    ctx.fill(line);
    if (stroke) {
      ctx.lineWidth = size;
      ctx.strokeStyle = stroke;
      ctx.stroke(line);
    }
  }
  function spark(x: number, y: number, r: number, angle: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(r, r);
    path(
      "M0 -1 Q.13 -.14 .76 0 Q.13 .14 0 1 Q-.12 .13 -.76 0 Q-.15 -.14 0 -1Z",
      "#fffbee",
      "#efb13e",
      0.09,
    );
    ctx.restore();
  }
  function stroke(d: string, color: string, lw: number) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = color;
    ctx.stroke(new Path2D(d));
  }
  // 手套的两个指尖夹住右耳内侧，小橘子与眼睛始终露在外面。
  function glove(x: number, y: number, pinch: boolean, opacity = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(S / 220, S / 220);
    ctx.rotate(0.2);
    ctx.globalAlpha *= opacity;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const edge = "#6d4734",
      cream = "#fffdf5";
    ctx.shadowColor = "rgba(99,50,23,.18)";
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    if (pinch) {
      path(
        "M-3 2 C-8 3 -13 -1 -13 -7 C-15 -16 -9 -21 -4 -22 C-2 -29 4 -30 8 -27 C12 -30 17 -28 18 -24 C24 -24 26 -20 25 -16 Q30 -13 26 -5 C24 -2 22 3 16 4 L9 5 C6 9 1 7 0 3 L0 -3 Q-3 -5 -3 2Z",
        cream,
        edge,
        1.9,
      );
      ctx.shadowColor = "transparent";
      path(
        "M-11 -6 Q-8 0 -3 -2 L-4 1 Q-10 1 -11 -6 M2 2 Q15 4 23 -4 Q19 4 10 3 Q6 8 2 2",
        "#f5dec8",
      );
      stroke(
        "M-4 -22 L-6 -16 M8 -27 L6 -21 M18 -24 L16 -18 M-3 -3 Q-1 -10 6 -8 Q10 -6 10 -2 M9 4 L12 1",
        edge,
        1.55,
      );
    } else {
      path(
        "M-1 2 C-5 2 -6 -2 -5 -6 L-3 -20 Q-2 -26 3 -24 Q7 -24 6 -18 L5 -12 Q9 -18 14 -14 Q19 -17 22 -11 Q28 -12 28 -5 L26 6 Q24 14 17 15 L8 15 C3 15 -2 12 -9 6 C-14 1 -10 -3 -6 -1Z",
        cream,
        edge,
        1.9,
      );
      ctx.shadowColor = "transparent";
      stroke("M5 -12 L5 -7 M14 -14 L13 -8 M22 -11 L21 -6", edge, 1.5);
    }
    ctx.restore();
  }

  // 肩、髋、踝各自绕关节摆动。两条小腿藏在裤腿滚边后，眨眼只切换头部原画。
  function hang() {
    const t = p.t,
      still = quiet ? 0 : 1;
    const tucked =
      !quiet && ((t > 0.47 && t < 1.4) || (t > 2.4 && (t - 2.4) % 3.46 < 1.05));
    const blink =
      !quiet &&
      ((t > 1.02 && t < 1.16) || (t > 3.45 && (t - 3.45) % 3.18 < 0.14));
    const i = tucked ? 2 : 1;
    const sway = p.angle,
      hip = p.hip,
      legs = p.knee;
    const [cx, fy, sz] = poses[i],
      ax = cx + 64,
      ay = fy - sz * 0.83;
    const anchorX = p.x + S * 0.14,
      anchorY = p.y - S * 0.83;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(S / sz, S / sz);
    const tilt = sway * 0.62 + 0.018 * sin(3.68 * t) * still;
    ctx.rotate(tilt);
    ctx.translate(-ax, -ay);
    // 预留领口重叠，让脚和短裤先画，头在最上层。
    ctx.save();
    ctx.translate(cx, 228);
    ctx.rotate(hip * 0.6 + sway * 0.32 - tilt);
    ctx.translate(-cx, -228);
    const join = tucked ? [193, 288] : [211, 273];
    const edge = tucked ? 249 : 241;
    for (let k = 0; k < 2; k++) {
      const knee = join[k],
        foot = tucked && k === 0 ? 364 : 380;
      const lead = (k ? 1 : -1) * (0.036 + 0.036 * sin(t * 5.3)) * still;
      const a = clamp(0.47 * (legs - hip) + lead, -0.2, 0.2);
      ctx.save();
      ctx.translate(knee, foot);
      ctx.rotate(a);
      ctx.translate(-knee, -foot);
      ctx.beginPath();
      if (tucked) {
        if (!k) {
          ctx.moveTo(142, 388);
          ctx.lineTo(170, 377);
          ctx.lineTo(237, 397);
          ctx.lineTo(238, 487);
          ctx.lineTo(143, 487);
        } else {
          ctx.moveTo(236, 399);
          ctx.lineTo(315, 387);
          ctx.lineTo(337, 495);
          ctx.lineTo(241, 495);
        }
      } else {
        ctx.moveTo(k ? edge : 158, 393);
        ctx.lineTo(k ? 341 : edge, 393);
        ctx.lineTo(k ? 340 : edge - 3, 495);
        ctx.lineTo(k ? edge - 3 : 157, 495);
      }
      ctx.closePath();
      ctx.clip();
      cell(i);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tucked ? 170 : 173, 226);
    ctx.lineTo(315, 226);
    ctx.quadraticCurveTo(319, 237, 320, 254);
    ctx.lineTo(380, 299);
    ctx.lineTo(385, 383);
    if (tucked) {
      ctx.lineTo(320, 394);
      ctx.quadraticCurveTo(265, 426, 237, 404);
      ctx.quadraticCurveTo(190, 381, 159, 388);
      ctx.lineTo(127, 384);
    } else {
      ctx.lineTo(320, 404);
      ctx.quadraticCurveTo(283, 414, 240, 407);
      ctx.quadraticCurveTo(194, 412, 155, 395);
      ctx.lineTo(119, 390);
    }
    ctx.lineTo(119, 296);
    ctx.lineTo(tucked ? 155 : 163, 260);
    ctx.quadraticCurveTo(tucked ? 161 : 164, 247, tucked ? 166 : 170, 243);
    ctx.closePath();
    ctx.clip();
    cell(i);
    ctx.restore();
    ctx.restore();
    const head = blink ? 3 : i;
    ctx.save();
    ctx.translate(cx - poses[head][0], head === 3 ? -3 : 0);
    ctx.beginPath();
    ctx.moveTo(80, 0);
    ctx.lineTo(410, 0);
    ctx.lineTo(410, 247);
    if (head === 1) {
      ctx.lineTo(340, 247);
      ctx.quadraticCurveTo(324, 257, 300, 254);
      ctx.bezierCurveTo(265, 252, 236, 262, 208, 251);
      ctx.quadraticCurveTo(189, 244, 169, 245);
    } else if (head === 2) {
      ctx.lineTo(319, 247);
      ctx.quadraticCurveTo(252, 268, 181, 249);
      ctx.lineTo(165, 245);
    } else {
      ctx.lineTo(345, 247);
      ctx.quadraticCurveTo(281, 271, 200, 250);
      ctx.lineTo(179, 245);
    }
    ctx.lineTo(80, 245);
    ctx.closePath();
    ctx.clip();
    cell(head);
    ctx.restore();
    ctx.restore();
    if (!quiet && t < 0.45) {
      const u = t / 0.45,
        amp = sin(PI * u);
      spark(
        anchorX - S * (0.49 + u * 0.075),
        anchorY + S * 0.12,
        S * 0.052 * amp,
        0.22,
      );
      spark(
        anchorX + S * (0.235 + u * 0.068),
        anchorY + S * 0.235,
        S * 0.037 * amp,
        -0.28,
      );
    }
  }

  const hurdles = [1.42, 3.02, 4.75];
  function jumpStep() {
    const t = p.t;
    let dx = 0,
      altitude = 0,
      frame = 6,
      roll = 0;
    if (!quiet) {
      const hs = [0.33, 0.4, 0.47],
        widths = [0.38, 0.41, 0.445];
      for (let i = 0; i < 3; i++) {
        const d = t - hurdles[i],
          q = d / widths[i];
        if (d < -0.85 || d > 0.72) continue;
        if (q < -1) {
          const stride = (d + 0.85) * 18;
          frame = q < -1.46 ? (sin(stride) > 0 ? 9 : 10) : 11;
          altitude = frame === 11 ? 0 : abs(sin(stride)) * 0.029;
          dx = 0.057 * ease((d + 0.85) / 0.37);
        } else if (q <= 1) {
          altitude = hs[i] * (1 - q * q);
          dx = 0.057 - (0.18 * (q + 1)) / 2;
          frame = q < -0.62 ? 13 : q < 0.49 ? 12 : 13;
          roll = q * 0.087;
        } else {
          frame = d - widths[i] < 0.135 ? 5 : 6;
          dx = -0.123 * (1 - ease((d - widths[i]) / 0.27));
        }
      }
      if (t >= 5.54) {
        frame = t < 6.04 ? 6 : t < 6.49 ? 11 : t < 7.86 ? 14 : 8;
        roll = 0.042 * sin(8 * (t - 6.48)) * ease((t - 6.48) / 0.16);
        const hop = (t - 6.48) / 0.39;
        if (hop > 0 && hop < 1) altitude = 0.12 * 4 * hop * (1 - hop);
      }
    } else frame = t > 5.8 ? 14 : 6;
    p.x = p.home + dx * S * p.face;
    p.y = p.rest - S * altitude;
    p.frame = frame;
    p.roll = roll;
  }
  const toyBounds = [
    [257, 267, 383],
    [247, 261, 460],
    [248, 261, 432],
    [269, 273, 424],
    [248, 237, 418],
  ];
  function toy(
    i: number,
    x: number,
    y: number,
    size: number,
    angle: number,
    alpha = 1,
    flip = 1,
  ) {
    const [cx, cy, span] = toyBounds[i];
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale((flip * size) / span, size / span);
    ctx.translate(-cx, -cy);
    cell(15 + i);
    ctx.restore();
  }
  function heart(x: number, y: number, s: number, opacity: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.globalAlpha = opacity;
    path(
      "M0 .87 C-.23 .63 -1.13 .16 -.94 -.44 Q-.66 -1.23 0 -.59 Q.68 -1.24 .94 -.44 C1.12 .16 .23 .63 0 .87Z",
      "#f47c83",
      "#fff4ea",
      0.125,
    );
    ctx.restore();
  }
  function course() {
    const t = p.t,
      dir = p.face;
    if (!quiet)
      for (const [i, center] of hurdles.entries()) {
        const d = t - center,
          u = Math.abs(d);
        if (u > 0.99) continue;
        const x = p.home + S * dir * (2.8 * d - 0.035);
        const size = [0.19, 0.259, 0.293][i] * S;
        const up =
          i === 0
            ? 0
            : i === 1
              ? 0.018 * S * abs(sin(8 * d))
              : 0.038 * S * abs(sin(9 * d));
        const y = p.rest - size * [0.495, 0.424, 0.455][i] - up;
        const visibility = 1 - ease((u - 0.68) / 0.3);
        ctx.save();
        ctx.globalAlpha = visibility;
        oval(x, p.rest, size * 0.69, size * 0.1, "rgba(93,49,31,.44)");
        ctx.restore();
        toy(
          i,
          x,
          y,
          size,
          dir *
            (i === 0
              ? d * 14
              : i === 1
                ? 0.11 * sin(12 * d)
                : 0.21 * sin(10 * d)),
          visibility,
          dir,
        );
        if (d > 0.11 && d < 0.53) {
          const h = (d - 0.11) / 0.42;
          spark(
            p.home + dir * S * (0.23 + 0.14 * h),
            p.rest - S * (0.32 + 0.16 * h),
            S * 0.057 * sin(PI * h),
            0.28,
          );
        }
      }
    if (t >= 5.28) {
      const lit = t >= 6.34,
        fade = ease((t - 5.28) / 0.39) * (1 - ease((t - 7.65) / 0.48));
      const enter = quiet ? 1 : ease((t - 5.28) / 0.6),
        a = clamp((t - 6.34) / 0.39, 0, 1);
      const x = p.home - dir * S * (0.555 + (1 - enter) * 0.57);
      const y =
        p.rest -
        S * (lit ? 0.159 : 0.134) -
        (quiet
          ? 0
          : S * (0.119 * 4 * a * (1 - a) + 0.047 * abs(sin(enter * PI * 2))));
      ctx.save();
      ctx.globalAlpha = fade;
      oval(x, p.rest, 0.215 * S, 0.032 * S, "rgba(90,42,20,.48)");
      ctx.restore();
      toy(lit ? 4 : 3, x, y, S * 0.307, 0, fade, dir);
      if (lit) {
        const q = clamp((t - 6.5) / 1.49, 0, 1);
        if (q > 0 && q < 1)
          heart(
            p.home - dir * S * 0.38,
            p.rest - S * (0.59 + q * 0.39),
            S * 0.085 * ease(q / 0.17),
            1 - ease((q - 0.67) / 0.33),
          );
      }
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(dir, 1);
    if (alternate) {
      ctx.rotate(p.roll);
      ctx.scale(S / 0.864 / 256, S / 0.864 / 256);
      ctx.translate(-128, -236);
      alternate(p.frame);
    } else full(p.frame, 0, 0, p.roll);
    ctx.restore();
  }

  ctx.save();
  if (kind === "course") {
    jumpStep();
    oval(at.x, at.y - 2, S * 0.32, S * 0.041, "rgba(90,42,20,.27)");
    course();
  } else if (kind === "held") {
    hang();
    glove(p.x + S * 0.14, p.y - S * 0.83, true);
  } else if (kind === "press") {
    full(0, p.x, p.y);
    glove(p.x + S * 0.14, p.y - S * 0.83, false);
  } else if (kind === "air") {
    full(
      body.squash > 0.038 ? 5 : body.rebounds ? 13 : 4,
      p.x,
      p.y,
      body.tilt * 0.48,
    );
  } else if (kind === "blink") {
    full(8, p.x, p.y);
  } else if (kind === "rub") {
    const direction =
      body.cursor && body.cursor.x >= 0
        ? clamp((body.cursor.x - at.x) / (0.23 * S), -1, 1)
        : 0;
    const angle =
      (0.09 * sin(PI * t * 2.4) + direction * 0.07 * ease(t / 0.32)) *
      Math.min(1, Math.max(0, (1.55 - t) * 3));
    full(t < 0.4 ? 8 : t < 1.12 ? 14 : 8, p.x, p.y, angle);
    if (t < 1.35)
      heart(
        p.x + S * 0.28,
        p.y - S * (0.89 + 0.17 * t),
        S * 0.075,
        Math.min(1, Math.max(0, 1.35 - t) * 4),
      );
  } else {
    full(t < 0.13 ? 4 : t < 0.26 ? 5 : t < 0.36 ? 8 : 6, p.x, p.y);
  }
  ctx.restore();
  return { x: p.x, top: p.y - S };
}
