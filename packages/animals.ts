// 花伴的原创角色骨架与着色。以 256 单位为一身长，所有关节均由连续相位驱动。
export type Pose =
  | "rest"
  | "embrace"
  | "kiss"
  | "receive"
  | "blink"
  | "happy"
  | "sleep"
  | "wave"
  | "run"
  | "sniff"
  | "stretch"
  | "carry"
  | "air"
  | "land"
  | "read"
  | "play"
  | "eat"
  | "type"
  | "listen";
export type Ink = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const outlines = new Map<string, Path2D>();
export function pen(c: Ink, outline = "#633731") {
  function paint(fill: Paint, weight: number, line: string) {
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (weight) {
      c.strokeStyle = line;
      c.lineWidth = weight;
      c.stroke();
    }
  }
  const path = (d: string, fill: Paint, w = 4, line = outline) => {
    let p = outlines.get(d);
    if (!p) {
      p = new Path2D(d);
      if (outlines.size >= 256) outlines.delete(outlines.keys().next().value!);
      outlines.set(d, p);
    }
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (w) {
      c.strokeStyle = line;
      c.lineWidth = w;
      c.stroke(p);
    }
  };
  const oval = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: Paint,
    b = 0,
    line = outline,
  ) => {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    paint(fill, b, line);
  };
  const fade = (top: number, bottom: number, ...colors: string[]) => {
    const g = c.createLinearGradient(0, top, 0, bottom);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  };
  const group = (
    x: number,
    y: number,
    rot: number,
    fn: () => void,
    sx = 1,
    sy = 1,
  ) => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(sx, sy);
    fn();
    c.restore();
  };
  return { path, oval, fade, group };
}
export function animal(
  c: Ink,
  bun: boolean,
  pose: Pose,
  t: number,
  look = 0,
  effort = 1,
) {
  c.lineCap = c.lineJoin = "round";
  const edge = bun ? "#694a53" : "#5d332a";
  const { path, oval, group, fade } = pen(c, edge);
  const coat = bun ? "#fffaf1" : "#ff9444",
    cream = bun ? "#fffdf9" : "#fff3d5",
    shade = bun ? "#e0c7bb" : "#ce5725",
    primary = bun ? "#73bbd7" : "#32a491",
    deep = bun ? "#346c94" : "#14635f";
  const wave = pose === "wave",
    sleep = pose === "sleep",
    run = pose === "run",
    stretch = pose === "stretch",
    drag = pose === "carry",
    fly = pose === "air",
    impact = pose === "land";
  const smile = pose === "happy" || wave || pose === "embrace";
  const gait = Math.sin(t),
    bounce = Math.cos(t),
    breath = Math.sin(t - 0.55);
  const drop =
    (sleep
      ? 28
      : impact
        ? 18
        : stretch
          ? 17
          : drag
            ? -9
            : run
              ? -6 * Math.abs(gait)
              : 3 * breath) * effort;
  const blink = pose === "blink" || pose === "sniff" || sleep || impact;
  const lean =
    pose === "listen"
      ? 0.23
      : run
        ? 0.13
        : stretch
          ? -0.21
          : smile
            ? gait * 0.12
            : sleep
              ? 0.12
              : 0.035 * breath + look * 0.07;
  const tailAngle =
    (run ? -0.36 : drag ? 0.44 : sleep ? 0.24 : 0) * effort +
    Math.sin(t - 0.9) * (smile ? 0.31 : run ? 0.19 : 0.115);
  // 先绘制蓬松尾巴，尾根先转，尾尖的惯性由第二条曲线给出。
  group(88, 198 + drop * 0.35, tailAngle, () => {
    if (bun) {
      path(
        "M-6 20 C-34 27 -46 8 -38 -4 C-43 -23 -24 -31 -14 -24 C4 -28 13 -16 10 0 Z",
        fade(-22, 23, "#fff", "#efdbcd"),
      );
      path("M-30 -10 Q-25 -18 -18 -15", "", 5, "#fff");
    } else {
      path(
        "M10 22 C-54 49 -96 0 -67 -56 Q-59 -32 -28 -34 C0 -38 19 -9 10 22Z",
        fade(-47, 27, "#ffbe65", coat, shade),
      );
      path(
        "M-67 -56 Q-59 -32 -28 -34 L-43 -18 L-32 -13 L-51 -4 L-44 6 Q-63 5 -68 -3 Q-79 -27 -67 -56Z",
        cream,
        3,
      );
      path("M-41 13 Q-24 27 -11 15", "", 5, "#ffb15f");
    }
  });
  // 两只脚交替离地，抓起时垂在身后。
  for (const d of [-1, 1]) {
    const dx = run ? d * 21 * gait * effort : fly ? 12 * d : 0,
      dy = run
        ? -Math.max(0, d * bounce) * 22
        : drag
          ? -7 + d * 4 * gait
          : fly
            ? -10 + 4 * d
            : 0;
    group(
      127 + d * 27 + dx,
      221 + dy,
      run ? d * 0.32 * bounce : drag ? d * -0.19 : 0,
      () => {
        oval(0, -4, 16, 17, coat, 4);
        oval(2, 4, 19, 11, cream, 4);
        path("M6 9l1 4M13 8l1 3", "", 2.5, bun ? "#dfbab2" : "#d59d72");
      },
    );
  }
  group(0, drop * 0.36, 0, () => {
    path(
      "M73 196 Q74 143 126 142 Q178 143 180 196 C184 236 69 236 73 196Z",
      fade(160, 223, coat, coat, shade),
    );
    oval(127, 194, 34, 28, cream);
    path("M96 190 Q122 203 155 191 L155 177 L96 177Z", "#c5a48355", 0);
    group(163, 170, run ? -0.52 + 0.12 * bounce : 0.18 * gait, () => {
      path("M-9 -4 Q12 -3 44 5 L30 12 L37 24 Q14 23 -9 6Z", primary);
      path("M9 5Q19 7 24 12", "", 3, deep);
    });
    path(
      "M75 153 Q124 168 177 152 Q188 166 173 177 Q122 197 78 176 Q66 169 75 153Z",
      fade(164, 185, primary, deep),
    );
    path("M83 168Q109 182 132 177", "", 3, "#ffffff72");
    group(147, 183, 0.2 * gait, () => {
      path(
        "M0 -12L4 -5L12 -4L6 2L8 11L0 7L-9 11L-7 2L-13 -4L-4 -5Z",
        "#ffd057",
        2.8,
      );
      path("M0 -7L3 -2L-3 3Z", "#fff8cb", 0);
    });
  });
  // 头、耳、面部三层分别相对颈部、颅骨和视线旋转。
  group(128, 155 + drop, lean * effort, () => {
    for (const d of [-1, 1]) {
      const flop = pose === "listen" && d === 1 ? 0.38 : 0;
      group(
        47 * d,
        -69,
        d *
          (0.035 +
            flop +
            (sleep ? 0.4 : 0) +
            Math.sin(t - 0.45 * d) * (run ? 0.23 : 0.084)),
        () => {
          if (!bun) {
            path(
              "M-37 -12 Q-18 -50 17 -63 C30 -69 36 -40 29 8Z",
              fade(-65, -4, "#823c2d", "#ef7530", coat),
            );
            path(
              "M-19 -13 Q-3 -39 17 -46 Q24 -34 18 -5Z",
              "#ffd4b0",
              2.6,
              "#be562c",
            );
            path("M-7 -14 L7 -29 L9 -21 L16 -25 L15 -10Z", cream, 0);
          } else if (d < 0) {
            path(
              "M-23 -10 C-39 -87 20 -87 18 -55 Q19 -33 9 -5Z",
              fade(-78, -5, "white", coat, "#e7d2bd"),
            );
            path("M-12 -10 C-25 -68 12 -78 6 -47 L-2 -8Z", "#ffb4aa", 0);
          } else {
            path(
              "M-33 -14 C-34 -80 47 -76 47 -21 C45 2 22 8 17 -13 L8 -34 L-3 -8Z",
              fade(-61, -5, "white", coat, "#e5c9b9"),
            );
            path("M-21 -21 Q-19 -47 8 -45 L-9 -20Z", "#ffb7af", 0);
            path("M9 -34 Q29 -43 34 -28", "", 3, "#dbbdb4");
          }
        },
        d,
      );
    }
    const head = fade(
      -100,
      10,
      bun ? "#ffffff" : "#ffca6e",
      coat,
      bun ? "#f6e7db" : "#ff8334",
    );
    path(
      "M-81 -43 Q-78 -87 -21 -95 L-28 -103 Q-8 -105 2 -97 Q17 -105 28 -97 L21 -92 Q71 -86 79 -47 Q81 -35 89 -30 L80 -24 L87 -18 Q64 12 1 12 Q-62 12 -89 -18 L-81 -24 L-91 -31 Q-81 -34 -81 -43Z",
      head,
      4.8,
    );
    path(
      "M-80 -18 Q-63 -38 -27 -23 Q-11 -33 0 -28 Q12 -33 28 -23 Q61 -38 78 -18 Q58 9 0 9 Q-55 9 -80 -18Z",
      cream,
      0,
    );
    path("M-56 -66 Q-44 -77 -28 -79", "", 6, "#ffffff63");
    const dx = look * 6 + (run ? 8 : 3);
    group(dx, pose === "read" ? 6 : 0, 0, () => {
      for (const d of [-1, 1]) {
        group(
          d * 32,
          -38,
          0,
          () => {
            oval(d * 14, 14, 13, 6.5, "#ff9485a8");
            path("M10 13l2 -3M16 14l2 -3", "", 2.2, "#fff5dca6");
            if (blink || (pose === "kiss" && d > 0))
              path("M-10 0Q-2 9 9 1", "", 4.5);
            else if (smile) path("M-10 3Q-1 -13 9 3", "", 4.5);
            else {
              const height = drag || fly ? 13 : pose === "read" ? 7.5 : 11;
              const ex = look * 3 * d;
              oval(
                ex,
                0,
                9,
                height,
                fade(-9, 11, "#321f2a", "#48252a", "#955232"),
                1.6,
                "#442329",
              );
              oval(ex - 2 * d, -4, 3.2, 3.6, "white");
              oval(ex + 3 * d, 4, 1.7, 1.7, "#ffe5b2");
              path("M-5 -18 Q0 -21 6 -18", "", 3, bun ? "#bc8c88" : "#fff2cf");
            }
          },
          d,
        );
      }
      path("M-6 -26Q0 -30 6 -26Q0 -18 -6 -26", "#49212b", 1.5);
      if (pose === "kiss") path("M-4 -17Q10 -17 3 -13Q10 -8 -4 -9", "", 3.7);
      else if (drag || fly) oval(0, -14, 4.5, 6, "#7d3739", 2.6);
      else if (smile || pose === "eat" || pose === "play") {
        oval(0, -15, 8, 6 + 3 * Math.abs(gait), "#81383c", 2.5);
        oval(0, -12, 5, 3, "#ff9c95");
      } else path("M-12 -18Q-6 -10 0 -20Q6 -10 12 -18", "", 3);
    });
  });
  for (const d of [-1, 1]) {
    if (pose === "embrace" || pose === "receive") {
      const hold = pose === "embrace" ? 1 : Math.min(1, t / 2.6);
      group(128 + d * (39 - 6 * hold), 183 + 4 * bounce, 0, () => {
        const lift = (1 - hold) * 22;
        group(0, 0, d * (hold - 0.5) * 1.32, () => {
          oval(0, 4, 15, 21, coat, 3.5);
          oval(-d * 15 * hold, 18 - lift, 15, 13, cream, 3.6);
        });
      });
      continue;
    }
    const raised = fly || pose === "happy" || (wave && d === 1);
    const a =
      pose === "kiss" && d > 0
        ? 2.45 - 0.24 * gait
        : raised
          ? -d * (2.1 + 0.38 * gait)
          : run
            ? d * gait * 0.97
            : drag
              ? -d * 0.46
              : stretch
                ? -d * 1.04
                : pose === "play"
                  ? -d * (1.05 + 0.54 * gait * d)
                  : pose === "read" || pose === "eat"
                    ? d * 1.22
                    : d * 0.28;
    group(
      127 + 38 * d,
      179 + drop * 0.48 + (pose === "type" ? gait * 6 * d : 0),
      d * 0.28 + (a - d * 0.28) * effort,
      () => {
        path("M-11 1Q-12 -9 0 -10Q12 -9 12 1L14 22Q0 42 -14 22Z", coat, 3.5);
        oval(0, 22, 14, 12, cream, 3.7);
        if (raised) {
          oval(0, 19, 6, 4.2, "#ff9a8c");
          for (const i of [-1, 0, 1])
            oval(i * 6, 26 - Math.abs(i), 2.2, 2.5, "#ff9a8c");
        }
      },
    );
  }
}
