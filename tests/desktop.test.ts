// 离屏验证 Windows 置顶和避让、即时缩放、配对点击、窗口位移和碰撞。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Body,
  windowFor,
  limits,
  type Area,
  type BodyFrame,
} from "../apps/desktop/physics";
import { Desktop, tapAction } from "../apps/desktop/desktop";
import {
  coversDisplay,
  ensureVisible,
  keepOnTop,
  hidesStage,
} from "../apps/desktop/visibility";
import { Local } from "../apps/desktop/local";
const area = { x: 0, y: 0, width: 1600, height: 870 };
const left = { x: -1440, y: -200, width: 1440, height: 1040 };
function fixture() {
  const db = new Local(":memory:");
  const frames: { window: Area; body: BodyFrame }[] = [];
  const mouse = { x: 400, y: 250 };
  let on = false;
  const desk = new Desktop(
    db,
    {
      primary: () => area,
      area: (p) => (p.x < 0 ? left : area),
      cursor: () => ({ ...mouse }),
      place: (window, body) => frames.push({ window, body }),
      intercept: (value) => {
        on = value;
      },
    },
    0,
  );
  desk.publish();
  return { db, frames, mouse, desk, hit: () => on };
}
test("置顶不会抢焦点或盖住菜单，已配对点开信箱，未配对保留 Codex", () => {
  const calls: string[] = [];
  const stage = {
    isAlwaysOnTop: () => calls.length > 0,
    setAlwaysOnTop: (flag: boolean, level?: string) =>
      calls.push(String(level)),
    moveTop: () => calls.push("top"),
  };
  keepOnTop(stage, false);
  keepOnTop(stage, true);
  keepOnTop(stage, false);
  assert.deepEqual(calls, ["screen-saver", "top", "top"]);
  assert.equal(tapAction("actor", false, true, true), "mail");
  assert.equal(tapAction("actor", false, false, true), "codex");
  assert.equal(tapAction("actor", true, true, true), "wake");
  assert.equal(tapAction("actor", false, false, false), "pat");
  assert.equal(tapAction("badge", true, false, true), "mail");
});
test("大小随屏幕变化，手动调整同时更新窗口和角色绘制尺寸", () => {
  const { desk, db, frames } = fixture();
  assert.equal(db.prefs.hideFullscreen, false);
  assert.equal(desk.body.size, 144);
  desk.body.point = { x: -600, y: 420 };
  desk.refresh();
  assert.equal(desk.body.size, 161);
  db.set("prefs", { ...db.prefs, autoSize: false, size: 232 });
  desk.refresh();
  assert.equal(frames.at(-1)?.body.size, 232);
  assert.equal(frames.at(-1)?.window.width, Math.round(232 * 2.18));
  desk.refresh(true);
  assert.equal(desk.body.size, 232);
  db.set("prefs", { size: 105 });
  desk.refresh();
  assert.equal(desk.body.size, 105);
  db.db.close();
});
test("Windows 报告忙碌或商店应用时，普通窗口下仍显示桌宠", () => {
  for (const state of [2, 7]) {
    assert.equal(
      hidesStage(state, () => false),
      false,
      "状态 " + state,
    );
    assert.equal(
      hidesStage(state, () => true),
      true,
    );
  }
  for (const state of [1, 3, 4])
    assert.equal(
      hidesStage(state, () => false),
      true,
    );
  for (const state of [5, 6])
    assert.equal(
      hidesStage(state, () => true),
      false,
    );
});
test("副屏上区分桌面、普通最大化窗口和全屏应用", () => {
  const info = Int32Array.of(40, -1920, -100, 0, 980, -1920, -100, 0, 940, 0);
  const origin = Int32Array.of(-1920, -100);
  const rect = Int32Array.of(0, 0, 1920, 1080);
  assert.ok(coversDisplay("Game", rect, origin, info));
  for (const shell of [
    "Progman",
    "WorkerW",
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
  ])
    assert.ok(!coversDisplay(shell, rect, origin, info));
  rect[3] -= 40;
  assert.ok(!coversDisplay("Editor", rect, origin, info));
});
test("启动、系统收起窗口和主动找回都能显示舞台，普通轮询不重复唤起", () => {
  const calls: string[] = [];
  let visible = false,
    minimized = false;
  const stage = {
    isVisible: () => visible,
    isMinimized: () => minimized,
    restore() {
      minimized = false;
      calls.push("restore");
    },
    showInactive() {
      visible = true;
      calls.push("show");
    },
  };
  ensureVisible(stage, false);
  ensureVisible(stage, false);
  assert.deepEqual(calls, ["show"]);
  visible = false;
  minimized = true;
  ensureVisible(stage, false);
  ensureVisible(stage, true);
  assert.deepEqual(calls, ["show", "restore", "show", "show"]);
});
test("窗口随脚步移动并持久化，收起动画和关闭散步都能停住", () => {
  const { db, desk, frames } = fixture();
  const start = desk.body.point.x;
  for (let ms = 0; ms < 16000; ms += 16) desk.tick(ms);
  assert.ok(desk.body.point.x < start - 60);
  assert.ok(frames.length > 55);
  assert.equal(desk.body.phase, "still");
  assert.equal(db.get("foot", { x: 0 }).x, desk.body.point.x);
  const still = desk.body.point.x;
  db.set("prefs", { ...db.prefs, roam: false });
  desk.refresh();
  desk.tick(60000);
  assert.equal(desk.body.point.x, still);
  db.set("prefs", { ...db.prefs, roam: true, reduced: true });
  desk.refresh();
  desk.tick(120000);
  desk.walk(120000);
  assert.equal(desk.body.phase, "still");
  db.db.close();
});
test("正常甩出沿惯性运动，撞墙、落地回弹并在工作区内停稳", () => {
  for (const hz of [30, 60, 120]) {
    const b = new Body({ x: 1310, y: 260 }, area, 135);
    b.grab({ x: 1300, y: 250 });
    for (let n = 1; n <= 10; n++)
      b.tick(0.01, { x: 1300 + 16 * n, y: 250 - 6 * n });
    b.release(true);
    assert.equal(b.phase, "air");
    let bounced = false,
      tilt = 0,
      impact = 0;
    for (let i = 0; i < hz * 6; i++) {
      b.tick(1 / hz);
      bounced ||= b.vx < 0;
      tilt = Math.max(tilt, Math.abs(b.tilt));
      impact = Math.max(impact, Math.abs(b.squash));
      const { x, y } = b.point;
      const bounds = limits(area, b.size);
      assert.ok(
        x >= bounds.left &&
          x <= bounds.right &&
          y >= bounds.top &&
          y <= bounds.bottom,
      );
    }
    assert.ok(bounced && tilt > 0.08 && impact > 0.04);
    assert.equal(b.phase, "still");
    assert.equal(b.point.y, 866);
    assert.equal(b.tilt, 0);
    assert.equal(b.squash, 0);
  }
});
test("拖动捕获在空白区保持，跨屏轻放原位、取消甩动和空中抢停", () => {
  const { db, desk, mouse, frames, hit } = fixture();
  Object.assign(mouse, desk.body.point);
  desk.press(10);
  desk.drag();
  desk.hover(false, 20);
  assert.equal(hit(), true);
  mouse.x = -800;
  mouse.y = 530;
  for (let t = 20; t < 1020; t += 16) desk.tick(t);
  desk.drop(false, 1030);
  assert.equal(hit(), false);
  assert.equal(desk.body.phase, "still");
  assert.ok(Math.abs(desk.body.point.x + 800) < 1);
  const last = frames.at(-1)!;
  assert.ok(last.window.x < 0 && last.window.x + last.window.width <= 0);
  desk.press(1040);
  desk.drag();
  mouse.x += 180;
  desk.tick(1070);
  desk.drop(false, 1072);
  assert.equal(desk.body.phase, "air");
  desk.press(1090);
  assert.equal(desk.body.phase, "still");
  desk.drag();
  mouse.x += 120;
  desk.tick(1110);
  desk.drop(true, 1120);
  assert.equal(desk.body.phase, "still");
  db.db.close();
});
test("睡眠、全屏、来访与按下的优先级高于自动散步", () => {
  const { db, desk } = fixture();
  desk.toggleSleep(15);
  desk.tick(30000);
  assert.equal(desk.action("heart", 30000, true), false);
  assert.equal(desk.body.phase, "still");
  desk.toggleSleep(30001);
  desk.walk(30002);
  assert.equal(desk.body.phase, "walk");
  desk.action("heart", 30100, true);
  assert.equal(desk.body.phase, "still");
  desk.visibility(true, 31000);
  desk.tick(65000);
  assert.equal(desk.body.phase, "still");
  desk.visibility(false, 66000);
  desk.press(67000);
  desk.tick(130000);
  assert.equal(desk.body.phase, "still");
  db.db.close();
});
test("不同大小、负原点和四角的窗口均保留实际脚底坐标", () => {
  for (const a of [area, left])
    for (const size of [80, 132, 180]) {
      const b = limits(a, size);
      for (const x of [b.left, b.right])
        for (const y of [b.top, b.bottom]) {
          const r = windowFor({ x, y }, a, size);
          assert.ok(
            r.x >= a.x &&
              r.y >= a.y &&
              r.x + r.width <= a.x + a.width &&
              r.y + r.height <= a.y + a.height,
          );
          assert.ok(
            Math.abs(r.x + r.foot.x - x) < 0.001 &&
              Math.abs(r.y + r.foot.y - y) < 0.001,
          );
        }
    }
});
test("日常表演期间不被自动散步打断，结束即可出发", () => {
  const { desk, db } = fixture();
  desk.reserve("drum", 8100);
  desk.reserve("wave", 8200);
  desk.tick(13699);
  assert.equal(desk.body.phase, "still");
  desk.tick(13701);
  assert.equal(desk.body.phase, "walk");
  db.db.close();
});
test("刷新率变化时步幅和落点保持一致，起步与收势时双脚回到静止", () => {
  for (const hz of [30, 60, 120, 144, 165, 240]) {
    const b = new Body({ x: 260, y: 700 }, area, 145);
    b.walk(392);
    let last = b.point.x,
      peak = 0;
    for (let frame = 0; frame < hz * 6; frame++) {
      b.tick(1 / hz);
      assert.ok(b.point.x >= last - 1e-7);
      last = b.point.x;
      if (frame < hz * 0.12) assert.equal(b.gait, 0);
      assert.ok(b.gait >= 0 && b.gait <= 1);
      peak = Math.max(peak, b.gait);
    }
    assert.equal(b.phase, "still");
    assert.equal(b.point.x, 652);
    assert.ok(Math.abs(b.stride - 392 / 145) < 1e-6);
    assert.equal(peak, 1);
    assert.equal(b.gait, 0);
  }
});
test("拖到屏幕外停留后松手，边界不积累虚假甩出速度", () => {
  const b = new Body({ x: 1000, y: 500 }, area, 130);
  b.grab({ x: 1000, y: 500 });
  for (let t = 0; t < 90; t++) b.tick(1 / 60, { x: 2300, y: 450 });
  b.release(true);
  assert.equal(b.phase, "still");
  assert.ok(Math.abs(b.point.x - limits(area, b.size).right) < 0.1);
});
