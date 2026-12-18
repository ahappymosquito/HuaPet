// 无界面验证跨平台转发器、旧规则升级、应用唤起、任务手势、时序与提示消退。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createConnection } from "node:net";
import { PetGesture } from "../apps/desktop/gesture";
import {
  TaskBoard,
  hookScenes,
  taskNotice,
  signal,
  type Signal,
} from "../apps/desktop/tasks";
import {
  CodexBridge,
  detectRuntime,
  hookSource,
  linuxHookCommand,
} from "../apps/desktop/codex";
import { CodexController } from "../apps/desktop/codex-controller";
import { activateCodex } from "../apps/desktop/codex-app";
import { Local } from "../apps/desktop/local";
import type { Scene } from "../apps/desktop/model";
test("一键接入优先复用 Node，缺失时实际运行独立 EXE，重复接入不重写配置", async (t) => {
  if (process.platform !== "win32") return t.skip("Windows 独立转发器");
  const dir = mkdtempSync(join(tmpdir(), "花伴 Hook "));
  const originalHome = process.env.CODEX_HOME,
    originalPath = process.env.PATH;
  const db = new Local(":memory:");
  const file = join(dir, "hooks.json");
  let confirms = 0;
  const host = {
    notify() {},
    hint() {},
    async open() {},
    async chooseProject() {
      return undefined;
    },
    async confirm(path: string) {
      assert.equal(path, file);
      confirms++;
      return true;
    },
  };
  let controller = new CodexController(db, dir, host);
  t.after(() => {
    if (originalHome === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = originalHome;
    process.env.PATH = originalPath;
    controller.stop();
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  process.env.CODEX_HOME = dir;
  const connect = () => controller.run({ op: "codex", task: "connect" });
  const remove = () => controller.run({ op: "codex", task: "remove" });
  assert.equal(await detectRuntime(), "node");
  await connect();
  assert.equal(controller.state.runtime, "node");
  assert.match(controller.state.note!, /通道正常/);
  assert.ok(!existsSync(join(dir, "HuaPetHook.exe")));
  const registered = statSync(file).mtimeMs;
  await connect();
  assert.equal(statSync(file).mtimeMs, registered);
  assert.equal(confirms, 1);
  process.env.PATH = join(process.env.SystemRoot!, "System32");
  assert.equal(await detectRuntime(), "exe");
  await connect();
  assert.equal(controller.state.runtime, "exe");
  assert.match(controller.state.note!, /通道正常/);
  assert.equal(controller.state.last, undefined);
  assert.equal(confirms, 2);
  const helper = join(dir, "HuaPetHook.exe");
  assert.deepEqual(readFileSync(helper), readFileSync("dist/HuaPetHook.exe"));
  const config = JSON.parse(readFileSync(file, "utf8")).hooks;
  assert.equal(config.UserPromptSubmit.length, 1);
  assert.ok(!JSON.stringify(config).includes("huapet-codex-v1.cjs"));
  const line = config.UserPromptSubmit[0].hooks[0].command;
  assert.match(line, /HuaPetHook\.exe/);
  const send = async (event: object) => {
    const p = spawn(line, { shell: true, windowsHide: true, timeout: 3000 });
    p.stdin.end(JSON.stringify(event));
    assert.equal((await once(p, "close"))[0], 0);
  };
  const event = {
    hook_event_name: "UserPromptSubmit",
    session_id: "thr_standalone",
    turn_id: "1",
    prompt: "private",
  };
  await send({ ...event, agent_type: "child" });
  await send({ ...event, session_id: "invalid/id" });
  assert.equal(controller.state.last, undefined);
  await send(event);
  assert.equal(controller.state.tasks[0]?.status, "working");
  const ask = {
    ...event,
    hook_event_name: "PreToolUse",
    tool_name: "request_user_input",
    tool_input: { question: "private" },
  };
  await send({ ...ask, tool_name: "Bash" });
  assert.equal(controller.state.tasks[0]?.status, "working");
  await send({
    ...event,
    hook_event_name: "PermissionRequest",
    tool_name: "Bash",
    approvals_reviewer: "auto_review",
  });
  assert.equal(
    controller.state.tasks[0]?.status,
    "working",
    "EXE 自动审核不应要求用户确认",
  );
  const permission = {
    ...event,
    hook_event_name: "PermissionRequest",
    tool_name: "Bash",
  };
  await send(permission);
  assert.equal(controller.state.tasks[0]?.status, "working");
  controller.setManualApprovals(true);
  await send({ ...permission, approvals_reviewer: "auto_review" });
  assert.equal(controller.state.tasks[0]?.status, "working");
  await send(permission);
  assert.equal(controller.state.tasks[0]?.status, "waiting");
  controller.setManualApprovals(false);
  assert.equal(controller.state.tasks[0]?.status, "working");
  await send(ask);
  assert.equal(controller.state.tasks[0]?.status, "input");
  await send({ ...ask, hook_event_name: "PostToolUse" });
  assert.equal(controller.state.tasks[0]?.status, "working");
  await send({ ...ask, tool_name: "request_user_input_async" });
  await send({
    ...ask,
    tool_name: "request_user_input_async",
    hook_event_name: "PostToolUse",
  });
  assert.equal(controller.state.tasks[0]?.status, "input");
  await send({
    ...event,
    hook_event_name: "Stop",
    last_assistant_message: "private",
  });
  assert.equal(controller.state.tasks[0]?.status, "reply");
  assert.ok(!JSON.stringify(controller.state).includes("private"));
  controller.stop();
  controller = new CodexController(db, dir, host);
  await controller.restore();
  await connect();
  assert.equal(confirms, 2);
  assert.equal(controller.state.runtime, "exe");
  writeFileSync(helper, "externally changed");
  await assert.rejects(connect(), /未覆盖/);
  await remove();
  assert.equal(readFileSync(helper, "utf8"), "externally changed");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).hooks, {});
});
test("旧版五项登记保留监听，确认升级才添加提问规则，重启保留显示偏好", async (t) => {
  if (process.platform !== "win32") return t.skip("Windows 命名管道");
  const dir = mkdtempSync(join(tmpdir(), "pet-legacy-"));
  const file = join(dir, "hooks.json");
  const db = new Local(":memory:");
  let accept = false,
    hints = 0;
  const host = {
    notify() {},
    hint() {
      hints++;
    },
    async open() {},
    async chooseProject() {
      return dir;
    },
    async confirm() {
      return accept;
    },
  };
  let controller = new CodexController(db, dir, host);
  t.after(() => {
    controller.stop();
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const pipe = "\\\\.\\pipe\\huapet-" + db.get("codexPipe", "");
  const bridge = new CodexBridge(pipe, dir, () => {});
  bridge.edit(file, true);
  const rules = JSON.parse(readFileSync(file, "utf8"));
  delete rules.hooks.PreToolUse;
  delete rules.hooks.PostToolUse;
  writeFileSync(file, JSON.stringify(rules));
  const helper = join(dir, "huapet-codex-v1.cjs");
  writeFileSync(helper, hookSource(pipe, true));
  db.set("codexHooks", file);
  db.set("codexEnabled", true);
  assert.equal(controller.state.display, "status");
  controller.setDisplay("off");
  controller = new CodexController(db, dir, host);
  await controller.restore();
  assert.equal(controller.state.display, "off");
  assert.ok(controller.state.listening);
  assert.match(controller.state.note!, /提问/);
  await controller.run({ op: "codex", task: "connect" });
  assert.equal(readFileSync(file, "utf8"), JSON.stringify(rules));
  assert.equal(readFileSync(helper, "utf8"), hookSource(pipe, true));
  accept = true;
  await controller.run({ op: "codex", task: "connect" });
  assert.ok(bridge.registered(file));
  const forward = async (tool_name: string) => {
    const child = spawn(process.execPath, [helper], { windowsHide: true });
    child.stdin.end(
      JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name,
        session_id: "thr_a",
        turn_id: "1",
      }),
    );
    await once(child, "close");
  };
  await forward("Bash");
  assert.equal(controller.state.last, undefined);
  await forward("request_user_input_async");
  assert.equal(controller.state.tasks[0]?.status, "input");
  assert.equal(hints, 0);
});
test("优先聚焦 Codex，冷启动只传 Windows 应用标识", async () => {
  const calls: string[] = [];
  const launch = async (target: string) => {
    calls.push(target);
  };
  await activateCodex(() => true, launch);
  assert.equal(calls.length, 0);
  await activateCodex(() => false, launch);
  assert.deepEqual(calls, ["shell:AppsFolder\\OpenAI.Codex_2p2nqsd0c76g0!App"]);
});
test("仅主指针点击一次，抬起补判，拖回、换指针、失去捕获都不误开", () => {
  const g = new PetGesture();
  const p = {
    pointerId: 1,
    screenX: -250,
    screenY: 100,
    isPrimary: true,
    button: 0,
  };
  assert.ok(!g.press({ ...p, button: 2 }, "actor"));
  assert.ok(!g.press({ ...p, isPrimary: false }, "actor"));
  for (const dx of [0, 4, 5]) {
    assert.ok(g.press(p, "actor"));
    assert.equal(g.finish({ ...p, pointerId: 2 }), undefined);
    const result = g.finish({ ...p, screenX: p.screenX + dx })!;
    assert.equal(result.drag, dx > 4);
    assert.equal(result.click, dx > 4 ? undefined : "actor");
    assert.equal(g.finish(p), undefined);
  }
  g.press(p, "badge");
  assert.ok(g.move({ ...p, screenX: 20 }));
  assert.ok(!g.move(p));
  assert.equal(g.finish(p)?.click, undefined);
  g.press(p, "badge");
  assert.equal(g.finish(p)?.click, "badge");
  g.press(p, "codex");
  assert.equal(g.finish(p)?.click, "codex");
  g.press(p, "codex");
  assert.equal(g.finish({ ...p, screenY: 121 })?.click, undefined);
  g.press(p, "actor");
  assert.equal(g.finish(undefined, true)?.click, undefined);
});
test("三条对话按状态排序，旧轮次与重复消息不抢占，只有有效编号能跳转", () => {
  const board = new TaskBoard();
  const event: Signal = {
    event: "UserPromptSubmit",
    session: "thr_a",
    turn: "1",
    at: 1,
    reply: false,
  };
  board.receive(event);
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
  assert.equal(board.target(1)?.link, "codex://threads/thr_a");
  assert.equal(board.target(999), undefined);
  assert.equal(board.list(61000).find((t) => t.key === 3)?.status, "unknown");
  board.receive({
    ...event,
    session: "thr_c",
    event: "PermissionRequest",
    at: 62000,
  });
  assert.equal(board.list(62001)[0].status, "waiting");
  board.receive({ ...event, turn: "2", at: 4 });
  board.receive({ ...event, event: "Stop", at: 5, reply: true });
  assert.equal(board.list(6).find((t) => t.key === 1)?.status, "working");
  board.ignore(1);
  assert.equal(board.target(1), undefined);
  board.receive({ ...event, turn: "3", at: 7 });
  assert.equal(board.receive({ ...event, turn: "3", at: 8 }), undefined);
  board.receive({ ...event, event: "SessionEnd", at: 10 });
  board.receive({ ...event, at: 9 });
  assert.equal(board.list(10).length, 2);
  assert.ok(!signal.safeParse({ ...event, session: "../new" }).success);
  assert.ok(!signal.safeParse({ ...event, prompt: "forbidden" }).success);
});
test("从花伴打开具体回复仅收起该轮，普通唤起、跳转失败和后续轮次保留", async (t) => {
  const db = new Local(":memory:");
  let fail = false;
  let duringOpen: (() => Promise<void>) | undefined;
  let notifications = 0;
  const controller = new CodexController(db, tmpdir(), {
    notify() {
      notifications++;
    },
    hint() {},
    async open() {
      if (fail) throw Error("打开失败");
      await duringOpen?.();
    },
    async chooseProject() {
      return undefined;
    },
    async confirm() {
      return false;
    },
  });
  t.after(() => {
    controller.stop();
    db.db.close();
  });
  await controller.run({ op: "codex", task: "enable" });
  const pipe =
    (process.platform === "linux" ? "\0huapet-" : "\\\\.\\pipe\\huapet-") +
    db.get("codexPipe", "");
  const send = async (session: string, turn = "1", event = "Stop") => {
    const socket = createConnection(pipe);
    socket.end(
      JSON.stringify({
        session,
        turn,
        event,
        reply: event === "Stop",
        at: Date.now(),
      }),
    );
    await once(socket, "close");
  };
  await send("thr_a");
  await send("thr_b");
  await controller.open();
  fail = true;
  await assert.rejects(controller.open(1), /无法打开/);
  assert.equal(taskNotice(controller.state)?.label, "2 项 · 有回复");
  fail = false;
  const before = notifications;
  await controller.open(1);
  assert.deepEqual(
    controller.state.tasks.map((t) => t.key),
    [2],
  );
  assert.ok(notifications > before);
  await send("thr_a");
  assert.equal(taskNotice(controller.state)?.count, 1);
  duringOpen = async () => {
    await send("thr_b", "2", "UserPromptSubmit");
    await send("thr_b", "2");
  };
  await controller.open(2);
  duringOpen = undefined;
  assert.equal(taskNotice(controller.state)?.label, "有回复");
  await controller.open(controller.state.tasks[0].key);
  assert.equal(taskNotice(controller.state), undefined);
});
test("回复按会话分别收起，未打开的会话保留入口，不占用气泡和计数", () => {
  const board = new TaskBoard();
  const e = { event: "Stop", turn: "1", at: 1, reply: true } as const;
  board.receive({ ...e, session: "thr_a" });
  board.receive({ ...e, session: "thr_b", at: 10001 });
  assert.equal(board.list(30000).length, 2);
  assert.deepEqual(
    board.list(30001).map((t) => t.key),
    [2],
  );
  assert.deepEqual(board.list(40001), []);
  assert.equal(board.target(1)?.link, "codex://threads/thr_a");
  assert.deepEqual(
    board.snapshot(40001).recentReplies.map((t) => t.key),
    [2, 1],
  );
  board.receive({ ...e, session: "thr_a", at: 40002 });
  assert.deepEqual(board.list(40002), []);
  board.receive({
    ...e,
    session: "thr_a",
    event: "UserPromptSubmit",
    turn: "2",
    at: 40003,
  });
  assert.equal(board.list(40003)[0].status, "working");
  assert.deepEqual(
    board.snapshot(40003).recentReplies.map((t) => t.key),
    [2],
  );
  assert.ok(board.target(2)?.dismissReply());
  assert.deepEqual(board.snapshot(40004).recentReplies, []);
});
test("优先显示审批和提问，支持仅计数和关闭，不用无关事件解除提醒", () => {
  const board = new TaskBoard();
  const e = { session: "thr_ask", turn: "1", at: 1, reply: false };
  const state = () => ({
    enabled: true,
    listening: true,
    tasks: board.list(30),
  });
  assert.equal(taskNotice(state()), undefined);
  board.receive({ ...e, event: "PostToolUse" });
  assert.equal(board.list().length, 0);
  board.receive({ ...e, event: "PreToolUse" });
  assert.deepEqual(taskNotice(state()), {
    label: "等你回复",
    count: 1,
    urgent: true,
  });
  assert.equal(board.list(900002)[0].status, "unknown");
  board.receive({ ...e, session: "thr_b", event: "PermissionRequest", at: 2 });
  board.receive({ ...e, session: "thr_b", event: "PostToolUse", at: 3 });
  assert.equal(taskNotice(state())?.label, "2 项 · 请确认审批");
  assert.deepEqual(taskNotice({ ...state(), display: "count" }), {
    label: "",
    count: 2,
    urgent: true,
  });
  assert.equal(taskNotice({ ...state(), display: "off" }), undefined);
  board.ignore(2);
  board.receive({ ...e, event: "PostToolUse", turn: "old", at: 4 });
  assert.equal(taskNotice(state())?.label, "等你回复");
  board.receive({ ...e, event: "PostToolUse", at: 5 });
  assert.deepEqual(taskNotice(state()), {
    label: "处理中",
    count: 1,
    urgent: false,
  });
  board.receive({ ...e, event: "Interrupt", at: 6 });
  board.receive({ ...e, event: "PreToolUse", at: 7 });
  assert.equal(taskNotice(state())?.label, "已中断");
  assert.equal(taskNotice({ ...state(), tasks: board.list(5006) }), undefined);
  board.receive({ ...e, event: "PermissionRequest", at: 5010 });
  assert.deepEqual(board.list(5011), []);
  board.receive({ ...e, event: "UserPromptSubmit", turn: "2", at: 5012 });
  assert.equal(board.list(5013)[0].status, "working");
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
test("项目 Hook 自检不创建任务，转发的四种模拟事件与演示动作一致，移除后停止监听", async (t) => {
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
  const pre = new RegExp(config.hooks.PreToolUse[0].matcher);
  const post = new RegExp(config.hooks.PostToolUse[0].matcher);
  assert.ok(
    pre.test("request_user_input_async") &&
      !post.test("request_user_input_async"),
  );
  assert.ok(
    post.test("request_user_input") &&
      !pre.test("Bash") &&
      !pre.test("other_request_user_input"),
  );
  for (const reviewer of ["auto_review", undefined]) {
    const child = spawn(process.execPath, [join(dir, "huapet-codex-v1.cjs")], {
      windowsHide: true,
    });
    child.stdin.end(
      JSON.stringify({
        hook_event_name: "PermissionRequest",
        permission_mode: "default",
        tool_name: "Bash",
        approvals_reviewer: reviewer,
        session_id: "thr_example",
        turn_id: "first",
      }),
    );
    await once(child, "close");
    assert.equal(
      controller.state.tasks.length,
      0,
      "自动或未指明审核人时不应弹出审批",
    );
    assert.equal(scenes.length, 0);
  }
  for (const { event, status } of hookScenes) {
    assert.ok(config.hooks[event].length);
    const child = spawn(process.execPath, [join(dir, "huapet-codex-v1.cjs")], {
      windowsHide: true,
    });
    child.stdin.end(
      JSON.stringify({
        hook_event_name: event,
        approvals_reviewer: "user",
        tool_name: "request_user_input",
        tool_input: { question: "private" },
        session_id: "thr_example",
        turn_id: "first",
        last_assistant_message: event === "Stop" ? "收到" : undefined,
      }),
    );
    await once(child, "close");
    assert.equal(controller.state.tasks[0]?.status, status);
  }
  assert.ok(controller.state.last);
  assert.ok(!JSON.stringify(controller.state).includes("private"));
  assert.deepEqual(scenes, [
    { motion: "code", slot: "running" },
    { motion: "wave", slot: "waiting", question: true },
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
  const links: (string | undefined)[] = [];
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
  await controller.open();
  assert.deepEqual(links, [undefined]);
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
  await controller.open();
  const target = controller.state.tasks[0].key;
  await controller.open(target);
  assert.deepEqual(links, [undefined, undefined, "codex://threads/" + session]);
  assert.equal(JSON.stringify(controller.state.tasks).includes(session), false);
  await submit(randomUUID());
  await controller.run({ op: "codex", task: "open" });
  assert.deepEqual(links, [
    undefined,
    undefined,
    "codex://threads/" + session,
    undefined,
  ]);
  await controller.run({ op: "codex", task: "ignore", key: target });
  await assert.rejects(controller.open(target), /无法定位/);
  await controller.run({ op: "codex", task: "disable" });
  await submit(randomUUID());
  assert.equal(controller.state.tasks.length, 0);
  assert.ok(!controller.state.listening);
  await controller.run({ op: "codex", task: "remove" });
  assert.ok(!controller.state.installed);
});

test("Linux Hook 引用空格、单引号和美元符号，不经 Windows 解释器", () => {
  assert.equal(
    linuxHookCommand("/tmp/lulu home/$pet.cjs"),
    "node '/tmp/lulu home/$pet.cjs'",
  );
  assert.equal(
    linuxHookCommand("/tmp/it's.cjs", "/opt/Hua Pet/HuaPet"),
    "ELECTRON_RUN_AS_NODE=1 '/opt/Hua Pet/HuaPet' '/tmp/it'\\''s.cjs'",
  );
});
