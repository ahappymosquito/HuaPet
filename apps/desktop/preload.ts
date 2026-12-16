// 只向本地页面提供结构化命令和展示事件。
import { contextBridge, ipcRenderer } from "electron";
import type { Bridge } from "./model";
const bridge: Bridge = {
  pulse: () => ipcRenderer.send("stage-pulse"),
  run: (c) => ipcRenderer.invoke("command", c),
  listen: (f) => void ipcRenderer.on("state", (_, s) => f(s)),
  play: (f) => void ipcRenderer.on("play", (_, s) => f(s)),
  inbox: (f) => void ipcRenderer.on("inbox", () => f()),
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
