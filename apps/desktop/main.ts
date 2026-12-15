// 管理透明舞台、托盘、全屏避让、系统保护凭据以及各窗口的命令权限。
import {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  screen,
  powerMonitor,
  safeStorage,
  dialog,
  type Point,
} from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import koffi from "koffi";
import { builtin, maxFile, code, type Pet } from "../../packages/protocol";
import { importFile } from "../../packages/petpack";
import { command, type Scene, type Bridge } from "./model";
import { clampPosition } from "./runtime";
import { Local } from "./local";
import { Sync } from "./sync";
const profile = process.env.HUAPET_PROFILE;
if (profile && /^[a-zA-Z0-9_-]{1,32}$/.test(profile)) {
  const dir = join(app.getPath("appData"), "HuaPet-" + profile);
  mkdirSync(dir, { recursive: true });
  app.setPath("userData", dir);
}
let panel: BrowserWindow,
  stage: BrowserWindow,
  tray: Tray,
  db: Local,
  client: Sync;
let dragging: Point | undefined,
  locked = false,
  hidden = false,
  quitting = false,
  imported: Pet | undefined;
const entry = join(__dirname, "index.html");
const url = pathToFileURL(entry).href;
const query =
  process.platform === "win32"
    ? koffi
        .load("shell32.dll")
        .func("long __stdcall SHQueryUserNotificationState(_Out_ int *state)")
    : null;
function fullScreen() {
  const out = [0];
  return query && query(out) === 0 && [1, 2, 3, 4, 7].includes(out[0]);
}
function visibility() {
  const hide = locked || db.prefs.dnd || !!fullScreen();
  if (hide !== hidden) {
    hidden = hide;
    if (hide) {
      drop();
      stage.hide();
      stage.webContents.send("play", { pet: db.pet, motion: "idle" });
    } else stage.showInactive();
  }
}
function place(point?: Point) {
  const n = Math.round(db.prefs.size * 1.85),
    a = screen.getPrimaryDisplay().workArea;
  const p =
    point ??
    db.get("position", { x: a.x + a.width - n - 12, y: a.y + a.height - n });
  const area = screen.getDisplayNearestPoint({
    x: p.x + n / 2,
    y: p.y + n / 2,
  }).workArea;
  const pos = clampPosition(p, area, n);
  stage.setBounds({ ...pos, width: n, height: n });
}
function drop() {
  if (!dragging) return;
  dragging = undefined;
  const [x, y] = stage.getPosition();
  db.set("position", { x, y });
  stage.setIgnoreMouseEvents(true, { forward: true });
}
function show() {
  panel.show();
  panel.focus();
  if (db.mail().some((m) => !m.seen)) panel.webContents.send("inbox");
}
let lastPair: string | undefined;
function notify() {
  if (quitting) return;
  const state = client.state();
  if (lastPair && lastPair !== state.pair)
    play({ pet: db.pet, motion: "idle" });
  lastPair = state.pair;
  panel.webContents.send("state", state);
  stage.webContents.send("state", {
    ...state,
    mail: state.mail.filter((m) => !m.seen).slice(0, 1),
  });
  tray.setToolTip(
    state.mail.some((m) => !m.seen)
      ? "花伴 · 有新爪印"
      : "花伴 · " + state.pet.displayName,
  );
}
function play(scene: Scene) {
  if (!hidden && !quitting) stage.webContents.send("play", scene);
  panel.webContents.send("play", scene);
}
function createWindow(petStage: boolean) {
  const win = new BrowserWindow({
    show: false,
    title: "花伴 · HuaPet",
    autoHideMenuBar: true,
    icon: join(__dirname, "icon.png"),
    ...(petStage
      ? {
          transparent: true,
          frame: false,
          alwaysOnTop: true,
          skipTaskbar: true,
          focusable: false,
          resizable: false,
          hasShadow: false,
          thickFrame: false,
        }
      : { width: 916, height: 692, minWidth: 790, minHeight: 610 }),
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      if (!petStage) win.hide();
    }
  });
  return win;
}
async function execute(
  raw: unknown,
  isStage: boolean,
): ReturnType<Bridge["run"]> {
  const c = command.parse(raw);
  if (isStage && !["state", "show", "pat", "drag", "drop"].includes(c.op))
    return { error: "不可用" };
  if (c.op === "state") return { state: client.state() };
  if (c.op === "drag" && isStage) {
    const [x, y] = stage.getPosition(),
      p = screen.getCursorScreenPoint();
    dragging = { x: p.x - x, y: p.y - y };
    return {};
  }
  if (c.op === "drop") {
    drop();
    return {};
  }
  if (c.op === "show") {
    show();
    return {};
  }
  if (c.op === "quit") {
    app.quit();
    return {};
  }
  if (c.op === "import") {
    const pick = await dialog.showOpenDialog(panel, {
      properties: ["openFile"],
      filters: [
        { name: "宠物图片或宠物包", extensions: ["png", "webp", "petpack"] },
      ],
    });
    const f = pick.filePaths[0];
    if (!f) return {};
    if ((await stat(f)).size > maxFile) return { error: "文件不能超过 10 MiB" };
    try {
      imported = await importFile(await readFile(f), /\.petpack$/i.test(f));
      return { imported };
    } catch {
      return { error: "无法导入，请检查图片尺寸、格式或宠物包清单" };
    }
  }
  if (c.op === "save") {
    const base = c.skin === "custom" ? (imported ?? db.pet) : builtin(c.skin);
    if (c.skin !== base.skin) return { error: "请重新导入" };
    const next = { ...base, anchor: c.anchor, displayName: c.name };
    db.tx(() => {
      if (JSON.stringify(next) !== JSON.stringify(db.pet))
        db.set("shared", null);
      db.set("pet", next);
      db.set("prefs", c.prefs);
    });
    imported = undefined;
    place();
    visibility();
    play({ pet: next, motion: "idle" });
  }
  if (c.op === "do" || c.op === "pat")
    play({ pet: db.pet, motion: c.op === "do" ? c.motion : "pat" });
  if (c.op === "simulate") {
    const m = db.simulate();
    if (client.active) void client.present(m);
  }
  if (c.op === "enter") {
    if (!safeStorage.isEncryptionAvailable())
      return { error: "系统保护存储不可用" };
    await client.enroll(c.url, c.code, (t) =>
      safeStorage.encryptString(t).toString("base64"),
    );
  }
  if (c.op === "invite")
    return {
      code: code.parse((await client.request("pair-invites", {})).code),
    };
  if (c.op === "bind")
    await client.request("pair-invites/redeem", { code: c.code });
  if (c.op === "share") await client.share(c.pair, c.peer);
  if (c.op === "revoke") {
    await client.request(
      "pet-versions/" + c.id + "/share",
      undefined,
      "DELETE",
    );
    play({ pet: db.pet, motion: "idle" });
  }
  if (c.op === "unlink" && client.pair)
    await client.request("pairs/" + client.pair, undefined, "DELETE");
  if (c.op === "send") client.queue(c.kind, c.pair);
  if (c.op === "open" || c.op === "respond") {
    const m = db.mail().find((x) => x.id === c.id);
    if (!m) return { error: "这封信已过期" };
    if (c.op === "open") {
      db.put({ ...m, seen: true });
      void client.present(m, true);
    } else if (m.incoming && m.seen && !m.answer) {
      if (m.mock) db.put({ ...m, answer: c.kind });
      else client.queue(c.kind, m.pair, m.id);
      play({ pet: db.pet, motion: c.kind });
    }
  }
  if (["enter", "bind", "unlink", "sync", "revoke"].includes(c.op))
    await client.sync();
  notify();
  return {};
}
async function start() {
  db = new Local(join(app.getPath("userData"), "home.sqlite"));
  client = new Sync(
    db,
    () => safeStorage.decryptString(Buffer.from(db.get("key", ""), "base64")),
    notify,
    play,
  );
  panel = createWindow(false);
  stage = createWindow(true);
  stage.setIgnoreMouseEvents(true, { forward: true });
  place();
  tray = new Tray(join(__dirname, "icon.png"));
  tray.on("click", show);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "打开花伴", click: show },
      {
        label: "找回桌宠",
        click: () => {
          db.set("position", {
            x: screen.getPrimaryDisplay().workArea.x + 25,
            y: screen.getPrimaryDisplay().workArea.y + 25,
          });
          place();
        },
      },
      { label: "退出", click: () => app.quit() },
    ]),
  );
  ipcMain.on("hit", (e, v) => {
    if (
      e.sender === stage.webContents &&
      e.senderFrame?.url === url + "#stage" &&
      !dragging &&
      typeof v === "boolean"
    )
      stage.setIgnoreMouseEvents(!v, { forward: true });
  });
  ipcMain.handle("command", async (e, raw) => {
    const petStage = e.sender === stage.webContents;
    if (
      (!petStage && e.sender !== panel.webContents) ||
      e.senderFrame?.url !== url + (petStage ? "#stage" : "")
    )
      return { error: "窗口已失效" };
    try {
      return await execute(raw, petStage);
    } catch (err) {
      return {
        error:
          err instanceof Error && /^[\u4e00-\u9fff]/.test(err.message)
            ? err.message
            : "操作失败，请检查输入、网络和服务地址",
      };
    }
  });
  await Promise.all([
    stage.loadFile(entry, { hash: "stage" }),
    panel.loadFile(entry),
  ]);
  visibility();
  if (!hidden) stage.showInactive();
  panel.show();
  notify();
  screen.on("display-removed", () => place());
  screen.on("display-metrics-changed", () => place());
  powerMonitor.on("lock-screen", () => {
    locked = true;
    visibility();
  });
  powerMonitor.on("unlock-screen", () => {
    locked = false;
    visibility();
    void client.sync();
  });
  powerMonitor.on("resume", () => {
    visibility();
    void client.sync();
  });
  setInterval(visibility, 1100);
  setInterval(() => {
    if (dragging) {
      const p = screen.getCursorScreenPoint();
      place({ x: p.x - dragging.x, y: p.y - dragging.y });
    }
  }, 24);
  setInterval(() => void client.sync(), 60000);
  client.connect();
  void client.sync();
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => panel && show());
  app.on("before-quit", () => {
    quitting = true;
    client?.stop();
  });
  app
    .whenReady()
    .then(start)
    .catch(() => {
      dialog.showErrorBox("花伴", "启动失败，请检查应用文件与本地存储。");
      app.quit();
    });
}
