// 睡衣搭档的关节、重心和布料动画。用一张原始纹理构建两套曲面，只缓存当前分辨率。
import type { Ink } from "../../packages/animals";
import type { Outfit } from "./artwork";
import type { Motion } from "./model";
import {
  bell,
  clamp,
  fabric,
  layer,
  pivot,
  StageMesh,
  type Surface,
} from "./mesh";
import { weave } from "./wardrobe";
const { sin, cos, PI } = Math;
const ease = (x: number) => {
  const a = clamp(x);
  return a * a * (3 - 2 * a);
};
export type Limb = {
  dx: number;
  dy: number;
  angle: number;
  handX: number;
  handY: number;
};
export type BodyPose = {
  legs: Limb[];
  clock: number;
  seconds: number;
  lift: number;
  hip: number;
  neck: number;
  roll: number;
  gaze: number;
  blink: number;
  motion: Motion;
  effort: number;
  outfit: Outfit;
  still: boolean;
};
export function keyDown(t: number, id: Outfit, side: number) {
  return (
    (0.5 +
      0.5 *
        sin(
          t * (id === "sun" ? 20 : id === "sea" ? 12 : 16) +
            side * PI * 0.5 +
            0.7 * sin(t * 3),
        )) **
    2
  );
}
export function leap(t: number, id: Outfit) {
  const arc = (start: number, time: number) => {
    const u = clamp((t - start) / time);
    return 4 * u * (1 - u);
  };
  const high = id === "sun",
    quiet = id === "sea";
  const length = quiet ? 0.49 : high ? 0.68 : 0.58;
  const landing = 0.54 + length;
  const air = arc(0.54, length),
    hop = high ? arc(1.49, 0.41) : 0;
  const compress =
    bell((t - 0.37) / 0.135) +
    1.1 * bell((t - landing - 0.075) / 0.115) +
    (high ? 0.64 * bell((t - 1.96) / 0.095) : 0);
  return {
    height: air * (high ? 204 : quiet ? 96 : 155) + hop * 77,
    compress,
    air: air + 0.6 * hop,
  };
}
function parts(img: CanvasImageSource, girl: boolean) {
  const cut = fabric(img, girl ? 1222 : 531);
  const head = cut(
    girl
      ? "M930 0H1520V460L1390 473Q1332 513 1220 510Q1118 510 1053 468L930 457Z"
      : "M238 0H805V458L690 464Q626 514 484 504Q385 500 339 461L238 446Z",
    -292,
    0,
    584,
    531,
    (x, y) =>
      260 -
      0.00113 * x * x -
      0.00095 * (y - 285) ** 2 +
      51 * bell((y - 371) / 108) * bell(x / 165),
    10,
  );
  const torso = cut(
    girl
      ? "M1087 494Q1222 528 1357 490L1388 607Q1446 694 1400 757Q1292 797 1222 773Q1157 797 1036 751Q1008 700 1055 611Z"
      : "M396 496Q524 517 659 489Q669 543 702 608Q744 710 701 752Q574 786 523 765Q468 786 351 751Q324 706 358 603Z",
    -210,
    440,
    420,
    360,
    (x, y) => 78 - 0.0015 * x * x - 0.00065 * (y - 657) ** 2,
  );
  const arms = [-1, 1].map((d) =>
    cut(
      girl
        ? d < 0
          ? "M929 571L1031 495Q1060 465 1117 491Q1111 553 1059 612L1000 675H928Z"
          : "M1344 493Q1389 467 1415 503L1518 581V678H1440L1386 611Q1351 572 1344 493Z"
        : d < 0
          ? "M255 574L348 493Q381 465 417 489L360 603L321 650H255Z"
          : "M634 492Q670 458 705 482L803 561V670H737L699 605Z",
      d < 0 ? -293 : 78,
      449,
      215,
      236,
      (x, y) => 80 + 0.09 * (y - 475) - 0.002 * (x - d * 194) ** 2,
      10,
    ),
  );
  const feet = [-1, 1].map((d) =>
    cut(
      girl
        ? d < 0
          ? "M1053 734L1209 755L1194 883H1040Z"
          : "M1238 750L1392 731L1402 883H1249Z"
        : d < 0
          ? "M353 733H513L501 884H343Z"
          : "M536 735H698L701 884H547Z",
      d < 0 ? -197 : 0,
      715,
      197,
      171,
      (x, y) => -21 + 0.1 * (y - 719) - 0.003 * (x - d * 93) ** 2,
      10,
    ),
  );
  // 袖口根部沿肩关节收圆，使抬手时织物边缘自然衔接。
  for (const [i, arm] of arms.entries()) {
    for (let j = 0; j < arm.data.length; j += 4) {
      const u = ((j / 4) % arm.pitch) + (i ? 78 : -293);
      const v = Math.floor(j / (4 * arm.pitch)) + 449;
      const r = Math.hypot((Math.abs(u) - 162) * 0.91, v - 538);
      if (v < 553 && Math.abs(u) < 200) arm.data[j + 3] *= ease((76 - r) / 27);
    }
  }
  const textures = girl
    ? undefined
    : { berry: torso.data, sea: weave(torso, "sea"), sun: weave(torso, "sun") };
  return { head, torso, arms, feet, textures };
}
function blinkTexture(head: Surface, girl: boolean, amount: number) {
  if (amount < 0.001) return head.data;
  const pixels = head.data.slice();
  const eyes = girl
    ? [
        [1154 - 1222, 278, 36, 36],
        [1329 - 1222, 277, 34, 36],
      ]
    : [
        [393 - 531, 239, 24, 36],
        [548 - 531, 257, 44, 41],
      ];
  for (const [cx, cy, w, h] of eyes) {
    for (let dx = -w; dx <= w; dx++) {
      const r = Math.sqrt(1 - (dx / w) ** 2);
      const top = cy - r * h,
        base = cy + r * h;
      const end = top + (base - top) * amount * 0.62;
      for (let y = Math.floor(top); y <= base; y++) {
        if (y > end && y < base - (base - top) * amount * 0.38) continue;
        const i = 4 * (y * head.pitch + 292 + cx + dx);
        const shade =
          1 -
          0.38 * bell((y - end) / 2.8) * r * amount -
          0.09 * bell((y - end) / 8) * r;
        const grain = Math.sin(dx * 77.8 + y * 14.5) * 3;
        pixels[i] = 249 * shade + grain;
        pixels[i + 1] = (180 + 17 * r) * shade + grain;
        pixels[i + 2] = (73 + 26 * r) * shade + grain;
      }
    }
  }
  return pixels;
}
export class Plush {
  private models = new Map<boolean, ReturnType<typeof parts>>();
  private buffer?: HTMLCanvasElement;
  constructor(private sheet: CanvasImageSource) {}
  draw(c: Ink, girl: boolean, p: BodyPose) {
    const id = girl ? "berry" : p.outfit,
      fast = id === "sun",
      calm = id === "sea";
    if (!this.models.has(girl)) this.models.set(girl, parts(this.sheet, girl));
    const model = this.models.get(girl)!;
    const matrix = c.getTransform();
    const width = Math.max(
      224,
      Math.min(
        864,
        Math.ceil((Math.hypot(matrix.a, matrix.b) * 304) / 32) * 32,
      ),
    );
    if (!this.buffer || this.buffer.width !== width)
      this.buffer = layer(this.sheet, width, width);
    const output = this.buffer.getContext("2d")!,
      frame = output.createImageData(width, width);
    const scale = width / 980;
    const mesh = new StageMesh(
      width,
      width,
      frame.data,
      scale,
      width / 2,
      58 * scale,
    );
    const t = p.seconds,
      k = p.clock,
      eff = p.effort;
    const waving = p.motion === "wave",
      work = p.motion === "code",
      read = p.motion === "read";
    const jump =
      p.motion === "jump" ? leap(t, id) : { air: 0, height: 0, compress: 0 };
    jump.air *= eff;
    jump.compress *= eff;
    const presence = p.still ? 0 : 1;
    const speed = fast ? 1.21 : calm ? 0.78 : 1;
    const wave = waving
      ? ease((t - 0.12) / 0.49) * ease((2.44 - t) / 0.57) * eff
      : 0;
    const waveBeat = sin((t - 0.55) * (fast ? 13 : calm ? 5.4 : 8.8));
    const weightShift =
      wave * (fast ? -29 : calm ? -12 : -22) +
      presence * 7 * sin(k * 1.91 * speed);
    const typing = work ? eff * (1 - 0.85 * bell((t - 2.84) / 0.32)) : 0;
    const focus = work || read ? eff : 0;
    const attention =
      focus * sin(t * (read ? 3.5 : 2.7)) + (1 - focus) * sin(k * 1.49 * speed);
    const nod = waving ? 0.084 * bell((t - 0.46) / 0.16) * eff : 0;
    const pitch =
      nod +
      focus * (0.126 + 0.032 * cos(t * 3.2)) +
      0.073 * jump.compress -
      0.12 * jump.air +
      presence * 0.02 * sin(k * 2.31);
    const yaw = presence * (0.079 * attention + 0.073 * p.gaze) - wave * 0.094;
    const turn =
      p.roll * 0.73 +
      wave * (-0.084 + 0.026 * waveBeat) +
      0.019 * typing * sin(t * 13);
    const dip = jump.compress * 44;
    const hipY = p.lift * 3.5 + dip * 0.77;
    const headY =
      p.neck * 3.25 +
      dip +
      focus * 6 +
      typing * 3.5 * sin(t * 14) +
      8 * jump.air +
      9;
    const trunk = pivot(
      0,
      690,
      10,
      yaw * 0.37,
      0.018 * focus,
      p.hip,
      weightShift,
      hipY,
    );
    const head = pivot(0, 387, 75, yaw, pitch, turn, weightShift, headY);
    const breath = presence * 4 * sin(k * 2.41 * speed);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1,
        l = p.legs[i];
      const foot = pivot(
        side * 92,
        802,
        0,
        0,
        0.09 * jump.air,
        l.angle + side * 0.22 * jump.air,
        l.dx * 3.5 - side * 12 * jump.air,
        l.dy * 3.5 - 14 * jump.air,
      );
      mesh.draw(
        model.feet[i],
        (x, y, z) => {
          const [fx, fy, fz] = foot(x, y, z),
            bend = ease((842 - y) / 105);
          return [
            fx + (weightShift + side * dip * 0.28) * bend,
            fy + hipY * bend,
            fz + dip * bend,
          ];
        },
        (_, y) => 1 - 0.14 * ease((800 - y) / 52),
      );
    }
    mesh.draw(
      model.torso,
      (x, y, z) =>
        trunk(
          x * (1 + 0.096 * ease((640 - y) / 93)),
          y + breath * ease((785 - y) / 180) - 62 * ease((593 - y) / 95),
          z,
        ),
      (x, y) =>
        1 - 0.12 * bell((y - 510 - headY + hipY) / 57) + x * yaw * 0.0007,
      model.textures?.[id],
    );
    mesh.draw(
      model.head,
      (x, y, z) => {
        const eye =
          bell((y - (girl ? 278 : 252)) / 42) *
          (bell((x - (girl ? -68 : -138)) / 34) +
            bell((x - (girl ? 107 : 17)) / 34));
        const [hx, hy, hz] = head(
            x + eye * (p.gaze * 7 + attention * 4),
            y + eye * focus * 7,
            z,
          ),
          tip = ease((162 - y) / 117);
        // 帽边和橘子稍迟于颈部回正。
        return [
          hx + tip * (wave * 5 * cos(t * 8.8) + presence * 2 * sin(k * 2)),
          hy + tip * (jump.air * 6 + dip * 0.1),
          hz,
        ];
      },
      (x, y) => 1 + yaw * x * 0.001 + 0.024 * focus * bell((y - 423) / 75),
      blinkTexture(model.head, girl, p.blink),
    );
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1,
        l = p.legs[i],
        arm = model.arms[i];
      const raised = side === 1 ? wave : 0;
      const hit = typing * keyDown(t, id, side);
      const fromRest = Math.atan2(-l.handX, l.handY) + side * 0.66;
      const relaxed =
        Math.atan2(
          -side * (27 + 2.3 * sin(k * 1.64 - 0.4)),
          31 + 2 * sin(k * (girl ? 2.41 : 2.13)) - p.lift,
        ) +
        side * 0.66;
      const roll = waving
        ? relaxed * (1 - eff) -
          raised * (1.59 + waveBeat * (calm ? 0.15 : 0.28)) +
          0.075 * side * wave
        : p.motion === "jump"
          ? relaxed * (1 - eff) +
            side * (-0.79 * jump.air + 0.18 * jump.compress)
          : work || read
            ? relaxed * (1 - eff) + side * (0.52 * focus - 0.14 * hit)
            : fromRest;
      const elbow = raised * (0.32 + 0.14 * cos(t * 9));
      const shoulder = pivot(
        side * 137,
        519,
        68,
        0,
        0,
        roll,
        weightShift - side * (13 - 16 * raised + 10 * jump.air),
        hipY + 7 * raised + 15 * hit + focus * 12,
      );
      mesh.draw(
        arm,
        (x, y, z) => {
          const bend = ease((y - 517) / 96);
          const [ax, ay, az] = shoulder(x, y, z);
          return [
            ax - side * bend * (elbow * 46 + focus * 36),
            ay - bend * (elbow * 50 + focus * 7),
            az -
              54 * (1 - ease((y - 480) / 57)) +
              bend * (raised * 283 + focus * 106 + jump.air * 176),
          ];
        },
        (_, y) => 1 - 0.05 * ease((555 - y) / 59) + 0.035 * raised,
      );
    }
    output.putImageData(frame, 0, 0);
    const dim = 256;
    c.drawImage(this.buffer, 0, 236 - (926 * dim) / 980, dim, dim);
  }
}
