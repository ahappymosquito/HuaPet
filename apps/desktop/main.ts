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
  type MenuItemConstructorOptions,
} from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import koffi from "koffi";
import {
  builtin,
  maxFile,
  code,
  wishes,
  type Pet,
} from "../../packages/protocol";
import { importFile } from "../../packages/petpack";
import { command, tricks, groups, type Scene, type Bridge } from "./model";
import { Desktop } from "./desktop";
import { Local } from "./local";
import { fetchPackage, stagePackage, newer } from "./upgrade";
import type { UpdateInfo } from "./model";
import { Sync } from "./sync";
declare const UPDATE_KEY: string, DESKTOP_VERSION: string;
const profile = process.env.HUAPET_PROFILE || "Pajamas";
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
let desk: Desktop,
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
    desk.visibility(hide, performance.now());
    if (hide) {
      stage.hide();
      stage.webContents.send("play", { motion: "idle" });
    } else stage.showInactive();
  }
}
function nap() {
  desk.toggleSleep(performance.now());
  // 结束正在进行的互动或姿势，唤醒时单独播放舒展。
  if (!desk.asleep) play({ motion: "wake" });
  refreshTray();
}
function doTrick(motion: keyof typeof tricks) {
  if (desk.asleep) return;
  if (motion === "zoom" && !db.prefs.reduced) {
    desk.walk(performance.now());
    panel.webContents.send("play", { motion });
  } else play({ motion });
}
function options(): MenuItemConstructorOptions[] {
  const prefs = db.prefs;
  const active = !desk.asleep && !prefs.reduced;
  function toggle(key: "roam" | "inertia" | "bubbles" | "dnd") {
    db.set("prefs", { ...db.prefs, [key]: !db.prefs[key] });
    desk.refresh();
    visibility();
    notify();
  }
  const target = client.pair;
  const items: MenuItemConstructorOptions[] = [
    {
      label: db.mail().some((m) => !m.seen) ? "打开未读来信" : "打开花伴",
      click: show,
    },
    { label: desk.asleep ? "叫醒它" : "睡到我叫醒", click: nap },
    {
      label: "陪它玩",
      enabled: active,
      submenu: groups.map((g) => ({
        label: g.title,
        submenu: g.items.map((motion) => ({
          label: tricks[motion],
          click: () => doTrick(motion),
        })),
      })),
    },
    {
      label: "来回走走",
      enabled: active,
      submenu: [
        { label: "向左走", click: () => desk.walk(performance.now(), -1) },
        { label: "向右走", click: () => desk.walk(performance.now(), 1) },
      ],
    },
    { type: "separator" },
    {
      label: "桌面散步",
      type: "checkbox",
      checked: prefs.roam,
      enabled: !prefs.reduced,
      click: () => toggle("roam"),
    },
    {
      label: "抛掷和回弹",
      type: "checkbox",
      checked: prefs.inertia,
      enabled: !prefs.reduced,
      click: () => toggle("inertia"),
    },
    {
      label: "心情气泡",
      type: "checkbox",
      checked: prefs.bubbles,
      click: () => toggle("bubbles"),
    },
    {
      label: "勿扰",
      type: "checkbox",
      checked: prefs.dnd,
      click: () => toggle("dnd"),
    },
    {
      label: "找回桌宠",
      click: () => {
        if (db.prefs.dnd) toggle("dnd");
        desk.refresh(true);
      },
    },
    { type: "separator" },
    { label: "退出花伴", click: () => app.quit() },
  ];
  if (target && (client.actionsOnly || client.shared)) {
    items.splice(1, 0, {
      label: "寄心意给 TA",
      enabled: !desk.asleep && !prefs.dnd,
      submenu: Object.entries(wishes).map(([kind, label]) => ({
        label,
        click: () => {
          if (target === client.pair && (client.actionsOnly || client.shared))
            client.queue(kind, target);
        },
      })),
    });
  }
  return items;
}
function refreshTray() {
  tray.setContextMenu(Menu.buildFromTemplate(options()));
}
function contextMenu() {
  desk.menu = true;
  desk.hover(true, performance.now());
  Menu.buildFromTemplate(options()).popup({
    window: stage,
    callback: () => {
      desk.menu = false;
      desk.publish();
    },
  });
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
  if (lastPair && lastPair !== state.pair) play({ motion: "idle" });
  lastPair = state.pair;
  refreshTray();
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
  if (quitting) return;
  if (desk.action(scene.motion, performance.now(), !!scene.exchange))
    stage.webContents.send("play", scene);
  panel.webContents.send("play", scene);
}
function createWindow(petStage: boolean) {
  const win = new BrowserWindow({
    show: false,
    title: "花伴 · 睡衣小窝",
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
function updateInfo(): UpdateInfo {
  const pending = db.get("upgradePending", "");
  const waiting = !!pending && newer(pending, DESKTOP_VERSION);
  return {
    current: DESKTOP_VERSION,
    auto: db.get("upgradeAuto", false),
    source: db.get("upgradeSource", ""),
    pending: waiting ? pending : undefined,
    note: db.get("upgradeNote", ""),
  };
}
let checking = false;
async function checkUpdate() {
  const info = updateInfo();
  if (checking || !info.source) return;
  checking = true;
  try {
    const bytes = await fetchPackage(info.source);
    if (info.source !== updateInfo().source) return;
    const version = stagePackage(
      join(app.getAppPath(), "updates"),
      bytes,
      UPDATE_KEY,
      info.current,
    );
    if (version) db.set("upgradePending", version);
    db.set(
      "upgradeNote",
      version ? "新版本已验签，重启后生效。" : "已经是当前更新源的最新版本。",
    );
  } catch (e) {
    db.set(
      "upgradeNote",
      e instanceof Error && /^[\u4e00-\u9fff]/.test(e.message)
        ? e.message
        : "无法读取更新包，请检查地址、目录权限和网络。",
    );
  } finally {
    checking = false;
  }
}
async function execute(
  raw: unknown,
  isStage: boolean,
): ReturnType<Bridge["run"]> {
  const c = command.parse(raw);
  if (
    isStage &&
    ![
      "ambient",
      "state",
      "show",
      "pat",
      "press",
      "menu",
      "drag",
      "drop",
    ].includes(c.op)
  )
    return { error: "不可用" };
  if (c.op === "upgrade") {
    if (c.task === "folder") {
      const choice = await dialog.showOpenDialog(panel, {
        title: "选择包含 HuaPet-Pajamas.hpu 的更新目录",
        properties: ["openDirectory"],
      });
      if (!choice.canceled && choice.filePaths[0]) {
        db.set("upgradeSource", choice.filePaths[0]);
        db.set("upgradeNote", "已选择更新目录。");
      }
    }
    if (c.task === "save") {
      if (c.https !== undefined) {
        let parsed: URL;
        try {
          parsed = new URL(c.https);
        } catch {
          return { error: "请填写完整 HTTPS 更新包地址" };
        }
        if (
          parsed.protocol !== "https:" ||
          parsed.username ||
          parsed.password ||
          parsed.search ||
          parsed.hash
        )
          return { error: "仅支持无密钥的 HTTPS 更新包地址" };
        db.set("upgradeSource", parsed.href);
        db.set("upgradeNote", "更新地址已保存。");
      }
      if (c.auto !== undefined) {
        if (c.auto && !updateInfo().source)
          return { error: "请先选择更新目录或设置 HTTPS 地址" };
        db.set("upgradeAuto", c.auto);
        if (c.auto) await checkUpdate();
      }
    }
    if (c.task === "check") await checkUpdate();
    if (c.task === "restart" && updateInfo().pending) {
      app.relaunch();
      app.quit();
    }
    return { update: updateInfo() };
  }
  if (c.op === "ambient") {
    if (isStage) desk.reserve(c.motion, performance.now());
    return {};
  }
  if (c.op === "state") return { state: client.state() };
  if (
    c.op === "press" ||
    c.op === "drag" ||
    c.op === "drop" ||
    c.op === "menu"
  ) {
    if (!isStage) return { error: "不可用" };
    const now = performance.now();
    if (c.op === "press") desk.press(now);
    else if (c.op === "drag") desk.drag();
    else if (c.op === "drop") desk.drop(c.cancel, now);
    else contextMenu();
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
      if (JSON.stringify(next) !== JSON.stringify(db.pet)) db.setShared(null);
      db.set("pet", next);
      db.set("prefs", c.prefs);
    });
    imported = undefined;
    desk.refresh();
    visibility();
    play({ motion: "idle" });
  }
  if (c.op === "do") {
    doTrick(c.motion);
    return {};
  }
  if (c.op === "pat") {
    if (desk.asleep) nap();
    else play({ motion: "pat" });
    return {};
  }
  if (c.op === "simulate") {
    const m = db.simulate(c.kind);
    if (client.active) void client.present(m);
  }
  if (c.op === "forget") {
    client.stop();
    await client.running;
    db.forget();
    client = makeClient();
    notify();
    return {};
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
  if (c.op === "share") await client.share(c.pair, c.peer, true);
  if (c.op === "door") {
    await client.request("door", { pair: c.pair, hours: c.hours });
    await client.sync();
  }
  if (c.op === "schedule") client.schedule(c);
  if (c.op === "stopSchedule") db.schedule(null);
  if (c.op === "revoke") {
    await client.request(
      "pet-versions/" + c.id + "/share",
      undefined,
      "DELETE",
    );
    play({ motion: "idle" });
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
      if (m.mock) {
        db.put({ ...m, answer: c.kind });
        play({ motion: c.kind, exchange: "out", letterId: m.id });
      } else client.queue(c.kind, m.pair, m.id);
    }
  }
  if (["enter", "bind", "unlink", "sync", "revoke"].includes(c.op))
    await client.sync();
  notify();
  return {};
}
function makeClient() {
  return new Sync(
    db,
    () => safeStorage.decryptString(Buffer.from(db.get("key", ""), "base64")),
    notify,
    play,
    () => locked || hidden || !!fullScreen(),
  );
}
async function start() {
  db = new Local(join(app.getPath("userData"), "home.sqlite"));
  client = makeClient();
  const staged = db.get("upgradePending", "");
  if (staged) {
    db.set("upgradePending", "");
    db.set(
      "upgradeNote",
      newer(staged, DESKTOP_VERSION)
        ? "新版尚未启用，请重新检查更新。"
        : "已更新至 " + DESKTOP_VERSION,
    );
  }
  panel = createWindow(false);
  stage = createWindow(true);
  stage.setIgnoreMouseEvents(true, { forward: true });
  desk = new Desktop(
    db,
    {
      primary: () => screen.getPrimaryDisplay().workArea,
      area: (p) =>
        screen.getDisplayNearestPoint({
          x: Math.round(p.x),
          y: Math.round(p.y),
        }).workArea,
      cursor: () => screen.getCursorScreenPoint(),
      place: (rect, frame) => {
        const before = stage.getBounds();
        if (
          rect.x !== before.x ||
          rect.y !== before.y ||
          rect.width !== before.width ||
          rect.height !== before.height
        )
          stage.setBounds(rect);
        stage.webContents.send("body", frame);
      },
      intercept: (on) => stage.setIgnoreMouseEvents(!on, { forward: true }),
    },
    performance.now(),
  );
  desk.publish();
  tray = new Tray(join(__dirname, "icon.png"));
  tray.on("click", show);
  refreshTray();
  ipcMain.on("body-ready", (e) => {
    if (e.sender === stage.webContents && e.senderFrame?.url === url + "#stage")
      desk.publish();
  });
  ipcMain.on("hit", (e, v) => {
    if (
      e.sender === stage.webContents &&
      e.senderFrame?.url === url + "#stage" &&
      typeof v === "boolean"
    )
      desk.hover(v, performance.now());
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
  if (!db.get("introduced", false)) {
    panel.show();
    db.set("introduced", true);
  }
  notify();
  screen.on("display-removed", () => desk.refresh());
  screen.on("display-metrics-changed", () => desk.refresh());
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
  const checkAutomatic = () => {
    if (updateInfo().auto) void checkUpdate();
  };
  setTimeout(checkAutomatic, 5000);
  setInterval(checkAutomatic, 6 * 3600 * 1000);
  // 移动时由可见舞台的刷新回调驱动，失焦或沉睡时由低频计时器兜底。
  let lastPulse = 0;
  ipcMain.on("stage-pulse", (e) => {
    if (e.sender !== stage.webContents || quitting) return;
    const now = performance.now();
    if (now - lastPulse < 3) return;
    lastPulse = now;
    desk.tick(now);
  });
  setInterval(() => {
    const now = performance.now();
    if (!quitting && now - lastPulse > 45) desk.tick(now);
  }, 50);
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
