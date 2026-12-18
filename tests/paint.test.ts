// 离屏验证透明待机、任务短片与预览、图集装扮、访客、提醒、动作连续性和信件。
import { hitTarget, type Hits } from "../apps/desktop/gesture";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { createCanvas, Path2D, loadImage } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { duration } from "../apps/desktop/runtime";
import { paint } from "../apps/desktop/paint";
import { builtin, wishes, responses } from "../packages/protocol";
import { tricks, type Motion } from "../apps/desktop/model";
import {
  outfits,
  currentOutfit,
  skirts,
  type Skirt,
} from "../apps/desktop/artwork";
import { command } from "../apps/desktop/model";
import { hookScenes } from "../apps/desktop/tasks";
import {
  poseFrame,
  drawCompanion,
  dress,
  frameCount,
  columns,
  originalFrames,
  frameSize as cell,
} from "../apps/desktop/companion";
import { costume } from "../scripts/costume";
Object.assign(globalThis, { Path2D });
const atlas = await costume();
dress(atlas as unknown as CanvasImageSource);
test("图集每格都包含完整角色，透明边距不会采到相邻格", () => {
  const ctx = atlas.getContext("2d");
  for (let y = 0; y < atlas.height; y += cell) {
    for (let x = 0; x < atlas.width; x += cell) {
      const { data } = ctx.getImageData(x, y, cell, cell);
      let solid = 0;
      for (let i = 0; i < cell * cell; i++) {
        const a = data[i * 4 + 3];
        if (a > 100) solid++;
        if (
          i < cell ||
          i >= cell * (cell - 1) ||
          i % cell === 0 ||
          i % cell === cell - 1
        )
          assert.equal(a, 0, `${x},${y}`);
      }
      assert.ok(solid > 4600, `${x},${y}`);
    }
  }
});
test("四套服饰的每项表演都有多格姿势，时间轴覆盖整张图集", () => {
  for (const style of [...outfits, "plum"] as const) {
    const used = new Set();
    for (const motion of [
      ...Object.keys({ ...tricks, ...wishes, ...responses }),
      "idle",
      "walk",
      "wake",
      "catch",
      "nuzzle",
      "land",
      "air",
      "held",
    ] as Motion[]) {
      const frames = new Set();
      const len = motion === "idle" ? 4600 : duration(motion);
      for (let ms = 0; ms < len; ms += 16) {
        const f = poseFrame(motion, ms, len, ms, style, ms / 2000, false);
        assert.ok(Number.isInteger(f) && f >= 0 && f < frameCount, motion);
        frames.add(f);
        used.add(f);
      }
      assert.ok(frames.size >= 2, motion);
    }
    assert.equal(used.size, frameCount, style);
  }
});
test("待机和步态各 12 格，挥爪和两组任务动作各 10 格，补帧与原画内容不同", () => {
  const ctx = atlas.getContext("2d");
  const counts = { idle: 12, walk: 12, wave: 10, code: 10, read: 10 };
  for (const [group, style] of ([...outfits, "plum"] as const).entries()) {
    const added = new Set<number>();
    for (const motion of Object.keys(counts) as (keyof typeof counts)[]) {
      const len = motion === "idle" ? 4600 : duration(motion);
      const frames = new Set<number>();
      for (let step = 0; step < 1000; step++) {
        const t = step / 1000;
        if (motion !== "idle" && motion !== "walk" && (t < 0.025 || t >= 0.975))
          continue;
        const f = poseFrame(
          motion,
          t * len,
          len,
          t * len,
          style,
          (t * 84) / 256,
          false,
        );
        frames.add(f);
        if (f >= originalFrames) added.add(f);
      }
      const poses = new Set<string>();
      for (const f of frames) {
        const x = (group * columns + (f % columns)) * cell;
        const y = Math.floor(f / columns) * cell;
        poses.add(
          createHash("sha256")
            .update(ctx.getImageData(x, y, cell, cell).data)
            .digest("hex"),
        );
      }
      assert.equal(poses.size, counts[motion], style + " " + motion);
    }
    assert.equal(added.size, 24);
    assert.equal(
      poseFrame("walk", 720, 720, 720, style, 84 / 256, false),
      poseFrame("walk", 0, 720, 0, style, 0, false),
    );
  }
});
function render(scale = 1) {
  const canvas = createCanvas(320 * scale, 320 * scale);
  const c = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
  c.scale(scale, scale);
  const view: Parameters<typeof paint>[1] = {
    width: 320,
    size: 146,
    pet: builtin("fox"),
    body: {
      phase: "still",
      facing: 1,
      foot: { x: 160, y: 292 },
      tilt: 0,
      squash: 0,
      stride: 0,
      asleep: false,
    },
    ms: 0,
    clock: 0,
    side: 1,
    look: 0,
    reduced: false,
    unread: false,
    hint: "",
    load: () => undefined,
  };
  let hits: Hits = {};
  const frame = (ms: number) => {
    view.clock = view.ms = ms;
    c.clearRect(0, 0, 320, 320);
    hits = paint(c, view);
    return canvas.data();
  };
  return { view, frame, hits: () => hits };
}
test("同为撸妹，访客换裙或换角只改变左侧，主人的装扮保持原样", () => {
  const { frame, view } = render();
  view.pet = { ...builtin("plum"), skirt: "snow" };
  function halves(visitor: NonNullable<typeof view.visitor>) {
    view.visitor = visitor;
    const data = frame(1000);
    const digest = (x: number) => {
      const h = createHash("sha256");
      for (let row = 0; row < 320; row++) {
        const start = (row * 320 + x) * 4;
        h.update(data.subarray(start, start + 150 * 4));
      }
      return h.digest("hex");
    };
    return [digest(0), digest(170)];
  }
  const [left, right] = halves({ ...builtin("plum"), skirt: "holly" });
  for (const [guest, host] of [
    halves({ ...builtin("plum"), skirt: "strawberry" }),
    halves(builtin("citrus")),
  ]) {
    assert.notEqual(guest, left);
    assert.equal(host, right);
  }
});
test("高 DPI、边缘及下置提示点击区区分私信、Codex、位置邀请和本体", () => {
  const { frame, view, hits } = render(2);
  for (const y of [164, 292])
    for (const target of ["codex", "invite", "badge"] as const) {
      view.body.foot = { x: 48, y };
      view.noticeTarget = target;
      view.notice = { count: 2, label: "处理中", urgent: false };
      view.unread = true;
      frame(0);
      const h = hits(),
        n = h.notice!;
      assert.equal(hitTarget(h, n.x, n.y), target);
      assert.equal(hitTarget(h, h.badge!.x, h.badge!.y), "badge");
      assert.equal(hitTarget(h, 48, y - 42), "actor");
      view.notice = undefined;
      frame(0);
      assert.equal(hits().notice, undefined);
    }
  view.notice = { count: 2, label: "", urgent: false };
  frame(0);
  const n = hits().notice!;
  assert.equal(hitTarget(hits(), n.x, n.y), "codex");
});
test("三套噜噜在各尺寸下的气泡尖端与头顶保持一小段留白", () => {
  const { view, frame } = render();
  for (const outfit of outfits)
    for (const size of [80, 146, 180, 208, 240]) {
      view.pet = { ...builtin("citrus"), outfit };
      view.size = size;
      view.notice = undefined;
      const solo = Buffer.from(frame(0));
      const first = solo.findIndex((v, i) => i % 4 === 3 && v > 90);
      const top = Math.floor(first / (320 * 4));
      view.notice = { count: 1, label: "处理中", urgent: false };
      const withLabel = frame(0);
      let last = top - 1;
      while (last >= 0 && withLabel[(last * 320 + 160) * 4 + 3] < 90) last--;
      const gap = top - last - 1;
      assert.ok(
        gap >= 3 && gap <= size * 0.105 + 2,
        `${outfit} ${size} gap=${gap}`,
      );
    }
});
test("关闭普通气泡仍能看到任务文字，靠上时放到脚下，睡眠中隐藏", () => {
  const { view, frame } = render();
  view.body.foot = { x: 80, y: 162 };
  view.unread = true;
  view.reduced = true;
  const base = Buffer.from(frame(0));
  // 脚底在第 162 行，气泡尖端从第 174 行附近开始。
  const bottom = 168 * 320 * 4;
  view.notice = { count: 1, label: "等你回复", urgent: true };
  const status = Buffer.from(frame(0));
  assert.ok(!status.subarray(bottom).equals(base.subarray(bottom)));
  assert.ok(status.subarray(0, bottom).equals(base.subarray(0, bottom)));
  view.notice = { ...view.notice, label: "请确认审批" };
  assert.ok(!status.equals(frame(0)));
  view.notice = { ...view.notice, label: "" };
  assert.ok(base.subarray(bottom).equals(frame(0).subarray(bottom)));
  assert.ok(!base.equals(frame(0)));
  view.body.asleep = true;
  const sleep = Buffer.from(frame(0));
  view.notice = undefined;
  assert.ok(sleep.equals(frame(0)));
});
test("待机短片沿用图集脚底线，互动、移动与减少动态时仍用原画", () => {
  const { view, frame } = render();
  view.pet = builtin("citrus");
  const video = createCanvas(176, 176);
  video.getContext("2d").fillRect(48, 20, 80, 153);
  const sample = video as unknown as HTMLCanvasElement;
  const original = Buffer.from(frame(0));
  view.video = { frame: (key) => (key ? sample : undefined) };
  const still = Buffer.from(frame(0));
  assert.ok(!still.equals(original));
  assert.ok(still.equals(frame(750)), "视频内已有呼吸，不能二次缩放");
  assert.ok(still[(290 * 320 + 160) * 4 + 3] > 240);
  assert.equal(still[(294 * 320 + 160) * 4 + 3], 0);
  function ignoresClip() {
    view.video = { frame: (key) => (key ? sample : undefined) };
    const pixels = Buffer.from(frame(610));
    view.video = undefined;
    assert.ok(pixels.equals(frame(610)));
  }
  view.reduced = true;
  ignoresClip();
  view.reduced = false;
  view.scene = { motion: "wave" };
  ignoresClip();
  view.body.phase = "walk";
  ignoresClip();
});
test("草莓裤的四个 Codex 提醒和演示选片一致，播放完回待机", () => {
  const { view, frame } = render();
  view.pet = builtin("citrus");
  const source = createCanvas(176, 176);
  source.getContext("2d").fillRect(52, 22, 72, 150);
  const clips: string[] = [];
  view.video = {
    frame(key) {
      if (key) clips.push(key);
      return key ? (source as unknown as HTMLCanvasElement) : undefined;
    },
  };
  for (const { scene, status } of hookScenes) {
    const expected = status === "input" ? "input" : scene.slot;
    view.scene = scene;
    const shot = Buffer.from(frame(950));
    assert.equal(clips.at(-1), expected);
    assert.ok(shot.equals(frame(1200)), "不重复叠加程序点头或阅读旋转");
    frame(duration(scene.motion) + 5);
    assert.equal(clips.at(-1), "idle");
    view.scene = undefined;
    view.preview = scene.slot;
    view.question = status === "input";
    assert.ok(shot.equals(frame(950)));
    assert.equal(clips.at(-1), expected);
    view.preview = undefined;
  }
  assert.equal(new Set(clips).size, 5);
});
test("高刷下待机、挥爪和敲键盘不会整段停在同一幅画面", () => {
  const { view, frame } = render();
  view.pet = builtin("citrus");
  const frozen: string[] = [];
  for (const motion of ["idle", "wave", "code"] as const) {
    view.scene = { motion };
    for (const hz of [60, 120, 144, 165, 240]) {
      let last = "",
        repeats = 0,
        longest = 0;
      for (let i = 0; i < hz; i++) {
        const pixels = frame((i * 1000) / hz);
        const hash = createHash("sha1").update(pixels).digest("hex");
        repeats = hash === last ? repeats + 1 : 0;
        longest = Math.max(longest, repeats);
        last = hash;
      }
      const hold = Math.round((longest * 1000) / hz);
      if (hold > 50) frozen.push(`${motion} ${hz} Hz 停顿 ${hold} ms`);
    }
  }
  assert.deepEqual(frozen, []);
});
test("挥爪的换格幅度分摊到多个刷新周期，躯干保持不透明", () => {
  const { view, frame } = render();
  view.pet = builtin("citrus");
  view.scene = { motion: "wave" };
  // 从播放表找实际的首次抬爪，避免调整节拍后采样窗口跨越两次换格。
  const length = duration("wave");
  let boundary = Math.ceil(length * 0.025);
  while (
    boundary < length &&
    poseFrame("wave", boundary, length, boundary, "berry", 0, false) === 6
  )
    boundary++;
  assert.ok(boundary < length);
  const difference = (a: Buffer, b: Buffer) => {
    let delta = 0;
    for (let i = 0; i < a.length; i++) delta += Math.abs(a[i] - b[i]);
    return delta;
  };
  for (const hz of [60, 144, 240]) {
    const start = Buffer.from(frame(boundary - 60));
    const total = difference(start, frame(boundary + 60));
    let previous = start,
      peak = 0;
    for (let i = 1; i <= Math.ceil(0.12 * hz); i++) {
      const current = Buffer.from(frame(boundary - 60 + (i * 1000) / hz));
      assert.ok(current[(220 * 320 + 160) * 4 + 3] >= 250);
      peak = Math.max(peak, difference(previous, current));
      previous = current;
    }
    assert.ok(peak < total * 0.65, `${hz} Hz 单次变化占比 ${peak / total}`);
  }
});
test("三款内裤在配对页的三种 Hook 动作下都能区分，演示与真实提醒的原画一致", () => {
  const { view, frame } = render();
  const looks = new Set<string>();
  for (const outfit of outfits) {
    view.pet = { ...builtin("citrus"), outfit };
    for (const { scene } of hookScenes) {
      view.scene = undefined;
      view.preview = scene.slot;
      const preview = Buffer.from(frame(950));
      looks.add(createHash("sha256").update(preview).digest("hex"));
      view.preview = undefined;
      view.scene = scene;
      assert.deepEqual(Buffer.from(frame(950)), preview);
    }
  }
  assert.equal(looks.size, 9);
});
test("试装页左右走按时间换帧，独立横条优先于内置原画", async () => {
  const { view, frame } = render();
  view.pet = builtin("citrus");
  view.preview = "left";
  const start = Buffer.from(frame(0));
  assert.notDeepEqual(Buffer.from(frame(260)), start);
  view.preview = "right";
  assert.notDeepEqual(Buffer.from(frame(0)), start);
  const strip = createCanvas(48, 48);
  const ink = strip.getContext("2d");
  ink.fillStyle = "#1177cc";
  ink.fillRect(0, 0, 48, 48);
  const img = await loadImage(strip.toBuffer("image/png"));
  view.pet.bindings = { right: { image: "override", fps: 1, frames: 1 } };
  view.load = (key) =>
    key === "override" ? (img as unknown as HTMLImageElement) : undefined;
  const pixel = (160 + 240 * 320) * 4;
  assert.deepEqual(
    [...frame(120).subarray(pixel, pixel + 4)],
    [17, 119, 204, 255],
  );
});
test("52 个动作在各自的整段时间线上换帧，无空白帧或四边裁切", () => {
  const { view, frame } = render();
  for (const motion of Object.keys({
    ...tricks,
    ...wishes,
    ...responses,
  }) as Motion[]) {
    view.pet = builtin("citrus");
    view.scene = { motion };
    const samples = new Set();
    for (let f = 0; f < 60; f++) {
      const pixels = frame((duration(motion) * f) / 60);
      samples.add(createHash("sha1").update(pixels).digest("hex"));
      let count = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 100) count++;
      assert.ok(count > 2600, motion + " 缺帧");
      for (let i = 0; i < 320; i++)
        for (const p of [i, i + 319 * 320, i * 320, i * 320 + 319])
          assert.ok(pixels[4 * p + 3] < 50, motion + " 超出边界");
    }
    assert.ok(samples.size >= 4, motion + " 动态帧过少");
  }
});
test("每端始终只绘制本机角色，16 组双向互动均有独立画面且低动态静止", () => {
  for (const d of [1, 1.25, 1.5]) {
    const { view, frame } = render(d);
    view.pet = builtin("plum");
    const interactions = { ...wishes, ...responses };
    for (const motion of Object.keys(
      interactions,
    ) as (keyof typeof interactions)[]) {
      for (const side of [1, -1]) {
        view.side = side;
        const seen = new Set<string>();
        for (const exchange of ["in", "out"] as const) {
          view.scene = { motion, exchange };
          const input = frame(1480);
          const i = 4 * (Math.round(221 * d) * 320 * d + Math.round(160 * d));
          assert.ok(input[i + 3] > 200, motion + " 本机宠物必须留在中心");
          seen.add(createHash("sha1").update(input).digest("hex"));
        }
        assert.equal(seen.size, 2, motion);
      }
    }
    view.reduced = true;
    assert.deepEqual(Buffer.from(frame(200)), Buffer.from(frame(1600)));
  }
});
test("自定义角色接收心意只用本机贴图，切换动作时不闪现默认角色", async () => {
  const { view, frame } = render();
  const strip = createCanvas(80, 80);
  const ink = strip.getContext("2d");
  ink.fillStyle = "#17bd71";
  ink.fillRect(0, 0, 80, 80);
  const image = await loadImage(strip.toBuffer("image/png"));
  view.pet = {
    ...view.pet,
    skin: "custom",
    tracks: {
      idle: { image: "own", frames: 1, fps: 1 },
      wave: { image: "pending", frames: 1, fps: 1 },
    },
  };
  const seen = new Set<string>();
  view.load = (key) => {
    seen.add(key);
    return key === "own" ? (image as unknown as HTMLImageElement) : undefined;
  };
  view.scene = { motion: "flower", exchange: "in" };
  const data = frame(300);
  assert.deepEqual([...seen], ["pending", "own"]);
  assert.deepEqual(
    [...data.subarray((160 + 209 * 320) * 4, (160 + 209 * 320) * 4 + 3)],
    [23, 189, 113],
  );
});
test("自定义双帧横向轨道根据帧率换帧，保持原始透明区", async () => {
  const strip = createCanvas(160, 60),
    ctx = strip.getContext("2d");
  ctx.fillStyle = "red";
  ctx.fillRect(0, 0, 80, 60);
  ctx.fillStyle = "blue";
  ctx.fillRect(80, 0, 80, 60);
  const { view, frame } = render();
  view.pet = {
    ...view.pet,
    skin: "custom",
    tracks: { idle: { fps: 2, image: "test", frames: 2 } },
  };
  const image = await loadImage(strip.toBuffer("image/png"));
  assert.equal(image.naturalWidth, 160);
  view.load = () => image as unknown as HTMLImageElement;
  const i = (160 + 245 * 320) * 4;
  assert.equal(frame(100)[i], 255);
  assert.equal(frame(600)[i + 2], 255);
  assert.equal(frame(100)[3], 0);
});
test("睡衣搭档的 16 组双向互动，准备、传递、回应、待机在分段处无跳变", () => {
  const { view, frame } = render();
  const motions = { ...wishes, ...responses };
  for (const skin of ["citrus", "plum"] as const) {
    view.pet = builtin(skin);
    for (const motion of Object.keys(motions) as (keyof typeof motions)[]) {
      for (const exchange of ["out", "in"] as const) {
        view.side = exchange === "in" ? -1 : 1;
        view.scene = { motion, exchange };
        for (const ms of [850, 2640, 4200]) {
          const before = Buffer.from(frame(ms - 1)),
            after = frame(ms);
          let delta = 0;
          for (let i = 0; i < before.length; i++)
            delta += Math.abs(before[i] - after[i]);
          assert.ok(
            delta < 80000,
            [skin, motion, exchange, ms, delta].join(" "),
          );
        }
      }
    }
  }
});
test("两只角色的 36 个日常动作都平滑退回待机", () => {
  const { view, frame } = render();
  for (const skin of ["citrus", "plum"] as const) {
    view.pet = builtin(skin);
    for (const motion of Object.keys(tricks) as (keyof typeof tricks)[]) {
      view.scene = { motion };
      const ms = duration(motion),
        before = Buffer.from(frame(ms - 1)),
        after = frame(ms);
      let delta = 0;
      for (let i = 0; i < before.length; i++)
        delta += Math.abs(before[i] - after[i]);
      assert.ok(delta < 80000, [skin, motion, ms, delta].join(" "));
    }
  }
});
test("装扮切换到独立原画，保留旧版设置，噜妹不受噜噜衣着影响", () => {
  const { view, frame } = render();
  const looks = new Set(),
    sister = new Set();
  for (const outfit of outfits) {
    view.pet = { ...builtin("citrus"), outfit };
    view.reduced = true;
    const still = Buffer.from(frame(100));
    assert.deepEqual(Buffer.from(frame(3000)), still);
    looks.add(createHash("sha256").update(still).digest("hex"));
    view.reduced = false;
    assert.notDeepEqual(Buffer.from(frame(2100)), still);
    view.pet = { ...builtin("plum"), outfit };
    sister.add(createHash("sha256").update(frame(2100)).digest("hex"));
  }
  assert.equal(looks.size, 3);
  assert.equal(sister.size, 1);
  assert.equal(currentOutfit("sea"), "orange");
  assert.equal(currentOutfit("sun"), "melon");
  assert.equal(currentOutfit(undefined), "berry");
});
test("噜妹三色裙装覆盖逐帧动作，保留透明轮廓、头顶和遮住裙子的道具", () => {
  const canvas = createCanvas(256, 256);
  const ctx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
  const frame = (i: number, skirt: Skirt) => {
    ctx.clearRect(0, 0, 256, 256);
    drawCompanion(ctx, "plum", "rest", 0, 0, 1, i, undefined, skirt);
    return ctx.getImageData(0, 0, 256, 256).data;
  };
  for (let i = 0; i < frameCount; i++) {
    const original = frame(i, "strawberry");
    for (const skirt of ["snow", "holly"] as const) {
      const next = frame(i, skirt);
      let changed = 0;
      for (let j = 0; j < next.length; j += 4) {
        if (next[j + 3] !== original[j + 3]) assert.fail("轮廓变化 " + i);
        if (next[j + 1] !== original[j + 1]) {
          if (j < 120 * 256 * 4) assert.fail("头顶变化 " + i);
          changed++;
        }
      }
      if (i >= 126 && i < 138) assert.equal(changed, 0);
      else assert.ok(changed > 20, skirt + " " + i);
    }
  }
  const { view, frame: renderPet } = render();
  const looks = skirts.map((skirt) => {
    view.pet = { ...builtin("plum"), skirt };
    view.reduced = true;
    return createHash("sha256").update(renderPet(0)).digest("hex");
  });
  assert.equal(new Set(looks).size, 3);
});
test("装扮保存支持旧版未传性格的设置，拒绝任意服装名", () => {
  const base = {
    op: "save",
    skin: "citrus",
    name: "噜噜",
    anchor: { x: 0.5, y: 0.92 },
    prefs: {
      roam: true,
      inertia: true,
      bubbles: true,
      size: 120,
      dnd: false,
      door: true,
      reduced: false,
      side: "left",
    },
  };
  for (const outfit of [undefined, ...outfits])
    assert.ok(command.safeParse({ ...base, outfit }).success);
  assert.ok(!command.safeParse({ ...base, outfit: "other" }).success);
});
