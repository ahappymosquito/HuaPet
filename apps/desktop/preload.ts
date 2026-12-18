// 只向本地页面提供结构化命令、更新状态、小窝、合影与信箱定位事件，任务和图集分开发送。
import { contextBridge, ipcRenderer } from "electron";
import type { Bridge } from "./model";
const bridge: Bridge = {
  pulse: () => ipcRenderer.send("stage-pulse"),
  size: (f) => void ipcRenderer.on("size", (_, size, auto) => f(size, auto)),
  run: (c) => ipcRenderer.invoke("command", c),
  update: (f) => void ipcRenderer.on("update", (_, info) => f(info)),
  listen: (f) => void ipcRenderer.on("state", (_, s) => f(s)),
  tasks: (f) => void ipcRenderer.on("tasks", (_, s) => f(s)),
  play: (f) => void ipcRenderer.on("play", (_, s) => f(s)),
  home: (f) => void ipcRenderer.on("home", (_, album) => f(album)),
  inbox: (f) => void ipcRenderer.on("inbox", (_, id) => f(id)),
  body: (fn) => {
    const update = (
      _: Electron.IpcRendererEvent,
      body: Parameters<typeof fn>[0],
    ) => fn(body);
    ipcRenderer.on("body", update);
    ipcRenderer.send("body-ready");
    return () => {
      ipcRenderer.removeListener("body", update);
    };
  },
  hit: (inside) => ipcRenderer.send("hit", inside),
};
contextBridge.exposeInMainWorld("pet", bridge);
