// 无界面验证点击边界、并发任务、配置保留、Hook 转发和配对页演示的一致性。
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { PetGesture } from "../apps/desktop/gesture";
import {
  TaskBoard,
  hookScenes,
  clickTarget,
  resolveClick,
  signal,
  type Signal,
} from "../apps/desktop/tasks";
import { CodexBridge } from "../apps/desktop/codex";
import { CodexController } from "../apps/desktop/codex-controller";
import { Local } from "../apps/desktop/local";
import type { Scene } from "../apps/desktop/model";
test("仅主指针点击一次，抬起补判，拖回、换指针、失去捕获都不误开", () => {
  const g = new PetGesture();
  const p = {
    pointerId: 1,
    screenX: -250,
    screenY: 100,
    isPrimary: true,
    button: 0,
  };
  assert.ok(!g.press({ ...p, button: 2 }, false));
  assert.ok(!g.press({ ...p, isPrimary: false }, false));
  for (const dx of [0, 4, 5]) {
    assert.ok(g.press(p, false));
    assert.equal(g.finish({ ...p, pointerId: 2 }), undefined);
    const result = g.finish({ ...p, screenX: p.screenX + dx })!;
    assert.equal(result.drag, dx > 4);
    assert.equal(result.click, dx > 4 ? undefined : "actor");
    assert.equal(g.finish(p), undefined);
  }
  g.press(p, true);
  assert.ok(g.move({ ...p, screenX: 20 }));
  assert.ok(!g.move(p));
  assert.equal(g.finish(p)?.click, undefined);
  g.press(p, true);
  assert.equal(g.finish(p)?.click, "badge");
  g.press(p, false);
  assert.equal(g.finish(undefined, true)?.click, undefined);
});
test("三条对话按状态排序，旧轮次与重复消息不抢占，松手不切错任务", () => {
  const board = new TaskBoard();
  const event: Signal = {
    event: "UserPromptSubmit",
    session: "thr_a",
    turn: "1",
    at: 1,
    reply: false,
  };
  assert.equal(clickTarget(board.list()), "new");
  board.receive(event);
  const before = clickTarget(board.list());
  assert.equal(before, 1);
  board.receive({
    ...event,
    session: "thr_b",
    event: "Stop",
    reply: true,
    at: 2,
  });
  board.receive({
    ...event,
    session: "thr_c",
    event: "PermissionRequest",
    at: 3,
  });
  assert.deepEqual(
    board.list(4).map((t) => t.status),
    ["waiting", "reply", "working"],
  );
  assert.equal(resolveClick(before, board.list()), "list");
  assert.equal(board.link(1), "codex://threads/thr_a");
  assert.equal(board.link(999), undefined);
  assert.equal(board.link(), "codex://threads/new");
  assert.equal(board.list(61000).find((t) => t.key === 3)?.status, "unknown");
  board.receive({ ...event, turn: "2", at: 4 });
  board.receive({ ...event, event: "Stop", at: 5, reply: true });
  assert.equal(board.list(6).find((t) => t.key === 1)?.status, "working");
  board.ignore(1);
  assert.equal(board.link(1), undefined);
  board.receive({ ...event, turn: "3", at: 7 });
  assert.equal(board.receive({ ...event, turn: "3", at: 8 }), undefined);
  board.receive({ ...event, event: "SessionEnd", at: 10 });
  board.receive({ ...event, at: 9 });
  assert.equal(board.list().length, 2);
  assert.ok(!signal.safeParse({ ...event, session: "../new" }).success);
  assert.ok(!signal.safeParse({ ...event, prompt: "forbidden" }).success);
});
test("安装、重复安装、自检、移除仅操作花伴自己的规则，其他字段原样保留", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pet-test-"));
  const file = join(dir, "hooks.json");
  const prior = {
    description: "test",
    hooks: { Stop: [{ hooks: [{ command: "other" }] }] },
  };
  writeFileSync(file, JSON.stringify(prior));
  const events: Signal[] = [];
  const bridge = new CodexBridge(
    process.platform === "win32"
      ? "\\\\.\\pipe\\hp-" + randomUUID()
      : join(dir, "socket"),
    dir,
    (e) => events.push(e),
  );
  t.after(() => {
    bridge.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  bridge.edit(file, true);
  bridge.edit(file, true);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).hooks.Stop.length, 2);
  await bridge.start();
  await bridge.probe();
  assert.equal(events[0]?.session, "huapet_probe");
  const p = spawn(process.execPath, [join(dir, "huapet-codex-v1.cjs")], {
    windowsHide: true,
  });
  p.stdin.end(
    JSON.stringify({
      hook_event_name: "Stop",
      session_id: "thr_a",
      turn_id: "1",
      last_assistant_message: "hidden",
      cwd: "secret",
    }),
  );
  await once(p, "close");
  assert.equal(events[1]?.reply, true);
  assert.ok(!JSON.stringify(events).includes("hidden"));
  bridge.edit(file, false);
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), prior);
  writeFileSync(file, "invalid");
  assert.throws(() => bridge.edit(file, true));
  assert.equal(readFileSync(file, "utf8"), "invalid");
});
test("项目 Hook 自检不创建任务，转发的三种模拟事件与演示动作一致，移除后停止监听", async (t) => {
  if (process.platform !== "win32") return t.skip("Windows 命名管道");
  const dir = mkdtempSync(join(tmpdir(), "pet-demo-"));
  const db = new Local(":memory:");
  const scenes: Scene[] = [];
  const file = join(dir, ".codex", "hooks.json");
  let confirmed = false;
  const controller = new CodexController(db, dir, {
    notify() {},
    hint(scene) {
      scenes.push(scene);
    },
    async open() {
      assert.fail("演示不应打开外部协议");
    },
    async chooseProject() {
      return dir;
    },
    async confirm(path) {
      assert.equal(path, file);
      return confirmed;
    },
  });
  t.after(() => {
    controller.stop();
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  await controller.run({ op: "codex", task: "project" });
  assert.equal(controller.state.installed, undefined);
  confirmed = true;
  await controller.run({ op: "codex", task: "project" });
  await controller.run({ op: "codex", task: "probe" });
  assert.equal(controller.state.last, undefined);
  assert.equal(controller.state.tasks.length, 0);
  assert.equal(scenes.length, 0);
  const config = JSON.parse(readFileSync(file, "utf8"));
  for (const { event, status } of hookScenes) {
    assert.ok(config.hooks[event].length);
    const child = spawn(process.execPath, [join(dir, "huapet-codex-v1.cjs")], {
      windowsHide: true,
    });
    child.stdin.end(
      JSON.stringify({
        hook_event_name: event,
        session_id: "thr_example",
        turn_id: "first",
        last_assistant_message: event === "Stop" ? "收到" : undefined,
      }),
    );
    await once(child, "close");
    assert.equal(controller.state.tasks[0]?.status, status);
  }
  assert.ok(controller.state.last);
  assert.deepEqual(scenes, [
    { motion: "code", slot: "running" },
    { motion: "wave", slot: "waiting" },
    { motion: "read", slot: "review" },
  ]);
  assert.deepEqual(
    scenes,
    hookScenes.map((item) => item.scene),
  );
  await controller.run({ op: "codex", task: "remove" });
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).hooks, {});
  assert.equal(controller.state.listening, false);
});
test("只在启用后接收，项目安装经确认，可停用和移除", async (t) => {
  if (process.platform !== "win32") return t.skip("Windows 命名管道");
  const dir = mkdtempSync(join(tmpdir(), "pet-test-"));
  const db = new Local(":memory:");
  const links: string[] = [];
  const controller = new CodexController(db, dir, {
    notify() {},
    hint() {},
    async open(link) {
      links.push(link);
    },
    async chooseProject() {
      return dir;
    },
    async confirm() {
      return true;
    },
  });
  t.after(() => {
    controller.stop();
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  assert.equal(controller.state.enabled, false);
  await controller.run({ op: "codex", task: "project" });
  await controller.run({ op: "codex", task: "probe" });
  assert.equal(controller.state.tasks.length, 0);
  controller.press();
  assert.equal(controller.click(), "new");
  await controller.open();
  assert.deepEqual(links, ["codex://threads/new"]);
  const submit = async (session_id: string, agent_id?: string) => {
    const processHook = spawn(
      process.execPath,
      [join(dir, "huapet-codex-v1.cjs")],
      { windowsHide: true },
    );
    processHook.stdin.end(
      JSON.stringify({
        session_id,
        agent_id,
        turn_id: "1",
        hook_event_name: "UserPromptSubmit",
        prompt: "private",
      }),
    );
    await once(processHook, "close");
  };
  const session = randomUUID();
  await submit(session);
  await submit(randomUUID(), "child");
  controller.press();
  const target = controller.click();
  assert.ok(typeof target === "number");
  await controller.open(target);
  assert.deepEqual(links, [
    "codex://threads/new",
    "codex://threads/" + session,
  ]);
  assert.equal(JSON.stringify(controller.state.tasks).includes(session), false);
  controller.press();
  await submit(randomUUID());
  assert.equal(controller.click(), "list");
  assert.equal(links.length, 2);
  await controller.run({ op: "codex", task: "ignore", key: target });
  await assert.rejects(controller.open(target), /无法定位/);
  await controller.run({ op: "codex", task: "disable" });
  await submit(randomUUID());
  assert.equal(controller.state.tasks.length, 0);
  assert.ok(!controller.state.listening);
  await controller.run({ op: "codex", task: "remove" });
  assert.ok(!controller.state.installed);
});
