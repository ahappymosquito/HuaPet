// 以可复现的指针时序、布局和离屏像素验证提起、菜单、手势、小游戏和跨跳。
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createCanvas, loadImage, Path2D } from "@napi-rs/canvas";
import { DragTrail, PetGesture } from "../apps/desktop/gesture";
import { Body, windowFor, limits } from "../apps/desktop/physics";
import {
  Playground,
  beatMs,
  arc,
  bodyPart,
  controlAt,
  mouth,
  HoverTrail,
  type Layout,
} from "../apps/desktop/playground";
import { drawPlay } from "../apps/desktop/play-art";
import { playPose, courseDuration } from "../apps/desktop/play-poses";
import { command } from "../apps/desktop/model";
const layout: Layout = {
  foot: { x: 170, y: 334 },
  width: 340,
  size: 160,
  builtIn: true,
};
const gameAt = (mode: Parameters<Playground["open"]>[0]) => {
  const g = new Playground();
  g.open(mode, 1000);
  return g;
};
test("第一版悬挂中肩、髋和腿按顺序摆动，松手后复位", () => {
  const body = new Body(
    { x: 500, y: 400 },
    { x: 0, y: 0, width: 1600, height: 920 },
    160,
  );
  body.grab({ ...body.point });
  body.tick(1 / 60, { x: 590, y: 390 });
  const { angle, hip, knee } = body.swing;
  assert.ok(angle > hip && hip > knee && knee > 0);
  body.release(false);
  assert.deepEqual(body.swing, { angle: 0, hip: 0, knee: 0 });
});
test("长按只提起本体一次，取消、失去捕获或松手不会再触发点击", () => {
  const event = {
    pointerId: 2,
    button: 0,
    isPrimary: true,
    screenX: 10,
    screenY: 16,
  };
  for (const target of ["actor", "badge", "codex", "invite"] as const) {
    const g = new PetGesture();
    assert.ok(g.press(event, target));
    assert.equal(g.lift(), target === "actor");
    assert.equal(g.lift(), false);
    assert.equal(
      g.finish(event)?.click,
      target === "actor" ? undefined : target,
    );
    assert.equal(g.finish(event, true), undefined);
  }
});
test("短拖、慢放、长拖再甩、停顿、抖动和减速按松手前的轨迹区分", () => {
  const cases: [number[][], boolean][] = [
    [
      [
        [0, 0],
        [70, 10],
        [220, 57],
        [700, 80],
      ],
      false,
    ],
    [
      [
        [0, 0],
        [40, 24],
        [100, 60],
      ],
      true,
    ],
    [
      [
        [0, 0],
        [500, 0],
        [540, 24],
        [600, 60],
      ],
      false,
    ],
    [
      [
        [0, 0],
        [500, 0],
        [540, 48],
        [600, 120],
      ],
      true,
    ],
    [
      [
        [0, 0],
        [40, 48],
        [100, 120],
        [200, 120],
      ],
      false,
    ],
    [
      [
        [0, 0],
        [30, 65],
        [65, -32],
        [100, 86],
      ],
      false,
    ],
    [
      [
        [0, 0],
        [8, 30],
      ],
      false,
    ],
    [
      [
        [0, 0],
        [15, 100],
        [45, 117],
        [80, 120],
      ],
      false,
    ],
    [
      [
        [0, 0],
        [24, 9],
        [41, -7],
        [55, 4],
      ],
      false,
    ],
    [
      [
        [0, 0],
        [32, -60],
        [92, -138],
      ],
      true,
    ],
  ];
  for (const size of [80, 144, 208, 240])
    for (const [path, expected] of cases) {
      const trail = new DragTrail();
      trail.reset({ x: 0, y: 0 }, 0);
      for (const [ms, x] of path) trail.add({ x, y: 0 }, ms);
      const v = trail.release(path.at(-1)![0], size);
      assert.equal(!!v, expected, JSON.stringify(path));
      if (v) assert.equal(Math.sign(v.x), Math.sign(path.at(-1)![1]));
    }
});
test("不同尺寸和刷新率下，明确快甩恰好三次逐渐变低的回弹，最终停稳", () => {
  const area = { x: 0, y: 0, width: 1600, height: 930 };
  for (const hz of [30, 60, 120, 240])
    for (const size of [80, 160, 240])
      for (const y of [-1080, 0, 1240]) {
        const b = new Body({ x: 600, y: 568 }, area, size);
        b.grab(b.point);
        b.release(true, { x: -1200, y });
        const peaks = [0, 0, 0];
        let count = 0;
        for (let i = 0; i < hz * 5; i++) {
          b.tick(1 / hz);
          count = Math.max(count, b.rebounds);
          if (b.rebounds)
            peaks[b.rebounds - 1] = Math.max(
              peaks[b.rebounds - 1],
              926 - b.point.y,
            );
        }
        assert.equal(count, 3);
        assert.ok(
          peaks[0] > peaks[1] && peaks[1] > peaks[2] && peaks[2] > 0,
          JSON.stringify(peaks),
        );
        assert.equal(b.phase, "still");
        assert.equal(b.point.y, 926);
      }
});
test("边角和跨屏任意落点的菜单可点、不重叠、不越界，减少动态保留信箱和更多", () => {
  const area = { x: -1380, y: -108, width: 1380, height: 942 };
  for (const size of [80, 116, 144, 160, 208, 240]) {
    const b = limits(area, size);
    for (const x of [b.left, b.left + 47, -700, b.right - 74, b.right])
      for (let y = b.top; y <= b.bottom + 19; y += 19) {
        const { width, foot } = windowFor(
          { x, y: Math.min(b.bottom, y) },
          area,
          size,
        );
        const items = arc({ width, foot, size });
        assert.equal(items.length, 5);
        for (const item of items) {
          assert.ok(
            Math.min(item.x, item.y, width - item.x, width - item.y) >= 29.99,
          );
          assert.equal(controlAt(items, item), item);
          for (const other of items)
            if (other !== item)
              assert.ok(Math.hypot(item.x - other.x, item.y - other.y) > 51);
        }
      }
  }
  const g = gameAt("wheel");
  assert.deepEqual(
    g.controls({ ...layout, reduced: true }, 1600).map((b) => b.id),
    ["mailbox", "menu"],
  );
  assert.deepEqual(
    g.controls(layout, 1600, true).map((b) => b.id),
    ["photo", "mailbox", "menu"],
  );
  g.choose("games", 1600);
  assert.deepEqual(
    g.controls(layout, 1900).map((b) => b.id),
    ["rps", "bubbles", "fish", "drum", "course"],
  );
  g.tick(11000, layout, layout.foot);
  assert.equal(g.mode, undefined);
  for (const op of ["home", "mailbox", "photo", "album"])
    assert.ok(command.safeParse({ op }).success);
  assert.ok(!command.safeParse({ op: "footstep", direction: 0 }).success);
});
test("头顶往返、画圈、单向划过互不混淆，脚和爪子只在局部命中", () => {
  const trail = new HoverTrail();
  const result = [-26, 0, 26, 0, -26, 0, 26].map((x, i) =>
    trail.sample(layout, { x: 170 + x, y: 215 }, i * 55),
  );
  assert.ok(result.includes("blink"));
  assert.ok(result.includes("rub"));
  trail.clear();
  const circle = Array.from({ length: 24 }, (_, i) =>
    trail.sample(
      layout,
      {
        x: 100 + 26 * Math.cos((i * Math.PI) / 11),
        y: 243 + 26 * Math.sin((i * Math.PI) / 11),
      },
      i * 22,
    ),
  );
  assert.ok(circle.includes("fly"));
  assert.ok(!circle.includes("rub"));
  trail.clear();
  for (let x = 128; x < 215; x += 5)
    assert.equal(trail.sample(layout, { x, y: 218 }, x * 5), undefined);
  assert.equal(bodyPart(layout, { x: 156, y: 324 }), "left");
  assert.equal(bodyPart(layout, { x: 190, y: 324 }), "right");
  assert.equal(bodyPart(layout, { x: 204, y: 283 }), "rps");
  assert.equal(bodyPart(layout, mouth(layout)), undefined);
  const fly = gameAt("fly"),
    at = { x: 100, y: 219 };
  fly.tick(1090, layout, at);
  fly.tick(1600, layout, at);
  assert.equal(fly.motion, "catch");
  assert.ok(fly.actorOffset(layout, -1, 1850).y < layout.foot.y);
  fly.tick(1980, layout, { x: -1, y: 0 });
  assert.equal(fly.mode, undefined);
});
test("喂食、浮标时机、连续三颗泡泡和超时捡食", () => {
  const food = gameAt("feed");
  food.bite(1300, mouth(layout), layout);
  assert.equal(food.motion, "munch");
  assert.equal(food.prize, "heart");
  const miss = gameAt("feed");
  miss.bite(1300, layout.foot, layout);
  assert.match(miss.message, /捡/);
  const auto = gameAt("feed");
  auto.tick(7200, layout, layout.foot);
  assert.equal(auto.motion, "munch");
  for (const [now, prize] of [
    [1400, "leaf"],
    [2600, "catch"],
    [3150, "catch"],
    [3540, "leaf"],
  ] as const) {
    const g = gameAt("fish");
    g.choose("float", now);
    assert.equal(g.prize, prize);
  }
  const g = gameAt("bubbles");
  g.choose("bubble", 1200);
  assert.equal(g.controls(layout, 1300).length, 3);
  g.choose("bubble", 4000);
  assert.equal(g.count, 1);
  g.choose("bubble", 4190);
  g.choose("bubble", 4390);
  assert.equal(g.prize, "heart");
});
test("猜拳三种结果各有动作，鼓面示范后只认三拍，失拍不奖励吉他", () => {
  for (const [random, m] of [
    [0, "wave"],
    [0.4, "spin"],
    [0.8, "peek"],
  ] as const) {
    const g = gameAt("rps");
    g.choose("rock", 1200, () => random);
    assert.equal(g.motion, m);
    assert.equal(g.pair?.length, 2);
  }
  for (const dt of [beatMs, 240, 810]) {
    const g = gameAt("drum");
    g.choose("beat", 1200);
    for (let i = 1; i <= 3; i++) {
      const t = 1200 + beatMs * i;
      assert.ok(g.beatPulse(t));
      g.choose("beat", t);
    }
    assert.equal(g.count, 0);
    for (let i = 0; i < 3 && g.mode === "drum"; i++)
      g.choose("beat", 1200 + 4 * beatMs + i * dt);
    assert.equal(g.motion, dt === beatMs ? "guitar" : "wave");
  }
});
test("生产图集离屏绘制悬挂、收手、眨眼、三跳和兔子，所有菜单命中点都有像素", async () => {
  Object.assign(globalThis, { Path2D });
  const sheet = await loadImage("apps/desktop/art/play.webp");
  assert.deepEqual([sheet.width, sheet.height], [1080, 2520]);
  const canvas = createCanvas(340, 340),
    ctx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
  const frames = new Set<string>();
  for (const [kind, ts] of [
    ["held", [65, 760, 1080]],
    ["air", [140]],
    ["land", [180]],
    ["course", [1420, 3020, 4750, 6850, courseDuration - 1]],
    ["rub", [660]],
  ] as const) {
    for (const ms of ts) {
      ctx.clearRect(0, 0, 340, 340);
      const head = playPose(
        ctx,
        sheet as unknown as HTMLImageElement,
        kind,
        layout.foot,
        160,
        340,
        ms,
        {
          foot: layout.foot,
          tilt: 0,
          squash: 0,
          stride: 0,
          asleep: false,
          phase: "still",
          facing: 1,
        },
      );
      assert.ok(head.top > 0 && head.top < 235);
      frames.add(canvas.toBuffer("image/png").toString("base64"));
    }
  }
  assert.equal(frames.size, 11);
  for (const mode of [
    "wheel",
    "rps",
    "games",
    "fish",
    "bubbles",
    "feed",
    "drum",
  ] as const) {
    const g = gameAt(mode),
      items = g.controls(layout, 1800);
    ctx.clearRect(0, 0, 340, 340);
    drawPlay(ctx, layout, g, items, layout.foot, 1800, false);
    for (const b of items) {
      assert.equal(controlAt(items, b), b);
      const pixels = ctx.getImageData(
        b.x - b.r,
        b.y - b.r,
        2 * b.r,
        2 * b.r,
      ).data;
      assert.ok(
        pixels.some((a, i) => i % 4 === 3 && a > 60),
        mode,
      );
    }
  }
});
