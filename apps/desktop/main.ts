// 管理本地版桌宠窗口、舞台交互、待办、装扮与动作，保持桌面菜单和本机 SQLite 状态同步。
import { album, keepCard, photograph, shareable } from "./postcard";
import { previewFor } from "./attention";
import { showPopup } from "./popup";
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
  shell,
  type MenuItemConstructorOptions,
} from "electron";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { bindStrip, importAtlas, importBackdrop } from "./import-art";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { maxFile, code, wishes } from "../../packages/protocol";
import { importFile } from "../../packages/petpack";
import { command, tricks, groups, type Scene, type Bridge } from "./model";
import { Desktop, tapAction } from "./desktop";
import {
  avoidFullScreen,
  ensureVisible,
  keepOnTop,
  notificationsBusy,
} from "./visibility";
import { Local } from "./local";
import { desktopTarget } from "./upgrade";
import { DesktopUpdates } from "./updates";
let updates: DesktopUpdates;
import { Sync } from "./sync";
import { CodexController } from "./codex-controller";
import { activateCodex } from "./codex-app";
import { demoOuting, journey } from "./journey";
import { statusNames, taskNotice, type CodexState } from "./tasks";
import { WeatherCare } from "./weather";
import { readWeather } from "./weather-source";
let weather: WeatherCare;
let codex: CodexController;
declare const UPDATE_KEY: string, DESKTOP_VERSION: string;
// 本地版只使用本机 SQLite 和桌宠舞台，不连接中转、天气或 Codex。
const LOCAL_ONLY = true;
// X11 / XWayland 支持桌宠绝对定位、光标命中和跨屏拖动。
const linux = process.platform === "linux";
const startPage = app.isPackaged
  ? undefined
  : process.argv.includes("--wardrobe")
    ? "wardrobe"
    : undefined;
if (linux) app.commandLine.appendSwitch("ozone-platform", "x11");
const profile = process.env.HUAPET_PROFILE || "Local";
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
  quitting = false;
const entry = join(__dirname, "index.html");
const url = pathToFileURL(entry).href;
function visibility(force = false) {
  if (quitting) return;
  const reason = locked
    ? "解锁后桌宠会自动出现"
    : db.prefs.dnd
      ? "正在勿扰"
      : journey(currentTrip()).away
        ? "桌宠正在好友家，请先从托盘召回"
        : db.prefs.hideFullscreen && avoidFullScreen()
          ? "全屏或演示结束后桌宠会自动出现"
          : "";
  const hide = !!reason;
  if (hide !== hidden) {
    hidden = hide;
    desk.visibility(hide, performance.now());
    if (hide) {
      stage.hide();
      stage.webContents.send("play", { motion: "idle" });
    }
  }
  if (!hide) {
    ensureVisible(stage, force);
    keepOnTop(stage, desk.menu);
  }
  return reason;
}
function recoverPet() {
  if (db.prefs.dnd) db.set("prefs", { ...db.prefs, dnd: false });
  desk.refresh(true);
  const reason = visibility(true);
  notify();
  return reason;
}
function nap() {
  desk.toggleSleep(performance.now());
  // 结束正在进行的互动或姿势，唤醒时单独播放舒展。
  if (!desk.asleep) play({ motion: "wake" });
  refreshTray();
}
function doTrick(motion: keyof typeof tricks | "pat") {
  if (desk.asleep) return;
  if (motion === "zoom" && !db.prefs.reduced) {
    desk.walk(performance.now());
    panel.webContents.send("play", { motion });
  } else {
    const localGame =
      motion === "munch"
        ? "feed"
        : motion === "fishing"
          ? "fish"
          : motion === "drum" || motion === "bubbles"
            ? motion
            : undefined;
    play({ motion, localGame });
    client.move({ type: "act", motion });
  }
}
function positionMenu(): MenuItemConstructorOptions[] {
  const state = client.duet;
  if (!state?.mode) return [];
  const choose = (action: "ask" | "accept" | "decline" | "stop") => () => {
    if (client.duet !== state || !client.push) return;
    client.control(action, state.request);
  };
  if (state.mode === "asked")
    return [
      { label: "同意同步桌宠位置", click: choose("accept") },
      { label: "暂不同步", click: choose("decline") },
    ];
  return [
    state.mode === "motion"
      ? { label: "请对方同步桌宠位置", click: choose("ask") }
      : {
          label: state.mode === "asking" ? "取消位置邀请" : "停止位置同步",
          click: choose("stop"),
        },
  ];
}
function openTask(key?: number) {
  void codex
    .open(key)
    .catch((e) =>
      dialog.showMessageBox({ type: "warning", message: e.message }),
    );
}
function taskOptions({
  tasks,
  recentReplies,
}: CodexState): MenuItemConstructorOptions[] {
  const items: MenuItemConstructorOptions[] = tasks.map((t) => ({
    label:
      "任务 " +
      t.key +
      " · " +
      statusNames[t.status] +
      " · " +
      new Date(t.at).toLocaleTimeString(),
    click: () => openTask(t.key),
  }));
  if (recentReplies?.length)
    items.push({
      label: "最近回复",
      submenu: recentReplies.map((t) => ({
        label: "任务 " + t.key + " · " + new Date(t.at).toLocaleString(),
        click: () => openTask(t.key),
      })),
    });
  if (items.length) items.push({ type: "separator" });
  items.push({ label: "打开 Codex", click: () => openTask() });
  return items;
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
  if (LOCAL_ONLY) {
    return [
      { label: "打开本地工作区", click: show },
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
      { label: "找回桌宠", click: recoverPet },
      { type: "separator" },
      { label: "退出 HuaPet 本地版", click: () => app.quit() },
    ];
  }
  const target = client.pair;
  const items: MenuItemConstructorOptions[] = [
    {
      label: db.unread() ? "打开未读来信" : "打开 HuaPet",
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
        recoverPet();
      },
    },
    { type: "separator" },
    { label: "退出 HuaPet", click: () => app.quit() },
  ];
  if (target && (client.actionsOnly || client.shared)) {
    items.splice(1, 0, {
      label: "寄心意给 TA",
      enabled: !desk.asleep && !prefs.dnd,
      submenu: Object.entries(wishes).map(([kind, label]) => ({
        label,
        click: () => {
          if (target === client.pair && (client.actionsOnly || client.shared))
            client.queue(kind, target, undefined, true);
        },
      })),
    });
  }
  const taskState = codex.state;
  if (taskState.enabled || target)
    items.splice(
      1,
      0,
      ...(taskState.enabled
        ? [
            {
              label: "Codex 任务 · " + taskState.tasks.length,
              submenu: taskOptions(taskState),
            },
          ]
        : []),
      {
        label: "摸摸头",
        enabled: !desk.asleep,
        click: () => doTrick("pat"),
      },
    );
  const trip = currentTrip();
  if (demoAt)
    items.splice(1, 0, {
      label: "结束串门演示",
      click: () => {
        demoAt = 0;
        notify();
      },
    });
  else if (target && trip)
    for (const { action, label } of journey(trip).buttons) {
      const id = action === "invite" ? randomUUID() : trip.current!.id;
      items.splice(1, 0, {
        label,
        click: () => {
          void client.travel({ action, id, pair: target }).catch(() =>
            dialog.showMessageBox({
              type: "warning",
              message: "未能更新串门，请检查网络、桌宠状态和接待设置",
            }),
          );
        },
      });
    }
  if (target)
    items.splice(1, 0, { label: "给对方发消息", click: () => openPanel(true) });
  return [...positionMenu(), ...items];
}
function refreshTray() {
  tray.setContextMenu(Menu.buildFromTemplate(options()));
}
function contextMenu(template = options()) {
  if (desk.menu || hidden || quitting || !template.length) return;
  const menu = Menu.buildFromTemplate(template);
  desk.menu = true;
  desk.hover(true, performance.now());
  showPopup(stage, menu, () => {
    desk.menu = false;
    if (!quitting && !hidden && !stage.isDestroyed()) desk.publish();
  });
}
function show() {
  openPanel(false);
}
function openPanel(mailbox: boolean, home = false, album = false) {
  if (panel.isMinimized()) panel.restore();
  panel.show();
  panel.focus();
  if (home) {
    panel.webContents.send("home", album);
    return;
  }
  const unread = db.unread();
  if (mailbox || unread) panel.webContents.send("inbox", unread?.id);
}
let lastPair: string | undefined;
let demoAt = 0,
  tripKey = "",
  hosting = false;
function currentTrip() {
  return LOCAL_ONLY
    ? undefined
    : client.pair
      ? client.outing
      : demoOuting(demoAt, Date.now());
}
function snapshot() {
  return {
    ...client.state(),
    ...album(db),
    linux,
    weather: weather.state(),
    desktopSize: desk.body.size,
    intro: db.get("hookIntro", false),
    pet: db.localPet,
    closet: db.closet,
    todos: db.todos,
    todoApi: {
      endpoint: db.todoApi.endpoint,
      configured: !!db.todoApi.endpoint,
    },
    codex: codex.state,
    outing: currentTrip(),
    demo: !!demoAt && !client.pair,
  };
}
function notify() {
  if (quitting) return;
  if (demoAt && (client.pair || !currentTrip())) demoAt = 0;
  const state = snapshot();
  const event = journey(state.outing),
    visit = state.outing?.current;
  if (event.key !== tripKey) {
    const previous = tripKey;
    tripKey = event.key;
    hosting = event.visitor;
    if (hosting && desk.parked) desk.reveal();
    visibility();
    if (!hidden && !desk.asleep && !db.prefs.reduced) {
      if (visit?.phase === "pending" && !visit.host)
        play({ motion: "wave", slot: "depart" });
      else if (
        visit?.phase === "away" &&
        visit.host &&
        previous.includes("/pending/true")
      ) {
        play({ motion: "wave", slot: "arrive", outing: true });
      } else if (
        visit?.phase === "gift" &&
        visit.host &&
        previous.includes("/away/true")
      ) {
        play({ motion: "flower", exchange: "out" });
      } else if (
        visit?.phase === "gift" &&
        !visit.host &&
        db.get("lastGift", "") !== visit.id
      ) {
        if (!state.demo) db.set("lastGift", visit.id);
        play({
          motion: "hug",
          slot: "return",
          hint:
            visit.card || (state.demo && state.card?.id === visit.id)
              ? "花里藏着合影，点相片看看"
              : undefined,
        });
      } else if (previous.includes("/away/false")) play({ motion: "wave" });
    }
  }
  if (lastPair && lastPair !== state.pair) play({ motion: "idle" });
  lastPair = state.pair;
  refreshTray();
  panel.webContents.send("state", state);
  stage.webContents.send("state", stageState(state));
  tray.setToolTip(
    visit
      ? "HuaPet · " + event.hint
      : state.mail.some((m) => !m.seen)
        ? "HuaPet · 有新爪印"
        : "HuaPet · " + state.pet.displayName,
  );
}
function stageState(state: ReturnType<typeof snapshot>) {
  return {
    ...state,
    weather: undefined,
    album: undefined,
    profile: undefined,
    peerProfile: undefined,
    preview: previewFor(state),
    mail: state.mail
      .filter((m) => !m.seen)
      .slice(0, 1)
      .map((m) => ({ ...m, text: undefined })),
  };
}
let attentionUntil = 0;
function hintWeather() {
  if (
    quitting ||
    !weather.state()?.suggestion ||
    performance.now() < attentionUntil ||
    client.duet?.mode === "asked" ||
    locked ||
    hidden ||
    currentTrip()?.current ||
    !desk.canHint(performance.now()) ||
    taskNotice(codex.state)?.urgent ||
    notificationsBusy()
  )
    return;
  const hint = weather.takeHint();
  if (hint) play({ motion: "quilt", hint });
}
function play(scene: Scene, source?: "codex") {
  if (quitting) return;
  const now = performance.now();
  if (desk.action(scene.motion, now, !!scene.exchange, source)) {
    if (!scene.exchange && scene.hint) desk.reserve(scene.motion, now, 5000);
    if (!scene.exchange && scene.mailId) {
      attentionUntil = now + 6100;
      desk.reserve(scene.motion, now, 6100);
    }
    stage.webContents.send("play", scene);
  }
  panel.webContents.send("play", scene);
}
function loginItem(enabled?: boolean) {
  if (
    process.platform !== "win32" ||
    !app.isPackaged ||
    (profile !== "Pajamas" && profile !== "Local")
  ) {
    if (enabled) throw Error("请在 Windows 正式版中设置开机自启");
    return false;
  }
  const item = {
    path: process.execPath,
    name: profile === "Local" ? "HuaPet 本地版" : "HuaPet",
  };
  if (enabled !== undefined)
    app.setLoginItemSettings({ ...item, openAtLogin: enabled });
  return app.getLoginItemSettings(item).openAtLogin;
}
function createWindow(petStage: boolean) {
  const win = new BrowserWindow({
    show: false,
    title: "HuaPet",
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
  if (
    isStage &&
    ![
      "ambient",
      "home",
      "mailbox",
      "footstep",
      "engaged",
      "photo",
      "album",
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
    if (!app.isPackaged && (c.task === "install" || c.task === "custom"))
      return { error: "请在已打包的 HuaPet 中更新。" };
    if (c.task === "folder") {
      const choice = await dialog.showOpenDialog(panel, {
        title: "选择包含 " + desktopTarget.packageName + " 的更新目录",
        properties: ["openDirectory"],
      });
      if (!choice.canceled && choice.filePaths[0]) {
        updates.configure({ source: choice.filePaths[0] });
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
        updates.configure({ source: parsed.href });
      }
      if (c.auto !== undefined || c.customAuto !== undefined) {
        updates.configure({ auto: c.auto, customAuto: c.customAuto });
        if (c.auto) await updates.check();
        if (c.customAuto) await updates.check(true);
      }
    }
    if (c.task === "check") await updates.check();
    if (c.task === "custom") await updates.check(true);
    if (c.task === "install") return { error: await updates.install() };
    if (c.task === "restart") updates.restart();
    return { update: updates.state };
  }
  if (c.op === "ambient") {
    if (isStage) {
      desk.reserve(c.motion, performance.now());
      if (client.duet?.leader) client.move({ type: "act", motion: c.motion });
    }
    return {};
  }
  if (c.op === "duet") {
    if (client.pair !== c.pair) return { error: "配对已变更" };
    client.control(c.action, c.request);
    return {};
  }
  if (c.op === "preferences") {
    const next = { ...db.prefs, ...c.patch };
    if (c.patch.autoStart !== undefined) {
      next.autoStart = loginItem(c.patch.autoStart);
      if (next.autoStart !== c.patch.autoStart)
        return { error: "请在 Windows 启动应用中检查 HuaPet" };
    }
    db.set("prefs", next);

    desk.refresh();
    if (
      c.patch.size !== undefined &&
      Object.keys(c.patch).every((k) => k === "size" || k === "autoSize")
    ) {
      panel.webContents.send("size", desk.body.size, next.autoSize);
      return {};
    }
    visibility();
    notify();
    return {};
  }
  if (c.op === "todo") {
    if (c.action === "add") {
      if (!c.text) return { error: "请填写待办内容" };
      db.addTodo(c.text);
    } else if (!c.id) return { error: "找不到这条待办" };
    else if (c.action === "toggle") db.toggleTodo(c.id);
    else db.removeTodo(c.id);
    notify();
    return {};
  }
  if (c.op === "todoApi") {
    if (c.action === "save") {
      const endpoint = c.endpoint?.trim() ?? db.todoApi.endpoint;
      if (endpoint) {
        let url: URL;
        try {
          url = new URL(endpoint);
        } catch {
          throw Error("API 地址无效");
        }
        if (
          !["https:", "http:"].includes(url.protocol) ||
          (url.protocol === "http:" &&
            !["127.0.0.1", "localhost"].includes(url.hostname))
        )
          throw Error("API 仅支持 HTTPS 或本机 HTTP");
      }
      const previous = db.todoApi;
      let key = previous.key;
      if (c.key !== undefined) {
        if (c.key) {
          if (!safeStorage.isEncryptionAvailable())
            throw Error("系统保护存储不可用，无法保存 API 密钥");
          key = safeStorage.encryptString(c.key).toString("base64");
        } else key = undefined;
      }
      db.set("todoApi", { endpoint, key });
      notify();
      return {};
    }
    const endpoint = db.todoApi.endpoint;
    if (!endpoint) throw Error("请先配置 API 地址");
    if (!c.text) throw Error("请填写待办内容");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (db.todoApi.key) {
      try {
        headers.Authorization =
          "Bearer " +
          safeStorage.decryptString(Buffer.from(db.todoApi.key, "base64"));
      } catch {
        throw Error("API 密钥无法解密，请重新保存");
      }
    }
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ text: c.text, action: "add-todo" }),
      signal: AbortSignal.timeout(12000),
    });
    const raw = await response.text();
    if (!response.ok) throw Error("API 请求失败（" + response.status + "）");
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : undefined;
    } catch {
      payload = raw;
    }
    const value =
      typeof payload === "string"
        ? payload
        : payload && typeof payload === "object"
          ? String(
              (payload as { text?: unknown; title?: unknown; task?: unknown })
                .text ??
                (payload as { title?: unknown }).title ??
                (payload as { task?: unknown }).task ??
                c.text,
            )
          : c.text;
    db.addTodo(value.split(/\r?\n/)[0].trim() || c.text);
    notify();
    return {};
  }
  if (c.op === "introSeen") {
    db.set("hookIntro", false);
    notify();
    return {};
  }
  if (c.op === "profile") {
    db.set("profile", { ...db.profile, ...c.patch });
    notify();
    if (client.pair) void client.sync();
    return {};
  }
  if (c.op === "weather") {
    void weather.configure(c.city);
    return {};
  }
  if (c.op === "care") {
    weather.act(c, (pair, text) => client.message(pair, text));
    return {};
  }
  if (c.op === "message") {
    client.message(c.pair, c.text);
    return {};
  }
  if (c.op === "codexManualApprovals") {
    codex.setManualApprovals(c.enabled);
    return {};
  }
  if (c.op === "codexDisplay") {
    codex.setDisplay(c.display);
    return {};
  }
  if (c.op === "codex") {
    await codex.run(c);
    return {};
  }
  // 背景只在打开装扮页或换图时读取，不随常规快照反复发送。
  if (c.op === "backdrop") {
    const key = "wardrobeBackdrop";
    if (c.action === "read")
      return { backdrop: db.get<string | null>(key, null) };
    let backdrop = null;
    if (c.action === "choose") {
      const pick = await dialog.showOpenDialog(panel, {
        title: "选择舞台背景",
        properties: ["openFile"],
        filters: [
          { name: "背景图片", extensions: ["jpg", "jpeg", "png", "webp"] },
        ],
      });
      const path = pick.filePaths[0];
      if (!path) return {};
      if ((await stat(path)).size > maxFile)
        throw Error("背景图片不能超过 10 MiB");
      backdrop = await importBackdrop(await readFile(path));
    }
    db.set(key, backdrop);
    return { backdrop };
  }
  if (c.op === "outfit" || c.op === "skirt") {
    if (c.op === "outfit") db.setOutfit(c.outfit);
    else db.setSkirt(c.skirt);
    notify();
    return {};
  }
  if (c.op === "photo") {
    const card = photograph(snapshot(), Date.now());
    db.set("card", card);
    stage.webContents.send("play", { motion: "camera" });
    notify();
    openPanel(false, true, true);
    return {};
  }
  if (c.op === "card") {
    if (c.action === "save") {
      keepCard(db, c.id);
      notify();
    } else {
      const { card } = album(db);
      if (
        !client.pair ||
        !card ||
        c.id !== card.id ||
        !shareable(card, currentTrip())
      )
        throw Error("本次串门已结束或中转暂不支持合影");
      await client.travel({
        pair: client.pair,
        action: "gift",
        id: card.id,
        hostLook: card.host,
      });
    }
    return {};
  }
  if (c.op === "outing") {
    await client.travel(c.body);
    return {};
  }
  if (c.op === "outingDemo") {
    if (c.start && (client.pair || !client.available))
      throw Error("仅未配对、已唤醒且允许动态时可演示");
    demoAt = c.start ? Date.now() : 0;
    notify();
    return {};
  }
  if (c.op === "state")
    return {
      state: isStage ? stageState(snapshot()) : snapshot(),
      startPage: isStage ? undefined : startPage,
    };
  if (c.op === "engaged") {
    if (isStage) desk.playing = !desk.hidden && c.active;
    return {};
  }
  if (c.op === "footstep") {
    if (isStage && !hosting) desk.footstep(performance.now(), c.direction);
    return {};
  }
  if (c.op === "home" || c.op === "mailbox" || c.op === "album") {
    openPanel(c.op === "mailbox", c.op !== "mailbox", c.op === "album");
    return {};
  }
  if (c.op === "recover") return { error: recoverPet() || undefined };
  if (
    c.op === "press" ||
    c.op === "drag" ||
    c.op === "drop" ||
    c.op === "menu"
  ) {
    if (!isStage) return { error: "不可用" };
    const now = performance.now();
    if (c.op === "press") {
      desk.press(now);
    } else if (c.op === "drag") desk.drag();
    else if (c.op === "drop") {
      const tap =
        desk.pressed &&
        !c.cancel &&
        desk.body.phase !== "held" &&
        !desk.hidden &&
        !locked;
      desk.drop(c.cancel, now);
      if (!tap) notify();
      if (tap && c.click) {
        const action = tapAction(c.click, desk.asleep);
        if (action === "mail") openPanel(true);
        else if (action === "invite") {
          if (client.duet?.mode === "asked") contextMenu(positionMenu());
        } else if (action === "wake") nap();
        else if (action === "codex") openTask();
        else if (desk.parked) desk.reveal();
        else return { wheel: true };
      }
    } else contextMenu();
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
  if (
    c.op === "selectPet" ||
    c.op === "save" ||
    c.op === "art" ||
    c.op === "import"
  ) {
    if (c.op === "selectPet") db.selectPet(c.skin);
    else if (c.op === "save") {
      const p = db.localPet;
      if (p.skin !== c.skin) throw Error("当前角色已切换");
      db.savePet({
        ...p,
        anchor: c.anchor ?? p.anchor,
        displayName: c.name ?? p.displayName,
        outfit: c.outfit ?? p.outfit,
      });
      if (c.name && !c.anchor && !c.outfit) {
        notify();
        return {};
      }
    } else if (c.op === "art" && c.action === "reset") {
      const p = db.localPet;
      if (p.skin !== c.skin) throw Error("当前角色已切换");
      const bindings = { ...p.bindings };
      delete bindings[c.slot];
      db.savePet({ ...p, bindings });
    } else {
      const pick = await dialog.showOpenDialog(panel, {
        buttonLabel:
          c.op === "art" && c.action === "strip"
            ? "应用横条"
            : db.pet.skin === "custom" || db.closet.names?.custom
              ? "替换导入宠物"
              : "导入并使用",
        properties: ["openFile"],
        filters: [
          c.op === "import"
            ? {
                name: "宠物图片或宠物包",
                extensions: ["png", "webp", "petpack"],
              }
            : {
                name: c.action === "atlas" ? "Codex 图集" : "动作横条",
                extensions: ["png", "webp"],
              },
        ],
      });
      const f = pick.filePaths[0];
      if (!f) return {};
      if ((await stat(f)).size > maxFile) throw Error("文件不能超过 10 MiB");
      const data = await readFile(f);
      if (c.op === "import") {
        const pet = await importFile(data, /\.petpack$/i.test(f)).catch(() => {
          throw Error("无法导入，请检查图片尺寸、格式或宠物包清单");
        });
        db.savePet(pet);
      } else if (c.action === "atlas") db.savePet(await importAtlas(data));
      else {
        const p = db.localPet;
        if (p.skin !== c.skin) throw Error("当前角色已切换");
        db.savePet(await bindStrip(p, c.slot, data, c.frames, c.fps));
      }
    }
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
    else doTrick("pat");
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
  if (c.op === "send") client.queue(c.kind, c.pair, undefined, true);
  if (c.op === "open" || c.op === "respond") {
    const m = db.findMail(c.id);
    if (!m) return { error: "找不到这封信" };
    if (c.op === "open") {
      db.put({ ...m, seen: true });
      if (!m.text) void client.present(m, true);
    } else if (m.incoming && m.seen && !m.answer) {
      if (m.mock) {
        db.put({ ...m, answer: c.kind });
        play({ motion: c.kind, exchange: "out", letterId: m.id });
      } else client.queue(c.kind, m.pair, m.id, true);
    }
  }
  if (["enter", "bind", "unlink", "sync", "revoke"].includes(c.op))
    await client.sync();
  notify();
  return {};
}
function makeClient() {
  const sync = new Sync(
    db,
    () => safeStorage.decryptString(Buffer.from(db.get("key", ""), "base64")),
    notify,
    play,
    () => locked || hidden || notificationsBusy(),
  );
  sync.onMode = (share) => {
    if (share && !hidden && !locked) desk.sharePosition();
    if (sync.duet?.mode === "asked" && sync.available) play({ motion: "wave" });
  };
  sync.onMove = (move) => {
    if (move.type === "drag") return;
    if (
      locked ||
      hidden ||
      hosting ||
      desk.asleep ||
      desk.menu ||
      desk.playing ||
      desk.parked ||
      desk.pressed ||
      db.prefs.dnd
    )
      return;
    if (performance.now() < attentionUntil && move.type !== "place") return;
    if (move.type === "act") {
      if (sync.available) play({ motion: move.motion });
    } else desk.follow(move, performance.now());
  };
  return sync;
}
async function start() {
  db = new Local(join(app.getPath("userData"), "home.sqlite"));
  if (app.isPackaged && process.platform === "win32" && profile === "Pajamas") {
    try {
      const autoStart = loginItem(
        db.get("startupConfigured", false) ? undefined : true,
      );
      db.set("prefs", { ...db.prefs, autoStart });
      db.set("startupConfigured", true);
    } catch {
      db.set("prefs", { ...db.prefs, autoStart: false });
    }
  }
  weather = new WeatherCare(db, readWeather, () => {
    notify();
    hintWeather();
  });
  if (!db.get("introduced", false)) db.set("hookIntro", true);
  client = makeClient();
  panel = createWindow(false);
  updates = new DesktopUpdates(
    db,
    DESKTOP_VERSION,
    join(app.getAppPath(), "updates"),
    UPDATE_KEY,
    (state) => {
      if (!quitting && !panel.isDestroyed())
        panel.webContents.send("update", state);
    },
    () => {
      if (!quitting) {
        app.relaunch();
        db.set("reopenAfterUpdate", true);
        app.quit();
      }
    },
  );
  stage = createWindow(true);
  stage.setAlwaysOnTop(true, "screen-saver");
  stage.on("show", () => {
    if (!quitting && !hidden) stage.moveTop();
  });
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
      sync: (m) => client.move(m),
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
  // X11 穿透窗口收不到鼠标移动。静止时补发光标，命中仍由画布像素决定。
  if (linux) {
    let inside = false;
    setInterval(() => {
      if (quitting || desk.hidden || desk.body.phase !== "still") return;
      const p = screen.getCursorScreenPoint();
      const r = stage.getBounds();
      const near =
        p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
      if (inside || near || desk.hovering) desk.publish();
      inside = near;
    }, 32);
  }
  tray = new Tray(join(__dirname, "icon.png"));
  tray.on("click", show);
  codex = new CodexController(db, app.getPath("userData"), {
    notify: () => {
      if (quitting) return;
      refreshTray();
      const tasks = codex.state;
      panel.webContents.send("tasks", tasks);
      stage.webContents.send("tasks", { ...tasks, installed: undefined });
    },
    hint: (scene) => {
      if (
        !locked &&
        !hidden &&
        !db.prefs.dnd &&
        !journey(currentTrip()).visitor &&
        desk.canHint(performance.now(), "codex")
      )
        play(scene, "codex");
    },
    open: (link) =>
      link || linux ? shell.openExternal(link ?? "codex://") : activateCodex(),
    chooseProject: async () =>
      (
        await dialog.showOpenDialog(panel, {
          title: "选择受信任项目根目录",
          properties: ["openDirectory"],
        })
      ).filePaths[0],
    confirm: async (path, command) =>
      (
        await dialog.showMessageBox(panel, {
          type: "question",
          message: "将花伴接入 Codex 并自检？",
          detail: [
            path,
            command,
            command.startsWith("node ")
              ? "使用已检测到的 Node.js。"
              : "使用随花伴提供的独立转发器，无需安装 Node.js。",
            "仅在本机处理提交、提问、审批、停止、中断和退出事件。提问只匹配输入工具，不转发问题正文。接入后请在 Codex 审核。",
          ].join("\n\n"),
          buttons: ["取消", "确认接入"],
          cancelId: 0,
          defaultId: 0,
        })
      ).response === 1,
  });
  if (!LOCAL_ONLY) {
    await codex.restore();
    setInterval(() => codex.tick(), 1000);
  }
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
  if (
    startPage ||
    !db.get("introduced", false) ||
    db.get("reopenAfterUpdate", false)
  ) {
    db.set("reopenAfterUpdate", false);
    panel.show();
    db.set("introduced", true);
  }
  notify();
  const resize = () => {
    desk.refresh();
    notify();
  };
  screen.on("display-removed", resize);
  screen.on("display-metrics-changed", resize);
  powerMonitor.on("lock-screen", () => {
    locked = true;
    visibility();
  });
  powerMonitor.on("unlock-screen", () => {
    locked = false;
    visibility();
    if (!LOCAL_ONLY) void client.sync();
  });
  powerMonitor.on("resume", () => {
    visibility();
    if (!LOCAL_ONLY) {
      void weather.tick();
      void client.sync();
    }
  });
  setInterval(visibility, 1100);
  setInterval(() => {
    if (!quitting && journey(currentTrip()).key !== tripKey) notify();
  }, 500);
  if (!LOCAL_ONLY)
    setInterval(() => {
      const t = client.outing;
      if (
        !quitting &&
        t &&
        !client.running &&
        (t.current || (!client.push && t.mode !== "off"))
      )
        void client.sync();
    }, 5000);
  const checkAutomatic = () => {
    if (!quitting && app.isPackaged) void updates.automatic();
  };
  if (!LOCAL_ONLY) {
    setTimeout(checkAutomatic, 5000);
    setInterval(checkAutomatic, 6 * 3600 * 1000);
  }
  // 移动时由可见舞台的刷新回调驱动，失焦或沉睡时由低频计时器兜底。
  let lastPulse = 0;
  ipcMain.on("stage-pulse", (e) => {
    if (e.sender !== stage.webContents || quitting) return;
    const now = performance.now();
    if (now - lastPulse < 3) return;
    lastPulse = now;
    desk.tick(now, hosting || client.duet?.leader === false);
  });
  setInterval(() => {
    const now = performance.now();
    if (!quitting && now - lastPulse > 45)
      desk.tick(now, hosting || client.duet?.leader === false);
  }, 50);
  if (!LOCAL_ONLY) {
    void weather.tick();
    setInterval(() => {
      if (weather.state()) notify();
      void weather.tick();
      hintWeather();
      void client.sync();
    }, 60000);
    client.connect();
    void client.sync();
  }
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => panel && show());
  app.on("before-quit", () => {
    quitting = true;
    codex?.stop();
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
