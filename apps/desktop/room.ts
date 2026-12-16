// 暖色卧室只用于小窝和演示画布，桌面透明舞台不绘制背景。
import { pen, type Ink } from "../../packages/animals";
export function room(c: Ink, w: number, h: number, wide = false) {
  const { path, oval, fade, group } = pen(c);
  c.save();
  c.scale(w / 520, h / 520);
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    color: string | CanvasGradient,
    r = 0,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const beam = (x: number, w: number, colors: string[]) => {
    const g = c.createLinearGradient(x, 0, x + w, 0);
    colors.forEach((color, i) =>
      g.addColorStop(i / (colors.length - 1), color),
    );
    return g;
  };
  rect(
    0,
    0,
    520,
    520,
    beam(0, 520, ["#fff8da", "#ffe7cb", "#efcbb1", "#dbac93"]),
  );
  rect(0, 394, 520, 126, fade(394, 520, "#d59a6e", "#fac492", "#f8c68e"));
  for (let i = 0; i < 7; i++)
    path("M" + 100 * i + " 394l" + (51 * i - 86) + " 126", "", 1, "#924c2926");
  for (let i = 0; i < 3; i++) rect(0, 420 + i * i * 20, 520, 1, "#9b512624");
  rect(0, 376, 520, 19, fade(376, 395, "#ffe4be", "#daac89", "#ad6a4599"));
  rect(0, 0, 122, 372, "#fff9da");
  rect(0, 115, 122, 8, "#f2d9bc");
  rect(44, 0, 6, 370, "#efd8bc");
  for (let i = 0; i < 5; i++) {
    group(72 + i * 21, 0, 0, () => {
      const dx = (i - 2) * 11;
      path(
        "M0 0H33Q17 164 " +
          (dx + 30) +
          " 367Q" +
          (dx + 12) +
          " 390 " +
          (dx - 12) +
          " 368Q12 156 0 0",
        beam(-11, 47, [
          "#ddb391db",
          "#fce2c3",
          "#fff2db",
          "#edc8b0",
          "#b4785e99",
        ]),
        0,
      );
    });
  }
  // 木床、奶油色枕头与柔软的被沿。
  rect(403, 213, 150, 206, fade(213, 419, "#e4ab7d", "#a35935"), 24);
  rect(417, 338, 28, 89, "#a26448", 6);
  rect(390, 350, 170, 53, fade(350, 403, "#a36545", "#d48e56", "#a65b37"), 12);
  rect(407, 243, 123, 61, fade(243, 304, "#fff9eb", "#f8d7b9", "#d69e80"), 23);
  path(
    "M370 351Q366 272 420 277L541 283V388Q497 396 480 377Q437 393 417 372Q361 378 370 351",
    fade(274, 390, "#fffaf0", "#fce2c8", "#edc1a3", "#c7886c"),
    0,
  );
  for (let i = 0; i < 4; i++)
    group(405 + i * 34, 289, 0, () =>
      path(
        "M0 0Q-18 22 -10 65Q-7 80 4 85Q-8 62 1 43Q-14 30 0 0",
        beam(-15, 20, ["#c27d5d16", "#af674831", "#fffbe993"]),
        0,
      ),
    );
  path("M-10 360L246 520H360L20 339Z", "#fff7cf75", 0);
  path("M0 415L139 520H188L0 388Z", "#fffee776", 0);
  oval(wide ? 385 : 262, 458, wide ? 107 : 178, 33, "#a4614140");
  oval(
    wide ? 385 : 262,
    452,
    wide ? 109 : 177,
    34,
    fade(421, 483, "#f5d4b8", "#fff0d9", "#f8d1a8"),
  );
  oval(wide ? 385 : 262, 452, wide ? 100 : 166, 29, "", 1.2, "#da9e7e95");
  rect(
    0,
    0,
    520,
    520,
    wide
      ? beam(0, 395, ["#fff8e9", "#ffefdeb9", "#fff3d309"])
      : fade(0, 520, "#fff8e5a8", "#fff3d719", "#fff1dc14"),
  );
  c.restore();
}
