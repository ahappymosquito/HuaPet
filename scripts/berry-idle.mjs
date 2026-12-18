// 以双人原画左侧的噜噜为曲面贴图，按 30 fps 离屏渲染待机和四种 Codex 动作。
import { performanceAt, drawTask, drawArms } from "./berry-tasks.mjs";
import sharp from "sharp";
import { mkdirSync } from "node:fs";
const { abs, min, max, sqrt, cos, sin, PI, floor, round, exp } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)),
  lerp = (a, b, w) => a + (b - a) * w;
function smooth(a, b, x) {
  const s = clamp((x - a) / (b - a));
  return s * s * (3 - 2 * s);
}
const pulse = (x, a, b, c, d) => smooth(a, b, x) * (1 - smooth(c, d, x));
const gauss = (x) => exp(-x * x),
  gl = (x, y) => exp(-x * x - y * y);
const [slot = "idle", ...args] = process.argv.slice(2);
const counts = { idle: 300, running: 168, review: 168, waiting: 78, input: 78 };
if (!Object.hasOwn(counts, slot))
  throw Error("请选择 idle、running、review、input 或 waiting");
const dir = ".tmp/berry-" + slot;
mkdirSync(dir, { recursive: true });
const source = await sharp("apps/desktop/art/pair.png").raw().toBuffer();
const W = 887,
  N = 912,
  src = new Uint8ClampedArray(W * W * 4);
for (let y = 0; y < W; y++)
  for (let x = 0; x < W; x++) {
    const from = (1774 * y + x) * 4,
      i = (W * y + x) * 4;
    const a = source[from + 3];
    src[i + 3] = 255 * smooth(28, 232, a);
    for (let k = 0; k < 3; k++) src[i + k] = source[from + k];
  }
const headTex = new Uint8ClampedArray(src),
  bodyTex = new Uint8ClampedArray(src),
  fruitTex = new Uint8ClampedArray(src);
const chinSamples = [
  [330, 461],
  [340, 467],
  [360, 477],
  [380, 484],
  [400, 491],
  [424, 497],
  [448, 501],
  [472, 503],
  [496, 503.5],
  [520, 502],
  [544, 500],
  [568, 497],
  [592, 492],
  [616, 487],
  [640, 482],
  [664, 474],
  [684, 465],
  [700, 455],
  [730, 415],
];
function interp(samples, x) {
  for (let i = 1; i < samples.length; i++) {
    const [a, y] = samples[i - 1],
      [b, z] = samples[i];
    if (x <= b) return lerp(y, z, (x - a) / (b - a));
  }
  return 400;
}
const chin = (x) => interp(chinSamples, x),
  citrus = (x) =>
    139.6 - 0.00068 * (x - 556) ** 2 - 0.00000047 * (x - 556) ** 4;
for (let x = 220; x < 830; x++) {
  const ychin = x <= 370 ? 483 : x >= 685 ? 465 : chin(x),
    neck = round(ychin);
  for (let y = 0; y < W; y++) {
    const i = (W * y + x) * 4;
    if (
      y > ycitrus(x) ||
      (abs(x - 556) > sqrt(max(0, 67 ** 2 - ((y - 102) * 1.19) ** 2)) && y > 90)
    )
      fruitTex[i + 3] = 0;
    if (y < 148 && x > 482 && x < 629) {
      if (y < ycitrus(x) + 2) {
        const p = (round(142 + max(0, 135 - y) * 0.18) * W + x) * 4;
        for (let k = 0; k < 3; k++)
          headTex[i + k] = src[p + k] + min(29, (142 - y) * 2.15);
        headTex[i + 3] =
          255 *
          smooth(
            121 + 0.00185 * (x - 530) ** 2,
            124 + 0.00185 * (x - 530) ** 2,
            y,
          );
      }
    }
    headTex[i + 3] *= smooth(ychin + 0.7, ychin - 1, y);
    if (y < ychin + 1) {
      if (y < 432 || x < 370 || x >= 685) {
        bodyTex[i + 3] = 0;
        continue;
      }
      const mid = 526,
        width = 143 + (y - 466) * 0.82;
      const dist = abs(x - mid);
      const q = (W * (neck + 6) + x) * 4;
      for (let k = 0; k < 3; k++)
        bodyTex[i + k] = src[q + k] * (0.96 - 0.16 * clamp((ychin - y) / 16));
      bodyTex[i + 3] = 255 * smooth(width, width - 1.6, dist);
    }
  }
}
function ycitrus(x) {
  return abs(x - 556) <= 67 ? citrus(x) : 0;
}
// 从参考眼窝的边缘确定上下眼睑，用立体眼球表面的方向控制虹膜。
const eyes = [
  { x: 390, y: 236, rx: 17, ry: 31, far: true, a: [], b: [] },
  { x: 548, y: 254, rx: 39, ry: 36, far: false, a: [], b: [] },
];
for (const e of eyes) {
  for (let x = e.x - 48; x <= e.x + 48; x++) {
    let a = 999,
      b = -1;
    for (let y = e.y - e.ry - 3; y < e.y + e.ry + 2; y++) {
      const p = (W * y + x) * 4;
      if (src[p + 3] > 242 && (src[p + 2] > src[p + 1] - 23 || src[p] < 139)) {
        a = min(a, y);
        b = max(b, y);
      }
    }
    if (b > a) {
      e.a[x] = a;
      e.b[x] = b;
    }
  }
}
function eyeSurface(turn, up, close, laugh) {
  const tex = new Uint8ClampedArray(headTex);
  for (const e of eyes) {
    const { x: cx, y: cy, rx, ry, far } = e;
    const xL = far ? 368 : 509,
      xR = far ? 411 : 587;
    for (let x = xL - 10; x <= xR + 10; x++) {
      const xx0 = clamp(x, xL, xR),
        a = e.a[xx0] ?? (far ? 230 : 245),
        b = e.b[xx0] ?? (far ? 235 : 255);
      let u = (x - cx) / (far ? 22 : 39);
      const end =
        cy +
        (far ? 5 : 9) +
        (far ? 3 : 6) * u * u -
        (far ? 0.654 : 0.1) * (x - cx) -
        laugh * (far ? 6 : 13) * (1 - u * u);
      const upper = lerp(a - 8, end, close),
        lower = lerp(b + 8, end, close);
      const opacity = smooth(1.13, 0.88, abs(u));
      for (let y = far ? 195 : 207; y < (far ? 277 : 300); y++) {
        const i = (W * y + x) * 4;
        const X = x - cx,
          Y = y - cy,
          w = far ? 35 : 48;
        const z = sqrt(max(1, w * w - X * X - Y * Y));
        const px = x - z * turn * (far ? 0.62 : 1),
          py = y - z * up;
        const xx = floor(px),
          yy = floor(py),
          rr = px - xx,
          ss = py - yy;
        const ins = min(y - a, b - y, x - xL, xR - x);
        const inside = smooth(-1, 3, ins);
        const lid = max(upper - y, y - lower);
        const outer = far
          ? ((x - 390 + 0.38 * (y - 236)) / 22.8) ** 2 + ((y - 236) / 35) ** 2
          : ((x - 548 + 0.0 * (y - 254)) / 41) ** 2 + ((y - 254) / 38.2) ** 2;
        const mask = max(
          smooth(-8, 0, min(x - xL, xR - x)) *
            smooth(-10, -2, min(y - a, b - y)),
          smooth(1.57, 0.88, outer),
        );
        const amount =
          smooth(-1.6, 0.7, lid) * mask * smooth(0.01, 0.22, close);
        if (!amount && !inside) continue;
        const rim =
          smooth(3.9, 0.42, abs(lid)) * opacity * smooth(0.15, 0.85, close);
        const v = (y - cy) / ry,
          dust =
            clamp(
              src[(W * (y + 12) + x + (far ? 55 : 96)) * 4 + 1] -
                (far ? 189 : 154),
              -11,
              11,
            ) * 0.31;
        const base = far
          ? [252, 201 - 4 * u + 3 * v, 109 - 4 * v]
          : [241 - 3 * u, 172 - 11 * u - 3 * v, 67 - 12 * u - 4 * v];
        const shine = 2 * gl(u, v) - 12 * gauss(lid / 6) + dust;
        for (let k = 0; k < 3; k++) {
          let value = 0;
          if (inside)
            for (let ix = 0; ix < 2; ix++)
              for (let iy = 0; iy < 2; iy++) {
                const ex = xx + ix,
                  ey = yy + iy;
                const col =
                  ey >= e.a[ex] && ey <= e.b[ex]
                    ? src[4 * (ey * W + ex) + k]
                    : [211, 194, 191][k];
                value += col * (ix ? rr : 1 - rr) * (iy ? ss : 1 - ss);
              }
          const c = lerp(headTex[i + k], value, inside);
          const tone = lerp(base[k] + shine, [105, 53, 17][k], rim);
          tex[i + k] = lerp(c, tone, amount);
        }
      }
    }
  }
  return tex;
}
function mat(yaw, tilt, pitch) {
  const a = cos(yaw),
    b = sin(yaw),
    c = cos(tilt),
    d = sin(tilt),
    e = cos(pitch),
    f = sin(pitch);
  return [
    a * c,
    b * c * -f - d * e,
    b * c * e - d * f,
    a * d,
    -b * d * f + c * e,
    b * d * e + c * f,
    -b,
    -a * f,
    a * e,
  ];
}
function transform(r, x, y, z) {
  return [
    r[0] * x + r[1] * y + r[2] * z,
    r[3] * x + r[4] * y + r[5] * z,
    r[6] * x + r[7] * y + r[8] * z,
  ];
}
function surfaceZ(x, y, cx, cy, w, h, d) {
  const r = ((x - cx) / w) ** 2 + ((y - cy) / h) ** 2;
  return d * (sqrt(max(0.045, 1 - r)) - 0.213);
}
const V = (x, y, z, u, v, lighting) => ({
  x: x - 74,
  y: y + 26,
  z,
  u,
  v,
  lighting,
});
function triangle(A, B, C, texture, img, depth) {
  const xx = B.x - A.x,
    yx = B.y - A.y,
    xy = C.x - A.x,
    yy = C.y - A.y,
    D = xx * yy - xy * yx;
  if (D < 0.00001) return;
  const x0 = max(0, Math.ceil(min(A.x, B.x, C.x))),
    x1 = min(N - 1, floor(max(A.x, B.x, C.x)));
  const y0 = max(0, Math.ceil(min(A.y, B.y, C.y))),
    y1 = min(N - 1, floor(max(A.y, B.y, C.y)));
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++) {
      const b = ((i - A.x) * yy - (j - A.y) * xy) / D,
        c = ((j - A.y) * xx - (i - A.x) * yx) / D,
        a = 1 - b - c;
      if (min(a, b, c) < -0.000001) continue;
      const idx = j * N + i,
        z = A.z * a + B.z * b + C.z * c;
      if (z < depth[idx]) continue;
      const u = A.u * a + B.u * b + C.u * c,
        v = A.v * a + B.v * b + C.v * c,
        x = floor(u),
        y = floor(v),
        s = u - x,
        t = v - y;
      const from = 4 * (y * W + x),
        to = idx * 4;
      const t0 = (1 - s) * (1 - t) * texture[from + 3],
        t1 = s * (1 - t) * texture[from + 7],
        t2 = (1 - s) * t * texture[from + 4 * W + 3],
        t3 = s * t * texture[from + 4 * W + 7],
        alpha = t0 + t1 + t2 + t3;
      if (alpha < 1.5) continue;
      if (abs(z - depth[idx]) < 0.00001) continue;
      depth[idx] = z;
      const light = A.lighting * a + B.lighting * b + C.lighting * c;
      const previous = (1 - alpha / 255) * img[to + 3],
        opacity = alpha + previous;
      for (let n = 0; n < 3; n++) {
        const p = from + n;
        img[to + n] =
          ((t0 * texture[p] +
            t1 * texture[p + 4] +
            t2 * texture[p + 4 * W] +
            t3 * texture[p + 4 * W + 4]) *
            light +
            img[to + n] * previous) /
          opacity;
      }
      img[to + 3] = opacity;
    }
}
function mesh(x0, y0, x1, y1, h, fn, texture, img, depth) {
  let a = [],
    b = [];
  for (let y = y0; y <= y1; y += h) {
    for (let x = x0, i = 0; x <= x1; x += h, i++) {
      b[i] = fn(x, y);
      if (y > y0 && i) {
        triangle(a[i - 1], a[i], b[i], texture, img, depth);
        triangle(a[i - 1], b[i], b[i - 1], texture, img, depth);
      }
    }
    [a, b] = [b, a];
  }
}
async function render(f) {
  const t = f / 30,
    phase = (t * PI) / 5;
  const task = slot === "idle" ? undefined : performanceAt(slot, t);
  const pixels = new Uint8ClampedArray(N * N * 4),
    depth = new Float32Array(N * N).fill(-9999);
  const breath = (u) =>
    sin(3 * phase - u) + 0.12 * sin(6 * phase + 0.6 - u * 2);
  const pose = (u) =>
    task
      ? task.weight * 0.34
      : pulse(u, 1.6, 2.9, 3.28, 4.76) - 0.43 * pulse(u, 5.6, 6.65, 7.25, 8.65);
  const glance =
    pulse(t, 1.36, 1.77, 3.08, 3.54) - 0.38 * pulse(t, 5.3, 5.65, 7.12, 7.83);
  const nod = task?.nod ?? pulse(t, 5.9, 6.94, 7.18, 8.36);
  const lean =
    task?.lean ??
    ((u) =>
      0.102 * pulse(u, 2.14, 3.12, 3.37, 4.55) -
      0.091 * pulse(u, 5.75, 6.63, 7.26, 8.35) +
      0.008 * sin((2 * PI * u) / 5));
  const up = task ? 0 : pulse(t, 2, 2.72, 3.48, 4.58),
    smile = task?.smile ?? pulse(t, 5.69, 6.38, 7.45, 8.7);
  const closing =
    task?.blink ??
    max(
      ...[0.99, 3.59, 6.98, 8.82].map((s, i) =>
        pulse(
          t,
          s - 0.116,
          s - 0.008,
          s + (i === 2 ? 0.27 : 0.045),
          s + (i === 2 ? 0.48 : 0.209),
        ),
      ),
    );
  const yaw = task?.yaw ?? pose(t) * 0.2 + 0.013 * sin(phase * 2),
    tilt = lean(t),
    pitch = task?.pitch ?? -0.083 * up + 0.087 * nod - 0.013 * breath(0.76);
  const headR = mat(yaw, tilt, pitch);
  const bx = 5.2 * sin(phase) + 5.5 * pose(t - 0.24),
    by = -6.1 * breath(0.15) + 3.3 * nod;
  const hx = bx + 6.7 * pose(t),
    hy = -6.8 * breath(0.48) - 3.7 * up + 7.6 * nod;
  const gaze =
      task?.gaze ?? glance * 0.173 - pose(t) * 0.092 + 0.018 * sin(phase * 2),
    eyeUp = task?.eyeUp ?? -0.062 * up + 0.042 * nod;
  const eyeTexture = eyeSurface(gaze, eyeUp, closing, smile);
  // 抬手时只从底层隐藏对应的原画手臂，短裤与脚部保持原位。
  const torso = task ? new Uint8ClampedArray(bodyTex) : bodyTex;
  if (task)
    for (let y = 465; y < 655; y++)
      for (let x = 250; x < 808; x++) {
        const edge = x < 526 ? 394 - 0.24 * (y - 474) : 638 + 0.357 * (y - 474);
        if (x < 526 && !task.desk) continue;
        const delta = x < 526 ? edge - x : x - edge;
        const i = 4 * (y * W + x);
        if (y < 618 || x > 702 + (y - 618) * 0.47 || x < 354 - (y - 618) * 0.32)
          torso[i + 3] *= 1 - task.arms * smooth(-4, 3, delta);
      }
  const chestR = mat(
    0.058 * pose(t - 0.23),
    0.018 * pose(t - 0.21) + 0.006 * sin(phase),
    0,
  );
  const reach = task ? 0 : pulse(t, 1.93, 2.95, 3.13, 4.45);
  mesh(
    240,
    420,
    820,
    880,
    4,
    (x, y) => {
      const free = smooth(832, 710, y),
        chest = smooth(675, 562, y);
      const side = x < 525 ? -1 : 1;
      const arm =
        chest *
        smooth(480, 571, y) *
        (side === 1
          ? smooth(630 + 0.57 * (y - 515), 678 + 0.55 * (y - 515), x)
          : smooth(405 - 0.43 * (y - 505), 358 - 0.43 * (y - 505), x));
      const pin = side > 0 ? 666 : 397;
      const core = surfaceZ(x, y, 530, 633, 213, 183, 135);
      const hand = surfaceZ(x, y, pin + side * 65, 595, 79, 101, 73) + 50;
      const z = lerp(core, hand, arm);
      const [dx, dy, dz] = transform(chestR, x - 530, y - 655, z);
      let X = lerp(x, 530 + dx + bx * smooth(786, 502, y), free),
        Y = lerp(y, 655 + dy + by * smooth(767, 492, y), free);
      X +=
        0.019 * breath(0.08) * (x - 530) * gl((x - 530) / 260, (y - 572) / 81);
      const a =
        arm *
        (0.052 * breath(0.96 + 0.12 * side) + 0.077 * reach - 0.041 * nod);
      const r = mat(side * a * 0.27, -side * a, -0.72 * a);
      let [ax, ay, az] = transform(r, X - pin, Y - 478, dz - 52);
      X = pin + ax;
      Y = 478 + ay;
      const light =
        1 +
        0.026 * breath(0.17) * chest -
        0.095 * gl((x - 500 - hx * 1.5) / 150, (y - 502 - hy) / 21) +
        0.013 * arm;
      return V(X, Y, az - 280, x, y, light);
    },
    torso,
    pixels,
    depth,
  );
  if (task) drawArms(pixels, depth, N, task, bx, by);
  function headPoint(x, y, z) {
    const [dx, dy, dz] = transform(headR, x - 530, y - 356, z - 68);
    return [530 + dx + hx, 356 + dy + hy, dz + 130];
  }
  const flick =
    task?.flick ??
    pulse(t, 1.175, 1.3, 1.38, 1.71) -
      0.24 * pulse(t, 1.54, 1.71, 1.8, 2.04) +
      0.76 * pulse(t, 7.69, 7.85, 7.95, 8.2);
  mesh(
    246,
    90,
    780,
    516,
    3,
    (x, y) => {
      const muzzle = surfaceZ(x, y, 458, 379, 192, 139, 132) + 116;
      const skull = surfaceZ(x, y, 524, 319, 251, 202, 225);
      const mw =
        smooth(235, 312, y) *
        smooth(529, 452, y) *
        smooth(213, 124, abs(x - 456));
      const ear = smooth(218, 148, y) * smooth(113, 170, abs(x - 540));
      const z = lerp(lerp(skull, muzzle, mw), -16, ear);
      const side = x < 520 ? -1 : 1;
      let X = x,
        Y = y;
      if (ear > 0) {
        const wx = side > 0 ? 684 : 423,
          wy = side > 0 ? 199 : 156;
        const a = side * (side > 0 ? flick * 0.136 : flick * 0.066) * ear;
        X = wx + cos(a) * (x - wx) - sin(a) * (y - wy);
        Y = wy + sin(a) * (x - wx) + cos(a) * (y - wy);
      }
      const w = gl((x - 427) / 55, (y - 432) / 28) * smile;
      X += w * (x - 427) * 0.27;
      Y -=
        w * (1.7 + 0.0065 * (x - 427) ** 2) +
        smile * 3.2 * gl((x - 535) / 61, (y - 380) / 50);
      const [sx, sy, sz] = headPoint(X, Y, z);
      const light =
        1 -
        (yaw * 0.097 * (x - 500)) / 243 -
        (pitch * 0.19 * (y - 300)) / 198 +
        0.007 * breath(0.46);
      return V(sx, sy, sz, x, y, light);
    },
    eyeTexture,
    pixels,
    depth,
  );
  const lag = lean(t - 0.15) - tilt;
  const R = mat(yaw * 0.57, tilt + lag * 2 + 0.025 * breath(1.03), pitch * 0.7);
  const [fx, fy, fz] = headPoint(556, 132, 58);
  mesh(
    474,
    12,
    642,
    156,
    3,
    (x, y) => {
      const z = surfaceZ(x, y, 556, 103, 72, 63, 66) + 8;
      const [dx, dy, dz] = transform(R, x - 556, y - 132, z);
      return V(
        fx + dx + lag * 120,
        fy + dy - 0.83 * breath(0.84) + 0.7,
        fz + dz + 200,
        x,
        y,
        1 - 0.053 * yaw,
      );
    },
    fruitTex,
    pixels,
    depth,
  );
  const size = task ? 384 : 512;
  const data = task ? drawTask(pixels, N, task) : Buffer.from(pixels.buffer);
  await sharp(data, {
    raw: { width: N, height: N, channels: 4, premultiplied: !!task },
  })
    .resize(size, size)
    .png()
    .toFile(dir + "/" + String(f).padStart(3, "0") + ".png");
}
const [begin = 0, end = counts[slot] - 1, step = 1] = args.map(Number);
if (!Number.isInteger(step) || step < 1) throw Error("步长必须为正整数");
for (let i = begin; i <= end; i += step) await render(i);
