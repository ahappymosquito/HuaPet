// 将棉布明暗与印花分开，蓝格和柠檬两套配色沿原裤脚、褶皱和腰线排布。
import { clamp, type Surface } from "./mesh";
import type { Outfit } from "./artwork";
export function weave(source: Surface, id: Outfit) {
  if (id === "berry") return source.data;
  const { pitch, data } = source,
    cloth = data.slice();
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const x = ((i / 4) % pitch) - 210,
      y = Math.floor(i / (4 * pitch)) + 440;
    if (y < 624 - 0.00032 * x * x) continue;
    const u = x * (1 + 0.000003 * x * x) + 3 * Math.sin(y * 0.066 + x * 0.04);
    const v = y - 622 + x * x * 0.00032 + 3 * Math.sin(x * 0.056 + y * 0.032);
    // 草莓红和叶绿的色差很大，去掉花色后用周围布料的亮度复原纱线。
    const saturation = clamp((data[i] - data[i + 1] - 32) / 64);
    const leaf =
      clamp((data[i + 1] - data[i + 2] - 20) / 24) *
      clamp((200 - data[i]) / 65);
    const stained = Math.max(saturation, leaf);
    const clean = (data[i] * 0.53 + data[i + 1] * 0.47) / 218;
    const base =
      0.985 -
      0.1 * (x / 200) ** 2 -
      0.15 * clamp((v - 85) / 56) +
      Math.sin(i * 8.239) * 0.026;
    const shade = Math.min(1.13, clean + (base - clean) * stained);
    let r = 243,
      g = 247,
      b = 229;
    if (id === "sea") {
      const vertical = Math.cos((u * Math.PI) / 29),
        horizontal = Math.sin((v * Math.PI) / 29);
      const ink =
        0.5 * clamp(0.5 + vertical * 8) + 0.5 * clamp(0.5 + horizontal * 8);
      const fine =
        Math.abs(vertical) < 0.12 || Math.abs(horizontal) < 0.12 ? 14 : 0;
      r = 227 - 148 * ink - fine;
      g = 239 - 95 * ink - fine;
      b = 244 - 53 * ink - fine;
    } else {
      r = 183;
      g = 225;
      b = 190;
      const row = Math.floor((v + 3) / 78);
      const a = u - 41 * row;
      const dx = a - 94 * Math.round(a / 94),
        dy = v - 35 - 78 * row;
      const sign = Math.cos(row * 13 + Math.round(a / 94) * 3) > 0 ? 1 : -1;
      const h = dx * 0.83 + dy * sign * 0.55,
        k = dy * 0.83 - dx * sign * 0.55;
      const radius = Math.hypot(h / 27, k / 19);
      if (radius < 1) {
        r = 255;
        g = 185 + 40 * (1 - radius);
        b = 36 + 48 * (1 - radius);
      }
      if (((h - 15) / 12) ** 2 + ((k + 19 + 0.36 * (h - 15)) / 6) ** 2 < 1) {
        r = 53;
        g = 123;
        b = 73;
      }
      if (((h + 7) / 8) ** 2 + ((k + 9) / 2.5) ** 2 < 1) {
        r = 255;
        g = 239;
        b = 166;
      }
    }
    cloth[i] = shade * r;
    cloth[i + 1] = shade * g;
    cloth[i + 2] = shade * b;
  }
  return cloth;
}
