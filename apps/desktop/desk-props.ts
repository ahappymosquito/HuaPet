// 桌面特写的实体键盘和纸页。键帽由手腕的同一条按键曲线驱动。
import type { Ink } from "../../packages/animals";
import type { Outfit } from "./artwork";
import { keyDown } from "./plush";
export function deskProp(c: Ink, t: number, id: Outfit, typing: boolean) {
  const fill = (y: number, h: number, ...colors: string[]) => {
    const grad = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((col, i) => grad.addColorStop(i / (colors.length - 1), col));
    return grad;
  };
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string | CanvasGradient,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  c.save();
  c.translate(128, 0);
  if (typing) {
    c.translate(0, -22);
    box(-76, 225, 152, 32, 6, fill(225, 32, "#835738", "#ac7244", "#71472c"));
    box(-76, 233, 152, 1, 0, "#ddae74");
    box(-80, 215, 160, 20, 6, fill(215, 20, "#7c6d60", "#433c38", "#9c8870"));
    box(-80, 212, 160, 18, 5, fill(212, 18, "#fff5dd", "#c9baa4", "#f9ecdb"));
    for (let row = 0; row < 3; row++) {
      const width = 11.6 + row * 0.28;
      for (let key = 0; key < 12; key++) {
        if (row === 2 && key > 3 && key < 8) continue;
        const x = (key - 6) * width,
          y = 207 + row * 6;
        const w = (key === 3 && row === 2 ? width * 5 : width) - 0.78;
        const down =
          key === (key < 6 ? 2 : 9) && row === 1
            ? keyDown(t, id, key < 6 ? -1 : 1) * 2.9
            : 0;
        box(x, y + 2, w, 6, 1.4, "#8f7a61");
        box(x, y + down, w, 6, 1.3, fill(y, 6, "#fffbed", "#dacdb9"));
        box(
          x + 0.2,
          y + down,
          w - 0.4,
          4,
          1.1,
          key === 0 && row === 0
            ? "#dc8656"
            : key === 11 && row === 1
              ? "#97b5ad"
              : "#fffbec",
        );
        if (w < 20) box(x + 3.8, y + down + 1.45, 2.8, 0.85, 0.3, "#948778");
      }
    }
  } else {
    c.translate(0, 204 + 1.4 * Math.sin(2.4 * t));
    c.rotate(0.035 * Math.sin(2 * t));
    for (const d of [-1, 1]) {
      c.save();
      c.scale(d, 1);
      for (let z = 3; z >= 0; z--) {
        c.beginPath();
        c.moveTo(0, -19 + z);
        c.bezierCurveTo(12, -28 + z, 47, -27 + z, 61, -30 + z);
        c.lineTo(58, 22 + z);
        c.bezierCurveTo(29, 26 + z, 13, 22 + z, 0, 29 + z);
        c.closePath();
        c.fillStyle =
          z === 3
            ? "#665341"
            : z === 2
              ? "#966d51"
              : z === 1
                ? "#d3bb9b"
                : fill(-27, 58, "#d8ae78", "#875838", "#664028");
        c.fill();
      }
      c.beginPath();
      c.moveTo(1, -18);
      c.quadraticCurveTo(12, -27, 59, -30);
      c.lineTo(58, -35);
      c.quadraticCurveTo(18, -34, 1, -20);
      c.fillStyle = "#fff5d9";
      c.fill();
      box(3, -18, 1, 42, 0.3, "#efd9af80");
      c.restore();
    }
    const progress = Math.max(0, Math.min(1, ((t % 2.8) - 0.9) / 1.3)),
      angle = Math.PI * progress;
    c.beginPath();
    c.moveTo(0, -19);
    c.quadraticCurveTo(
      19 * Math.cos(angle),
      -30 - 35 * Math.sin(angle),
      57 * Math.cos(angle),
      -34 - 40 * Math.sin(angle),
    );
    c.lineTo(55 * Math.cos(angle), -30 - 32 * Math.sin(angle));
    c.quadraticCurveTo(
      20 * Math.cos(angle),
      -24 - 27 * Math.sin(angle),
      0,
      -18,
    );
    c.fillStyle = fill(-66, 45, "#fff7e2", "#efddbf", "#fff8dd");
    c.fill();
    box(-1, -18, 2, 47, 0.8, "#523625");
  }
  c.restore();
}
