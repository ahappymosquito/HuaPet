// 将原始绒毛和服装纹理投影到关节曲面，按深度遮挡，以双线性采样保留布料细节。
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const bell = (x: number) => Math.exp(-x * x);
type Vertex = {
  x: number;
  y: number;
  z: number;
  u: number;
  v: number;
  light: number;
};
export type Point = [number, number, number];
export type Joint = (x: number, y: number, z: number) => Point;
export function pivot(
  cx: number,
  cy: number,
  cz: number,
  yaw: number,
  nod: number,
  roll: number,
  tx = 0,
  ty = 0,
  tz = 0,
): Joint {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(nod),
    d = Math.sin(nod),
    e = Math.cos(roll),
    f = Math.sin(roll);
  return (x, y, z) => {
    x -= cx;
    y -= cy;
    z -= cz;
    const side = x * a + z * b,
      depth = z * a - x * b,
      down = y * c + depth * d;
    return [
      cx + tx + side * e - down * f,
      cy + ty + side * f + down * e,
      cz + tz + depth * c - y * d,
    ];
  };
}
export type Surface = {
  data: Uint8ClampedArray;
  pitch: number;
  cols: number;
  points: Vertex[];
};
export function layer(img: CanvasImageSource, w: number, h: number) {
  const sheet =
    typeof document === "undefined"
      ? new (
          img.constructor as new (w: number, h: number) => HTMLCanvasElement
        )(w, h)
      : document.createElement("canvas");
  sheet.width = w;
  sheet.height = h;
  return sheet;
}
export function fabric(img: CanvasImageSource, center: number) {
  return (
    mask: string,
    left: number,
    top: number,
    w: number,
    h: number,
    depth: (x: number, y: number) => number,
    step = 13,
  ): Surface => {
    left += center;
    const sheet = layer(img, w, h),
      ctx = sheet.getContext("2d")!;
    ctx.translate(-left, -top);
    ctx.clip(new Path2D(mask));
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 28) data[i] = 0;
    const points: Vertex[] = [],
      cols = Math.ceil(w / step) + 1,
      rows = Math.ceil(h / step) + 1;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const u = (i * (w - 1)) / (cols - 1),
          v = (j * (h - 1)) / (rows - 1),
          x = left + u - center,
          y = top + v;
        points.push({ x, y, z: depth(x, y), u, v, light: 1 });
      }
    return { points, data, pitch: w, cols };
  };
}
export class StageMesh {
  private depth: Float32Array;
  constructor(
    private w: number,
    private h: number,
    private pixels: Uint8ClampedArray,
    private scale: number,
    private x0: number,
    private y0: number,
  ) {
    this.depth = new Float32Array(w * h).fill(-1e5);
  }
  draw(
    surface: Surface,
    move: Joint,
    light: (x: number, y: number, z: number) => number = () => 1,
    texture = surface.data,
  ) {
    const { cols, pitch } = surface;
    const pts = surface.points.map((p) => {
      const [x, y, z] = move(p.x, p.y, p.z);
      return {
        x: this.x0 + x * this.scale,
        y: this.y0 + y * this.scale,
        z,
        u: p.u,
        v: p.v,
        light: light(p.x, p.y, p.z),
      };
    });
    for (let i = 0; i < pts.length - cols; i++) {
      if ((i + 1) % cols === 0) continue;
      const a = pts[i],
        b = pts[i + 1],
        c = pts[i + cols],
        d = pts[i + cols + 1];
      this.triangle(a, b, c, texture, pitch);
      this.triangle(d, c, b, texture, pitch);
    }
  }
  private triangle(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    tex: Uint8ClampedArray,
    stride: number,
  ) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      ex = c.x - a.x,
      ey = c.y - a.y,
      area = dx * ey - ex * dy;
    if (area <= 0.00001) return;
    const xMin = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
      xMax = Math.min(this.w - 1, Math.floor(Math.max(a.x, b.x, c.x)));
    const yMin = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))),
      yMax = Math.min(this.h - 1, Math.floor(Math.max(a.y, b.y, c.y)));
    const dux = ey / area,
      duy = -ex / area,
      dvx = -dy / area,
      dvy = dx / area;
    const buf = this.pixels;
    for (let y = yMin; y <= yMax; y++) {
      let u = (xMin - a.x) * dux + (y - a.y) * duy,
        v = (xMin - a.x) * dvx + (y - a.y) * dvy;
      for (let x = xMin; x <= xMax; x++, u += dux, v += dvx) {
        if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
        const z = a.z + u * (b.z - a.z) + v * (c.z - a.z),
          pixel = y * this.w + x;
        if (z <= this.depth[pixel]) continue;
        const tu = a.u + u * (b.u - a.u) + v * (c.u - a.u),
          tv = a.v + u * (b.v - a.v) + v * (c.v - a.v);
        const ix = tu | 0,
          iy = tv | 0,
          j = (iy * stride + ix) * 4,
          k = j + stride * 4;
        const fx = tu - ix,
          fy = tv - iy,
          aa = (1 - fx) * (1 - fy) * tex[j + 3],
          ab = fx * (1 - fy) * tex[j + 7],
          ac = (1 - fx) * fy * tex[k + 3],
          ad = fx * fy * tex[k + 7];
        const alpha = (aa + ab + ac + ad) / 255;
        if (!(alpha > 0.01)) continue;
        this.depth[pixel] = z;
        const dst = pixel * 4,
          keep = (buf[dst + 3] * (1 - alpha)) / 255;
        const opacity = alpha + keep,
          shine =
            (a.light + u * (b.light - a.light) + v * (c.light - a.light)) /
            (255 * opacity);
        for (let channel = 0; channel < 3; channel++) {
          const q = j + channel,
            r = k + channel;
          buf[dst + channel] =
            (buf[dst + channel] * keep) / opacity +
            shine *
              (aa * tex[q] + ab * tex[q + 4] + ac * tex[r] + ad * tex[r + 4]);
        }
        buf[dst + 3] = opacity * 255;
      }
    }
  }
}
