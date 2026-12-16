// 管理花伴 Hook 的安装与监听，将真实任务状态映射到桌宠动作和对话跳转。
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { homedir } from "node:os";
import type { Local } from "./local";
import type { Command, Scene } from "./model";
import { CodexBridge } from "./codex";
import {
  TaskBoard,
  type CodexState,
  clickTarget,
  hookScenes,
  resolveClick,
} from "./tasks";

type Host = {
  notify(): void;
  hint(scene: Scene): void;
  open(url: string): Promise<void>;
  chooseProject(): Promise<string | undefined>;
  confirm(path: string, command: string): Promise<boolean>;
};
export class CodexController {
  private board = new TaskBoard();
  private bridge: CodexBridge;
  private last?: number;
  private note?: string;
  private checked = false;
  private changing = false;
  private pressed?: ReturnType<typeof clickTarget>;
  private enabled = false;
  private installed?: string;
  private display = "";
  constructor(
    private db: Local,
    dir: string,
    private host: Host,
  ) {
    const channel = db.get("codexPipe", "") || randomUUID();
    db.set("codexPipe", channel);
    this.installed = db.get("codexHooks", "") || undefined;
    this.bridge = new CodexBridge(
      "\\\\.\\pipe\\huapet-" + channel,
      dir,
      (e) => {
        if (!this.enabled) return;
        if (e.session === "huapet_probe") {
          this.checked = true;
          return;
        }
        this.last = Date.now();
        this.note = undefined;
        const status = this.board.receive(e);
        const top = this.board.list()[0];
        if (status && top?.at === e.at && top.status === status) {
          const example = hookScenes.find((item) => item.status === status);
          if (example) host.hint(example.scene);
        }
        this.display = JSON.stringify(this.board.list());
        host.notify();
      },
    );
  }
  get state(): CodexState {
    return {
      enabled: this.enabled,
      listening: this.bridge.listening,
      installed: this.installed,
      last: this.last,
      tasks: this.board.list(),
      note: this.note,
    };
  }
  async restore() {
    if (this.db.get("codexEnabled", false)) {
      try {
        await this.bridge.start();
        this.enabled = true;
      } catch {
        this.note = "启动接收失败，请重新启用";
      }
    }
  }
  tick() {
    if (!this.enabled) return;
    const display = JSON.stringify(this.board.list());
    if (display !== this.display) {
      this.display = display;
      this.host.notify();
    }
  }
  stop() {
    this.bridge.stop();
    this.enabled = false;
    this.last = undefined;
    this.board.clear();
    this.pressed = undefined;
  }
  press() {
    this.pressed = this.enabled ? clickTarget(this.board.list()) : undefined;
  }
  click() {
    const target = resolveClick(this.pressed, this.board.list());
    this.pressed = undefined;
    return target;
  }
  async open(key?: number) {
    const link = this.board.link(key);
    if (!link) throw Error("无法定位这条对话，可从菜单新建对话");
    try {
      await this.host.open(link);
    } catch {
      throw Error("无法打开 Codex，请检查桌面应用及协议关联");
    }
  }
  async run(c: Extract<Command, { op: "codex" }>) {
    if (this.changing) throw Error("请等待上次设置完成");
    if (c.task === "open") return this.open(c.key);
    if (c.task === "ignore" && c.key) {
      this.board.ignore(c.key);
      this.host.notify();
      return;
    }
    this.changing = true;
    try {
      if (c.task === "user" || c.task === "project") {
        const root =
          c.task === "user"
            ? process.env.CODEX_HOME || join(homedir(), ".codex")
            : await this.host.chooseProject();
        if (!root) return;
        const path =
          c.task === "user"
            ? join(root, "hooks.json")
            : join(root, ".codex", "hooks.json");
        if (this.installed && path !== this.installed)
          throw Error("请先移除原有花伴 Hook，再更换范围");
        if (!(await this.host.confirm(path, this.bridge.command))) return;
        this.bridge.edit(path, true);
        this.installed = path;
        this.db.set("codexHooks", path);
      }
      if (c.task === "remove" || c.task === "disable") {
        if (c.task === "remove" && this.installed) {
          this.bridge.edit(this.installed, false);
          this.installed = undefined;
          this.db.set("codexHooks", "");
        }
        this.db.set("codexEnabled", false);
        this.stop();
        this.note = undefined;
      } else if (c.task === "probe") {
        this.checked = false;
        await this.bridge.probe();
        if (!this.checked)
          throw Error("未收到自检消息，请检查 Node.js 和本机接收状态");
        this.note = "本机通道正常。实际任务需在 Codex 中审核 Hook。";
      } else {
        await this.bridge.start();
        this.enabled = true;
        this.db.set("codexEnabled", true);
        this.note = this.installed
          ? "请在 Codex 审核花伴 Hook，然后提交一条新任务。"
          : "接收已开启，请安装 Hook。";
      }
    } finally {
      this.changing = false;
      this.host.notify();
    }
  }
}
