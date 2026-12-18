// 按 Codex 任务编排眼神、点头与手势，在原画坐标内绘制有厚度的道具和短爪。
import { createCanvas, ImageData, Path2D } from "@napi-rs/canvas";
const { min, max, sin, cos, PI } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => {
  const s = min(1, max(0, x));
  return s * s * (3 - 2 * s);
};
const beat = (t, a, b, c, d) =>
  ease((t - a) / (b - a)) * ease((d - t) / (d - c));
export function performanceAt(slot, t) {
  const coding = slot === "running",
    reading = slot === "review",
    asking = slot === "input";
  const desk = coding || reading,
    length = desk ? 5.6 : 2.6;
  const weight = beat(t, 0, 0.51, length - 0.53, length);
  // 先在原位交接双臂，再伸手，避免挥动时同时看到原画和抬起的爪尖。
  const arms = beat(t, 0, 0.085, length - 0.085, length);
  const down = desk ? beat(t, 0.14, 0.72, 4.73, 5.36) : 0;
  const pages = reading ? [1.1, 3.1].map((s) => ease((t - s) / 0.86)) : [];
  const flip = pages.reduce((s, v) => s + sin(PI * v), 0);
  const type =
    beat(t, 0.58, 0.78, 2.06, 2.27) + beat(t, 2.55, 2.82, 4.55, 4.86);
  const tap = (side) =>
    type * (0.5 + 0.5 * sin(22 * t + 0.62 * sin(5 * t) + (side * PI) / 2));
  const nod = coding
    ? 0.22 * tap(1) + 0.48 * beat(t, 2.2, 2.51, 2.58, 2.95)
    : reading
      ? 0.48 * flip
      : asking
        ? -0.4 * weight
        : beat(t, 0.67, 0.89, 1, 1.3) + 0.76 * beat(t, 1.35, 1.55, 1.65, 1.89);
  const roll = asking ? -0.158 : reading ? -0.051 : 0.027;
  const lean = (u) =>
    beat(u, 0.14, 0.72, length - 0.62, length - 0.12) *
    (roll + (reading ? 0.038 * sin(3 * u) : 0.019 * sin(4 * u)));
  const blink = (
    desk ? [1.02, 2.38, 4.83] : asking ? [1.4] : [0.81, 1.73]
  ).reduce((w, b) => max(w, beat(t, b - 0.11, b, b + 0.036, b + 0.19)), 0);
  const look = coding
    ? -0.14 + 0.05 * sin(t * 4)
    : reading
      ? -0.06 + 0.14 * sin(3.25 * t + 0.4)
      : asking
        ? 0.14
        : 0.12;
  return {
    slot,
    t,
    desk,
    weight,
    arms,
    down,
    lean,
    tap,
    flip,
    pages,
    yaw: weight * (desk ? -0.052 + 0.048 * sin(3.25 * t) : 0.164),
    pitch: 0.123 * down + 0.077 * nod - 0.033 * weight,
    nod,
    gaze: weight * look,
    eyeUp: down * 0.225 - (asking ? 0.091 : 0.01) * weight,
    blink,
    smile: weight * (desk ? beat(t, 3.6, 4.25, 4.94, 5.35) : 0.81),
    flick: beat(t, 0.28, 0.46, 0.5, 0.8) + beat(t, 1.5, 1.69, 1.72, 1.94),
  };
}
function gradient(c, x, y, w, h, colors) {
  const g = c.createLinearGradient(x, y, w, h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
function path(c, d, fill, stroke, width = 3) {
  const p = new Path2D(d);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(p);
  }
}
function ellipse(c, x, y, w, h, fill) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, PI * 2);
  c.fillStyle = fill;
  c.fill();
}
function paw(c, x, y, s = 1) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const g = c.createRadialGradient(-16, -21, 1, 0, 0, 49);
  g.addColorStop(0, "#ffda86");
  g.addColorStop(0.53, "#f6b84e");
  g.addColorStop(0.82, "#e7962d");
  g.addColorStop(1, "#bd641a");
  ellipse(c, 0, 0, 46, 45, g);
  path(c, "M-23 25 Q-12 17 -17 7", null, "#bd671771", 3);
  c.restore();
}
// 将肩、肘、腕连成变半径曲面。按深度放到胸口前、下巴后，用头部遮蔽肩峰。
export function drawArms(pixels, depth, n, a, bx, by) {
  const { slot, t, arms, weight: w, flip, tap } = a;
  if (!arms) return;
  for (const side of a.desk ? [-1, 1] : [1]) {
    const raised = !a.desk;
    const [x, y] =
      slot === "running"
        ? [
            side < 0 ? 520 + 17 * sin(t * 5) : 633 + 24 * cos(t * 4),
            576 + 38 * tap(side),
          ]
        : slot === "review"
          ? [
              507 + side * 184,
              639 - 4 * sin(t * 3.2) - (side > 0 ? 29 * flip : 0),
            ]
          : hand(a);
    const x0 = (side < 0 ? 421 : 662) + bx,
      y0 = 502 + by;
    const ex = lerp(side < 0 ? 309 : 744, x, w),
      ey = lerp(604, y, w);
    const mx = (x0 + ex) * 0.5 + side * w * (raised ? 69 : 34),
      my = (y0 + ey) * 0.5 + w * (raised ? 65 : 27);
    const startX = min(x0, ex, mx) - 57,
      endX = max(x0, ex, mx) + 57;
    const startY = min(y0, ey, my) - 57,
      endY = max(y0, ey, my) + 57;
    const segments = 18;
    const path = Array.from({ length: segments + 1 }, (_, i) => {
      const t = i / segments;
      return [
        (1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * ex,
        (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * ey,
        41 + 5 * t + 3 * sin(t * PI * 2),
      ];
    });
    for (let j = Math.floor(startY); j <= endY; j++)
      for (let i = Math.floor(startX); i <= endX; i++) {
        let d = Infinity,
          blend = 0,
          nx,
          ny;
        for (let k = 0; k < segments; k++) {
          const [u, v, r] = path[k],
            [p, q, s] = path[k + 1];
          const dx = p - u,
            dy = q - v,
            l = min(
              1,
              max(0, ((i - u) * dx + (j - v) * dy) / (dx * dx + dy * dy)),
            );
          const radius = lerp(r, s, l),
            xx = (i - u - l * dx) / radius,
            yy = (j - v - l * dy) / radius,
            dd = xx * xx + yy * yy;
          if (dd < d) {
            d = dd;
            blend = (k + l) / segments;
            nx = xx;
            ny = yy;
          }
        }
        if (d >= 1) continue;
        const z = Math.sqrt(1 - d),
          idx = (j + 26) * n + i - 74,
          off = 4 * idx;
        const alpha =
          arms *
          ease((1 - d) * 22) *
          lerp(
            0.2,
            1,
            ease(blend * 6) +
              max(0, 1 - ease(blend * 6)) * (1 - pixels[off + 3] / 255),
          );
        const diffuse = -0.39 * nx - 0.54 * ny + 0.57 * z;
        const occlusion =
          0.24 * (1 - ease(blend * 2.05)) +
          0.13 * (1 - ease((j - 477) / 72)) * (1 - blend);
        const grain =
          sin(17.1 * i + 10.77 * j) * sin(i * 51.3 - j * 46.54) * 10;
        const glow = 32 * (1 - z) ** 2 * max(0, -ny - 0.6 * nx);
        const tint = diffuse * 0.29 - occlusion;
        const crease =
          16 *
          Math.exp(
            -(((i - ex + side * 15) / 14) ** 2 + ((j - ey - 13) / 2.5) ** 2),
          ) *
          ease((blend - 0.8) * 5);
        const rgb = [
          231 + 79 * tint + 11 * diffuse,
          151 + 164 * tint,
          39 + 121 * tint,
        ];
        const opacity = (pixels[off + 3] / 255) * (1 - alpha) + alpha;
        for (let h = 0; h < 3; h++)
          pixels[off + h] = lerp(
            pixels[off + h],
            rgb[h] + glow + grain - crease,
            alpha / opacity,
          );
        pixels[off + 3] = 255 * opacity;
        depth[idx] = -25 + z * 27 + blend * 36;
      }
  }
}
function hand({ slot, t }) {
  if (slot === "input") return [825 + 6 * sin(6 * t), 447 - 15 * sin(t * 3)];
  const swing = sin((t - 0.54) * 9.6) * beat(t, 0.31, 0.64, 1.89, 2.21);
  return [844 + 35 * swing, 363 + 24 * swing * swing];
}
function spark(c, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  path(
    c,
    "M0 -1 Q.14 -.15 .85 0 Q.15 .15 0 1 Q-.16 .13 -.85 0 Q-.15 -.16 0 -1",
    color,
  );
  c.restore();
}
function laptop(c, a) {
  const { t, weight: w, tap } = a;
  c.save();
  c.translate(0, 62 * (1 - w));
  c.globalAlpha = w;
  c.lineJoin = "round";
  // 键盘朝向噜噜，屏幕后盖朝向观察者。
  path(
    c,
    "M257 664 L569 694 L743 644 L739 663 Q737 669 721 674 L581 720 Q564 724 541 722 L242 689 Z",
    "#475461",
  );
  path(
    c,
    "M233 665 L399 605 Q407 600 424 602 L735 635 Q752 642 735 649 L571 707 L234 683 Z",
    gradient(c, 478, 605, 468, 709, ["#f8f5e9", "#a7bec7", "#e3eced"]),
    "#738995",
    3,
  );
  c.save();
  c.transform(1, 0.108, -1.52, 0.5, 417, 607);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 12; j++) {
      c.fillStyle = i === 1 && j === 9 && tap(1) > 0.68 ? "#6ae6ca" : "#4d6172";
      c.beginPath();
      c.roundRect(24 * j, 17 * i, 21, 14, 3);
      c.fill();
    }
  c.restore();
  c.restore();

  for (const side of [-1, 1]) {
    const x = side < 0 ? 520 + 17 * sin(t * 5) : 633 + 24 * cos(t * 4),
      y = 576 + 38 * tap(side);
    c.save();
    c.globalAlpha = w;
    ellipse(c, x - 5, side < 0 ? 641 : 649, 42, 8, "#26384669");
    paw(c, lerp(side < 0 ? 309 : 744, x, w), lerp(604, y, w), 0.92);
    c.restore();
  }
  c.save();
  c.translate(0, 62 * (1 - w));
  c.globalAlpha = w;
  c.translate(340, 684);
  c.transform(0.91, 0.108, 0.23 + 0.16 * (1 - w), 0.91, 0, 0);
  const rect = (x, y, width, height, r, fill) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, width, height, r);
    c.fill();
  };
  rect(-165, -194, 342, 211, 17, "#394d5b");
  rect(
    -169,
    -196,
    341,
    207,
    16,
    gradient(c, -156, -195, 156, 18, [
      "#e5f2f8",
      "#9db5cb",
      "#aec3d1",
      "#7290a4",
    ]),
  );
  rect(
    -164,
    -191,
    331,
    198,
    13,
    gradient(c, -100, -194, 88, 10, ["#bccfdd", "#9aafc5", "#778fa6"]),
  );
  path(
    c,
    "M-13 -121 L-47 -93 L-13 -66 M20 -121 L54 -93 L20 -66",
    null,
    "#f3fbff",
    12,
  );
  ellipse(c, -129, -162, 9, "#ed786b");
  ellipse(c, -105, -162, 9, "#ffe09d");
  ellipse(c, -81, -162, 9, "#68cbb3");
  rect(115, -14, 28, 5, 2, tap(1) > 0.35 ? "#adffec" : "#71c8ba");
  c.restore();
}
function book(c, a) {
  const { t, weight: w, pages, flip } = a;
  const y = 646 + 69 * (1 - w) - 4 * sin(t * 3.2),
    x = 507;

  c.save();
  c.translate(x, y);
  c.rotate(0.028 * sin(t * 2.7));
  c.scale(0.78 + 0.22 * w, 0.72 + 0.28 * w);
  c.globalAlpha = w;
  // 绘本封面、纸叠和翻过书脊的单页分层，翻页时沿书脊收窄投影。
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    path(
      c,
      "M0 -58 Q87 -139 205 -108 L210 83 Q106 55 0 111 Z",
      "#f8d6a7",
      "#794334",
      4,
    );
    path(
      c,
      "M0 -58 Q82 -139 194 -124 L201 48 L0 101 Z",
      "#ffefcf",
      "#d0a477",
      3,
    );
    for (let i = 0; i < 3; i++)
      path(
        c,
        "M0 -58 Q88 " + (-124 + i * 6) + " 195 " + (-116 + i * 6),
        null,
        "#d2a06d",
        2,
      );
    c.restore();
  }
  for (const f of pages)
    if (f > 0 && f < 1) {
      const edge = 197 * cos(f * PI),
        lift = 75 * sin(f * PI);
      path(
        c,
        "M0 -56 Q" +
          (edge * 0.46 + lift * 0.55) +
          " " +
          (-137 - lift) +
          " " +
          edge +
          " " +
          (-114 - lift) +
          " L" +
          edge +
          " " +
          (54 - lift) +
          " Q" +
          edge * 0.5 +
          " " +
          (15 - lift) +
          " 0 100 Z",
        gradient(c, 0, -100, edge, -125, ["#d6b488", "#fff8da", "#fff1cc"]),
        "#d9b47e",
        3,
      );
    }
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    path(
      c,
      "M0 -55 Q76 -99 210 -88 L214 90 Q93 76 0 119 Z",
      gradient(c, 0, 0, 212, 0, ["#155055", "#287883", "#398989", "#20676e"]),
      "#123d48",
      6,
    );
    path(
      c,
      "M16 -48 Q105 -84 193 -73 L197 73 Q96 66 16 100 Z",
      null,
      "#f0ca85",
      3,
    );
    if (s > 0) {
      ellipse(c, 108, 5, 43, 43, "#ffe39a");
      ellipse(c, 124, -7, 38, 38, "#368489");
      spark(c, 154, -25, 13, "#ffdfa2");
    } else {
      spark(c, 112, -1, 38, "#ffde95");
      spark(c, 69, 21, 12, "#ffd681");
      spark(c, 156, -33, 13, "#fff0c2");
    }
    c.restore();
  }
  path(c, "M-6 -48 Q0 24 -4 113", null, "#0a4349", 10);
  path(c, "M48 94 L50 139 L66 125 L78 135 L74 87 Z", "#e77153");
  c.restore();
  c.save();
  c.globalAlpha = w;
  for (const side of [-1, 1]) {
    const angle = 0.028 * sin(t * 2.7);
    paw(
      c,
      lerp(side < 0 ? 309 : 744, x + side * 202, w),
      lerp(604, y + 9 + side * 202 * angle - (side > 0 ? 29 * flip : 0), w),
      0.8,
    );
  }
  c.restore();
}
export function drawTask(pixels, n, a) {
  const canvas = createCanvas(n, n),
    c = canvas.getContext("2d");
  c.putImageData(new ImageData(pixels, n, n), 0, 0);
  c.translate(-74, 26);
  c.lineCap = "round";
  c.lineJoin = "round";
  const { slot, t, weight: w, arms } = a;
  c.globalAlpha = arms;
  if (slot === "running") laptop(c, a);
  else if (slot === "review") book(c, a);
  else {
    const asking = slot === "input";
    const [x, y] = hand(a);
    c.globalAlpha = beat(t, 0.4, 0.65, 1.98, 2.24);
    if (asking) {
      for (let i = 0; i < 3; i++)
        ellipse(
          c,
          805 + i * 49,
          296 - 14 * sin(t * 5 - i * 0.93),
          14,
          14,
          "#317780",
        );
    } else {
      for (let i = -1; i <= 1; i++) {
        c.save();
        c.translate(x, y - 7);
        c.rotate(i * 0.48 + 0.1);
        path(c, "M0 -76 L0 -111", null, "#ffad32", 14);
        c.restore();
      }
    }
  }
  return canvas.data();
}
