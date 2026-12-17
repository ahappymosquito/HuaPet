// 在构建时按四套角色的头、爪和脚部关节编排补帧，桌面只需播放生成的图格。
import type { Canvas } from "@napi-rs/canvas";
import { columns, extra, frameSize as size } from "../apps/desktop/companion";
import { outfits } from "../apps/desktop/artwork";

// 关节中心、位移和影响半径，均使用 176px 原画坐标。正转角向右歪头。
type Joint = [x: number, y: number, dx: number, dy: number, radius: number];
type Pose = [
  source: number,
  angle: number,
  dx: number,
  nod: number,
  ...joints: Joint[],
];
const idle: Pose[][] = [
  // 橙裤：先抬眼，打哈欠时下颌打开，闭眼缓缓回落。
  [
    [0, 0, 0, -3],
    [1, -1, 0, -5, [89, 99, 0, -4, 22]],
    [2, 0, 0, 2, [88, 91, 0, 5, 25]],
    [3, 0, 0, 2, [88, 99, 0, -4, 24]],
    [4, 1, 0, 6],
    [5, 0, 1, -3],
  ],
  // 草莓：偏头时收爪，捧脸后放下。最后一格衔接 4 → 0。
  [
    [0, -3, -1, 0, [49, 137, 2, -3, 21], [124, 137, -2, -3, 21]],
    [1, -7, 2, -1, [49, 132, 8, -4, 23], [123, 132, -2, -5, 23]],
    [2, 13, -3, 2, [69, 125, -3, 5, 22], [118, 124, -5, 4, 21]],
    [3, 1, -1, -1, [68, 133, -6, -9, 25], [104, 133, 5, -9, 25]],
    [4, -6, 2, -1, [59, 117, -1, 4, 21], [110, 118, 3, -2, 20]],
    [0, 4, -1, 2, [49, 137, 6, -10, 25], [125, 137, -6, -10, 25]],
  ],
  // 西瓜：视线领先于转头，笑完先把手放开，再转回来。
  [
    [0, 1, 1, 1, [85, 60, -4, 0, 46]],
    [1, 3, 1, -1, [81, 61, -9, 0, 48]],
    [2, 2, -2, 1, [61, 95, 2, -2, 24]],
    [3, 3, 0, 4, [55, 139, 7, -9, 26], [127, 139, -7, -9, 26]],
    [4, -5, 0, -4, [65, 116, -8, 6, 23], [98, 116, 9, 6, 23]],
    [5, -1, 1, 1, [84, 60, -4, 0, 45], [92, 101, 0, -3, 24]],
  ],
  // 噜妹：抬眼、左右歪头、举爪，收势横跨 4 → 2。
  [
    [0, -1, 0, -6],
    [1, -8, -2, 3],
    [2, 14, 2, 2, [54, 135, -5, -3, 22], [120, 135, 4, -3, 22]],
    [3, -4, -2, -2, [44, 136, 9, -8, 27], [122, 136, -5, -7, 24]],
    [4, -3, 1, 0, [65, 119, -5, 4, 22], [112, 118, 3, 4, 22]],
    [2, 10, 0, 1, [54, 136, 3, -7, 21], [118, 136, -3, -7, 21]],
  ],
];

// 每一步交替经过支撑、摆腿和落脚。只抬离地的脚，接地脚保持原画底线。
// 各套服装的近侧爪位置和前脚方向不同，不能共用一条摆臂轨迹。
type Step = [pawX: number, swing: number, footX: number, reach: number];
const steps: Step[][] = [
  [
    [49, 0, 101, -5],
    [49, 1, 93, -3],
    [53, 13, 93, -11],
    [88, 6, 61, -5],
    [103, -3, 51, 9],
    [99, -14, 120, -10],
  ],
  [
    [56, 12, 60, -7],
    [87, 1, 104, -7],
    [88, 5, 58, 4],
    [103, -14, 63, 7],
    [51, 14, 96, -9],
    [98, -14, 60, 4],
  ],
  [
    [52, -4, 99, -10],
    [46, -1, 74, 5],
    [44, 14, 81, -9],
    [99, 5, 59, -4],
    [109, -3, 57, 6],
    [101, -14, 110, -7],
  ],
  [
    [56, 5, 99, -6],
    [66, -8, 91, -6],
    [51, -2, 88, 8],
    [46, -2, 96, -6],
    [48, 12, 86, -7],
    [84, -11, 62, 6],
  ],
];
function walk(group: number): Pose[] {
  return steps[group].map(([paw, swing, foot, reach], i) => {
    const passing = i === 2 || i === 5;
    return [
      18 + i,
      i < 3 ? -1 : 1,
      0,
      passing ? -2 : 1,
      [paw, 124, swing, Math.abs(swing) > 8 ? 4 : -2, 30],
      [foot, 158, reach, passing ? -4 : -1, 24],
    ];
  });
}
function wave(group: number): Pose[] {
  const left = group === 0 || group === 3;
  const side = left ? -1 : 1;
  const x = left ? 46 : 133;
  return [
    [7, side * 2, side * 2, 1, [x, 111, -side * 2, 12, 30]],
    [
      7,
      group === 3 ? -6 : -side * 2,
      -side * 2,
      -2,
      [x, 111, side * 2, -8, 26],
    ],
    [8, group === 3 ? 10 : -side * 3, side * 2, 2, [x, 93, -side * 2, 6, 22]],
    [10, -side * 2, side * 2, 0, [x, 97, -side * 6, 3, 23]],
  ];
}
// 敲键时腕部先抬再按下，屏幕和键盘固定；翻页时手腕带动纸页，书脊固定。
const code: Pose[] = [
  [24, 1, 1, 2, [60, 141, -2, -3, 16]],
  [25, 1, 0, 3, [59, 140, 4, 2, 15]],
  [26, -1, -2, 4, [57, 140, -3, -2, 17]],
  [28, 2, 0, 9, [60, 139, -2, 3, 16]],
];
const read: Pose[] = [
  [31, 1, 0, 2, [58, 137, 4, -5, 21]],
  [32, -1, 1, -3, [63, 130, -3, 3, 18], [87, 115, 5, -5, 18]],
  [33, -1, -1, -3, [103, 109, 6, 5, 21]],
  [34, 1, 1, 5, [92, 99, 0, 2, 18]],
];

function smooth(t: number) {
  const u = Math.max(0, Math.min(t, 1));
  return u * u * (3 - 2 * u);
}

// 以颈部为界分配头部旋转权重，点头主要带动五官，帽芽随头转动。
// 从单一姿势取样，避免两套五官、手指或印花同时显现。
function articulate(
  src: Uint8ClampedArray,
  [source, degrees, shift, nod, ...joints]: Pose,
) {
  const pixels = new Uint8ClampedArray(src.length);
  const angle = (degrees * Math.PI) / 180;
  const sin = Math.sin(angle),
    cos = Math.cos(angle) - 1;
  for (let y = 2; y < size - 1; y++) {
    const head = smooth((120 - y) / 38);
    const face = head * smooth((y - 14) / 42);
    for (let x = 2; x < size - 2; x++) {
      let u = x + head * ((x - 88) * cos + (y - 70) * sin - shift);
      let v = y + head * ((y - 70) * cos - (x - 88) * sin) - nod * face;
      for (const [cx, cy, dx, dy, radius] of joints) {
        const t = ((x - cx - dx) ** 2 + (y - cy - dy) ** 2) / (radius * radius);
        if (t >= 1) continue;
        const w = (1 - t) ** 2;
        u -= dx * w;
        v -= dy * w;
      }
      // 笔记本和书脊是前景，低头时不跟着脸一起移动。
      if (source >= 24 && source < 30 && y >= 119 && x >= 82) {
        u = x;
        v = y;
      }
      if (u < 0 || v < 0 || u >= size - 1 || v >= size - 1) continue;
      const a = Math.floor(u),
        b = Math.floor(v);
      const fx = u - a,
        fy = v - b;
      const out = (y * size + x) * 4;
      const top = (b * size + a) * 4,
        bottom = top + size * 4;
      // 在预乘透明度空间插值，避免透明像素的颜色渗入轮廓。
      let alpha = 0;
      for (let c = 3; c >= 0; c--) {
        const value =
          (src[top + c] * (1 - fx) + src[top + 4 + c] * fx) * (1 - fy) +
          (src[bottom + c] * (1 - fx) + src[bottom + 4 + c] * fx) * fy;
        if (c === 3) alpha = value;
        pixels[out + c] = c === 3 ? value : (value * 255) / alpha;
        if (!alpha) break;
      }
    }
  }
  return pixels;
}
export function appendPoses(sheet: Canvas) {
  const ctx = sheet.getContext("2d");
  for (let group = 0; group <= outfits.length; group++) {
    const x = (i: number) => (group * columns + (i % columns)) * size;
    const y = (i: number) => Math.floor(i / columns) * size;
    const add = (start: number, poses: Pose[]) => {
      poses.forEach((pose, i) => {
        const [source] = pose;
        const tile = ctx.getImageData(x(source), y(source), size, size);
        const data = tile.data;
        for (let k = 0; k < data.length; k += 4)
          for (let c = 0; c < 3; c++) data[k + c] *= data[k + 3] / 255;
        data.set(articulate(data, pose));
        ctx.putImageData(tile, x(start + i), y(start + i));
      });
    };
    add(extra.idle, idle[group]);
    add(extra.walk, walk(group));
    add(extra.wave, wave(group));
    add(extra.code, code);
    add(extra.read, read);
  }
}
