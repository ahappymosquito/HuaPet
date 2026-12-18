// 根据花伴草莓裤原画的轮廓搭建三维玩偶，正交投影分层着色，输出循环序列供 VP9 编码。
import sharp from "sharp";
import { mkdirSync } from "node:fs";
const { sin, cos, sqrt, max, min, abs, exp, PI } = Math,
  tau = PI * 2;
const clamp = (x) => min(1, max(0, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const smooth = (a, b, x) => ease((x - a) / (b - a));
const bell = (x) => exp(-x * x);
const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const dot = (x, y) => x * x + y * y;
const compose = (a, b) =>
  a.map((r, i) =>
    r.map((_, j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]),
  );
function orient(yaw = 0, tilt = 0, pitch = 0) {
  const a = cos(yaw),
    b = sin(yaw),
    c = cos(tilt),
    d = sin(tilt),
    e = cos(pitch),
    f = sin(pitch);
  return compose(
    [
      [c, -d, 0],
      [d, c, 0],
      [0, 0, 1],
    ],
    compose(
      [
        [a, 0, b],
        [0, 1, 0],
        [-b, 0, a],
      ],
      [
        [1, 0, 0],
        [0, e, f],
        [0, -f, e],
      ],
    ),
  );
}
const apply = (m, x, y, z) => m.map((r) => r[0] * x + r[1] * y + r[2] * z);
const move = (origin, m, ...v) => apply(m, ...v).map((a, i) => a + origin[i]);
const N = 880,
  k = N / 176;
const gold = [255, 187, 83],
  tummy = [255, 191, 98],
  cream = [255, 242, 221];
function render(t) {
  const out = new Uint8ClampedArray(N * N * 4),
    depth = new Float32Array(N * N).fill(-300),
    phase = (t * tau) / 10;
  // 眼神带动颈部，肩膀略微滞后；重心在两脚之间缓慢转移。
  const beat = (a, b, c, d, u = t) => smooth(a, b, u) * (1 - smooth(c, d, u));
  const breath = (u) =>
    sin(phase * 3 - u) + 0.18 * sin(phase * 6 - 2 * u - 0.6);
  const gaze = (u) =>
    beat(1.62, 1.94, 3.55, 3.97, u) - 0.87 * beat(5.18, 5.55, 6.84, 7.22, u);
  const turn = (u) =>
    beat(1.78, 2.86, 3.38, 4.68, u) - 0.82 * beat(5.35, 6.39, 6.82, 8.05, u);
  const tip = (u) =>
    -0.135 * beat(2.25, 3.13, 3.47, 4.36, u) +
    0.17 * beat(5.89, 6.72, 7.07, 8.17, u);
  const smile = beat(6.45, 7.15, 7.85, 8.8);
  const blink = max(
    ...[1.12, 3.83, 4.16, 7.48, 9.21].map((s, i) =>
      beat(
        s - 0.104,
        s - 0.01,
        s + (i === 3 ? 0.21 : 0.026),
        s + (i === 3 ? 0.38 : 0.17),
      ),
    ),
  );
  const lift = beat(2.15, 2.88, 3.39, 4.25),
    nod = beat(7.08, 7.48, 7.59, 8.37);
  const tilt = tip(t) + 0.023 * sin(phase * 2),
    yaw = 0.285 * turn(t) + 0.017 * sin(phase * 2);
  const pitch = -0.105 * lift + 0.089 * nod + 0.019 * breath(0.8);
  const dx = 1.56 * turn(t - 0.24) + 0.85 * sin(phase);
  const head = [
    88 + dx + 1.56 * turn(t),
    74 - 1.72 * breath(0.5) + 2.5 * nod - 0.84 * lift,
    10,
  ];
  const H = orient(yaw, tilt, pitch),
    body = orient(0.055 * turn(t - 0.24), -0.022 * dx);
  const at = (...v) => move(head, H, ...v);
  const look = 2.64 * gaze(t) - 1.45 * turn(t),
    pupilY = -1.3 * lift + 0.48 * nod;
  // 在屏幕坐标求射线与椭球的最近交点，法线变换后计算漫反射、轮廓光、遮蔽和绒面。
  function solid(center, m, radii, base, detail, fur = 1, soft = 0) {
    const [cx, cy, cz] = center,
      [rx, ry, rz] = radii;
    const [a, b, c] = m[0].map((n, i) => n / radii[i]),
      [d, e, f] = m[1].map((n, i) => n / radii[i]),
      [g, h, l] = m[2].map((n, i) => n / radii[i]);
    const A = g * g + h * h + l * l;
    const bound = (r) =>
      sqrt((r[0] * rx) ** 2 + (r[1] * ry) ** 2 + (r[2] * rz) ** 2);
    const w = bound(m[0]),
      height = bound(m[1]);
    const x0 = max(0, Math.floor((cx - w) * k)),
      x1 = min(N, (cx + w) * k),
      y0 = max(0, Math.floor((cy - height) * k)),
      y1 = min(N, (cy + height) * k);
    for (let j = y0; j < y1; j++)
      for (let i = x0; i < x1; i++) {
        const x = (i + 0.5) / k - cx,
          y = (j + 0.5) / k - cy,
          idx = j * N + i;
        const u = a * x + d * y,
          v = b * x + e * y,
          q = c * x + f * y,
          B = g * u + h * v + l * q;
        const D = B * B - A * (u * u + v * v + q * q - 1);
        if (D <= 0) continue;
        const z = (sqrt(D) - B) / A,
          delta = cz + z - depth[idx];
        if (delta < -soft) continue;
        const X = u + g * z,
          Y = v + h * z,
          Z = q + l * z;
        let nx = X * a + Y * b + Z * c,
          ny = X * d + Y * e + Z * f,
          nz = X * g + Y * h + Z * l;
        const length = sqrt(nx * nx + ny * ny + nz * nz);
        nx /= length;
        ny /= length;
        nz /= length;
        const light = -0.48 * nx - 0.73 * ny + 0.48 * nz;
        const rim = (1 - nz) ** 3 * (0.44 + 0.56 * max(0, -ny + 0.55 * nx));
        const lit = 0.92 + 0.17 * light + 0.045 * nz - 0.045 * ny;
        const speck =
          sin(
            Math.floor(X * rx * 3.9) * 12.9898 +
              Math.floor(Y * ry * 3.9) * 78.233 +
              Math.floor(Z * rz * 3.9) * 45.234,
          ) * 43758.545;
        const grain = fur * (speck - Math.floor(speck) - 0.5) * 18;
        const high = 45 * rim + max(0, light) ** 5 * 12 + grain;
        let color = [
          base[0] * (0.32 + 0.68 * lit) + high,
          base[1] * lit + high,
          base[2] * (lit * 1.2 - 0.2) + high,
        ];
        if (detail)
          color = detail(
            color,
            X * rx,
            Y * ry,
            Z * rz,
            nx,
            ny,
            nz,
            x + cx,
            y + cy,
          );
        if (!color) continue;
        const p = idx * 4;
        if (soft && delta < soft)
          color = mix(
            [out[p], out[p + 1], out[p + 2]],
            color,
            smooth(-soft, soft, delta),
          );
        depth[idx] = max(cz + z, depth[idx]);
        out[p] = color[0];
        out[p + 1] = color[1];
        out[p + 2] = color[2];
        out[p + 3] = 255;
      }
  }
  const shade = (color, t) => mix(color, [111, 44, 9], clamp(t));
  for (const s of [-1, 1]) {
    solid(
      [88 + s * 17, 159.7, 0],
      orient(0, s * 0.05),
      [14.7, 13.4, 16],
      gold,
      (col, x, y) =>
        shade(col, 0.48 * smooth(10, -2, y) + 0.12 * smooth(8, 13, y)),
    );
  }
  const waist = 137 - 0.42 * breath(0);
  const chest = [88 + dx * 0.56, 126 - 0.76 * breath(0), 0];
  solid(
    chest,
    body,
    [32.6 + 0.55 * breath(0), 33.6 + 0.94 * breath(0), 28.8],
    tummy,
    (col, x, y, z, nx, ny, nz, sx, sy) => {
      if (sy > 154) return;
      const shadow =
        0.6 * exp(-max(0, sy - (head[1] + 40 - 0.004 * x * x)) * 0.12);
      return shade(
        col,
        shadow + 0.16 * smooth(21, 32, abs(x)) + 0.09 * smooth(134, 140, sy),
      );
    },
  );
  // 草莓印花按短裤表面弧长排列，裤脚包边和腰线随布面转向。
  function fabric(col, x, y, z, nx, ny, nz, sx, sy) {
    const u = Math.asin(min(1, abs(x) / 37)) * 37 * Math.sign(x),
      v = sy - waist + 0.003 * x * x - 3;
    if (
      v < 0 ||
      sy > 162.8 - 0.012 * (abs(x) - 16) ** 2 - 0.045 * max(0, 8 - abs(x)) ** 2
    )
      return;
    const hem =
      162.8 - 0.012 * (abs(x) - 16) ** 2 - 0.045 * max(0, 8 - abs(x)) ** 2 - sy;
    if (v < 2.6 || hem < 1.3)
      return mix(col, [255, 253, 235], 0.16 + 0.34 * bell(v - 0.8));
    col = shade(
      col,
      0.15 * bell((v - 3) / 0.9) +
        0.16 * bell((hem - 2) / 1.3) +
        0.14 * smooth(19, 33, abs(x)),
    );
    for (const [px, py, ang, sz] of [
      [-26, 7, -0.35, 1.05],
      [-4, 6.6, 0.18, 0.96],
      [21, 8, 0.3, 1.14],
      [-15, 19, 0.46, 0.92],
      [5, 15.7, -0.28, 1],
      [35, 18, -0.25, 1.04],
      [-40, 16, 0.2, 0.9],
    ]) {
      const xx = u - px,
        yy = v - py;
      if (abs(xx) > 8 || abs(yy) > 7) continue;
      const a = (xx * cos(ang) + yy * sin(ang)) / sz,
        b = (-xx * sin(ang) + yy * cos(ang)) / sz;
      if (dot(a / (4.6 - 0.27 * b), b / 4.2) < 1) {
        col = mix(col, [225 + 17 * ny, 59 - 20 * ny, 51 - 12 * ny], 0.91);
        if (sin(2.9 * a + sin(2 * b)) + cos(3.2 * b) > 1.65)
          col = mix(col, cream, 0.72);
      }
      if (abs(a) < 3.1 && abs(b + 3 - 0.56 * cos(a * 2.6)) < 1.06)
        col = [89, 131, 59];
    }
    return col;
  }
  solid(
    [88 + dx * 0.22, 146, 2],
    orient(0.037 * turn(t)),
    [37, 23.2, 32],
    cream,
    fabric,
  );
  for (const s of [-1, 1]) {
    const swing = breath(0.9 + s * 0.3),
      reach = smile * (s === 1 ? 1 : 0.25);
    const arm = orient(
      -s * 0.14,
      -s * (0.385 + 0.033 * swing + 0.068 * turn(t) * s - 0.19 * reach),
    );
    solid(
      [
        88 + s * (36.75 + 0.78 * swing - 2 * reach) + dx * 0.8,
        128.1 - 1.07 * swing - 2.9 * reach,
        9 + 3 * reach,
      ],
      arm,
      [9.14, 21, 10.5],
      gold,
      (col, x, y, z, nx, ny, nz, sx, sy) => {
        const seam =
          0.23 * bell((x + s * 2 + 0.45 * (y - 15)) / 0.52) * smooth(13, 19, y);
        return shade(
          col,
          0.45 * smooth(129, 109, sy) + seam + 0.08 * smooth(0, 9, -s * x),
        );
      },
    );
  }
  for (const s of [-1, 1]) {
    const twitch =
      0.22 * beat(0.59, 0.75, 0.82, 1.01) + 0.28 * beat(4.66, 4.79, 4.85, 5.14);
    const ear = compose(H, orient(s * 0.15, s * (0.6 + twitch)));
    solid(
      at(35 * s, -29 - 2 * twitch, -6),
      ear,
      [8.7, 10.7, 7.7],
      gold,
      (col, x, y) => shade(col, 0.36 * smooth(1, 0.32, dot(x / 6.7, y / 8))),
    );
  }
  // 眼球嵌入额头曲面，眼睑沿弧线闭合，虹膜在眼白内转动。
  solid(head, H, [47.3, 41.4, 43], tummy, (col, x, y, z, nx, ny, nz) => {
    col = shade(
      col,
      0.45 * bell((y + 41) / 5.5) * bell(x / 15) + 0.1 * smooth(19, 40, y),
    );
    if (z < 14) return col;
    const s = Math.sign(x),
      u = x - s * 20.8,
      v = y + 17.5;
    if (abs(u) > 12 || abs(v) > 11) return col;
    const arc = 1.5 * (u / 8) ** 2;
    const line = 0.6 - 1.5 * smile + arc * (0.8 + 0.8 * smile);
    const top = -7.1 * sqrt(max(0, 1 - (u / 8.8) ** 2)),
      base = -top * 0.93;
    const open = (1 - blink) * (1 - 0.14 * smile);
    const eyelid = top * open + line * (1 - open),
      lower = base * open + line * (1 - open);
    col = shade(col, 0.18 * bell((v - eyelid) / 1.7) * smooth(10, 7, abs(u)));
    if (abs(u) > 8.8) return col;
    if (abs(v - eyelid) < 0.26 + 0.48 * (1 - open)) return [86, 43, 22];
    if (v < eyelid || v > lower) return col;
    const dark =
      0.21 * bell((v - eyelid) / 2.3) + 0.12 * bell((v - lower) / 1.9);
    const ix = u + 1.24 * s - look,
      iy = v - pupilY + 0.08,
      r = dot(ix / 5.9, iy / 6.16);
    if (r > 1) return mix([255, 249, 234], [124, 78, 50], dark);
    let eye = mix([27, 17, 18], [122, 67, 27], smooth(-1, 6, iy) * 0.94);
    if (r < 0.55) eye = [24, 16, 19];
    if (r > 0.86) eye = [58, 35, 22];
    eye = mix(eye, [133, 143, 170], 0.38 * bell((iy + 3.8) / 1.9));
    if (
      dot(ix + 1.88, iy + 2.64) < 1.52 ** 2 ||
      dot(ix - 2.43, iy - 1.8) < 0.69 ** 2
    )
      return [255, 255, 249];
    return eye;
  });
  // 圆润口鼻和两颊相接处用深度差融合，嘴角抬起时露出粉色舌尖。
  solid(
    at(0, 10.1, 6),
    H,
    [51.9, 31.1, 44.4],
    [255, 160, 55],
    (col, x, y, z, nx, ny, nz) => {
      const u = x / 14.1,
        v = y - 7.3 + smile * 1.4;
      const lip = -4.7 * u * u - 1.6 * smile * u * u;
      const gap = smile * 7 * max(0, 1 - u * u);
      if (dot(abs(x) - 14.1, v + 4.7 + smile * 1.6) < 0.46)
        return [140, 60, 17];
      if (abs(u) < 1 && v > lip - 0.66 && v < lip + 0.6 + gap) {
        if (gap > 3.3 && dot(x / 8.6, (v - 6.9) / 3.6) < 1)
          return [249, 122, 110];
        return mix([106, 36, 15], [165, 73, 19], 0.84 * (1 - smile));
      }
      const blush = bell((abs(x) - 31) / 10.7) * bell((y + 6) / 5.2);
      col = mix(col, [255, 105, 94], blush * (0.19 + 0.47 * smile));
      return shade(
        col,
        0.055 * bell((v - lip) / 1.9) * smooth(1.1, 0.9, abs(u)),
      );
    },
    1,
    4.8,
  );
  const lag = tip(t - 0.17) - tip(t);
  const citrus = compose(
    H,
    orient(0.06 * sin(phase * 3), lag * 1.8 + 0.057 * breath(0.96)),
  );
  const center = at(lag * 11, -45.45 - 0.31 * breath(1.1), 0);
  solid(
    center,
    citrus,
    [15.4, 12.7, 15],
    [255, 138, 19],
    (col, x, y, z, nx, ny, nz) => {
      const peel = bell((x + 6) / 5) * bell((y + 6) / 2) * 0.44;
      return mix(shade(col, 0.27 * smooth(3, 9, y)), [255, 242, 139], peel);
    },
  );
  const stem = move(center, citrus, 0, -13.35, 1);
  solid(
    stem,
    compose(citrus, orient(0, 0.185)),
    [1.43, 3.73, 1.34],
    [131, 84, 28],
  );
  solid(
    move(stem, citrus, 3.4, -1.9, 1),
    compose(citrus, orient(0, -0.56 + lag)),
    [5.5, 2.62, 2],
    [109, 156, 42],
    (col, x, y) => mix(col, [201, 209, 79], 0.55 * bell(y / 0.26)),
  );
  solid(
    move(stem, citrus, -2.45, -0.9, 1),
    compose(citrus, orient(0, 0.65)),
    [3.72, 1.92, 1.9],
    [100, 142, 46],
  );
  return sharp(Buffer.from(out.buffer), {
    raw: { width: N, height: N, channels: 4 },
  })
    .resize(384, 384)
    .png();
}

// 单独放在开发目录，普通桌面构建只读取已编码的短片。
const dir = ".tmp/berry-idle";
mkdirSync(dir, { recursive: true });
for (let frame = 0; frame < 300; frame++) {
  await render(frame / 30).toFile(
    dir + "/" + String(frame).padStart(3, "0") + ".png",
  );
}
