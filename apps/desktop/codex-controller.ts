// 通过 Windows 管道或 Linux 本机套接字接入 Codex Hook，过滤非人工审批并管理本机提醒，区分唤起应用和显式跳转任务。
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { homedir } from "node:os";
import type { Local } from "./local";
import type { Command, Scene } from "./model";
import { CodexBridge, detectRuntime } from "./codex";
import {
  TaskBoard,
  type CodexState,
  type TaskDisplay,
  hookScenes,
  lifecycleEvents,
} from "./tasks";

type Host = {
  notify(): void;
  hint(scene: Scene): void;
  open(url?: string): Promise<void>;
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
  private mode: TaskDisplay;
  private manualApprovals: boolean;
  private legacy = false;
  private enabled = false;
  private installed?: string;
  private display = "";
  constructor(
    private db: Local,
    dir: string,
    private host: Host,
  ) {
    const channel = db.get("codexPipe", "") || randomUUID();
    this.manualApprovals = db.get("codexManualApprovals", false);
    this.mode = db.get<TaskDisplay>("codexDisplay", "status");
    db.set("codexPipe", channel);
    this.installed = db.get("codexHooks", "") || undefined;
    this.bridge = new CodexBridge(
      (process.platform === "linux" ? "\0huapet-" : "\\\\.\\pipe\\huapet-") +
        channel,
      dir,
      (e) => {
        if (!this.enabled) return;
        if (e.session === "huapet_probe") {
          this.checked = true;
          return;
        }
        // PermissionRequest 发生在审核前，未标明审核人时不推断用户正在等待。
        if (
          e.event === "PermissionRequest" &&
          !e.manual &&
          !this.manualApprovals
        )
          return;
        this.last = Date.now();
        this.note = undefined;
        const status = this.board.receive(e);
        const tasks = this.board.list();
        const top = tasks[0];
        if (
          this.mode !== "off" &&
          status &&
          top?.at === e.at &&
          top.status === status
        ) {
          const example = hookScenes.find((item) => item.status === status);
          if (example) host.hint(example.scene);
        }
        this.display = JSON.stringify(tasks);
        host.notify();
      },
    );
    const runtime = db.get<string>("codexRuntime", "node");
    if (process.platform === "linux" && runtime === "electron")
      this.bridge.runtime = "electron";
    if (process.platform === "win32" && runtime === "exe")
      this.bridge.runtime = "exe";
  }
  get state(): CodexState {
    return {
      linux: process.platform === "linux",
      enabled: this.enabled,
      display: this.mode,
      manualApprovals: this.manualApprovals,
      listening: this.bridge.listening,
      installed: this.installed,
      runtime: this.installed ? this.bridge.runtime : undefined,
      last: this.last,
      ...this.board.snapshot(),
      note: this.legacy
        ? "原有提醒已保留。请点击「重新接入并自检」，在 Codex 审核新增的提问规则。"
        : this.note,
    };
  }
  async restore() {
    if (this.db.get("codexEnabled", false)) {
      try {
        if (this.installed) {
          if (!this.bridge.registered(this.installed)) {
            if (!this.bridge.registered(this.installed, lifecycleEvents))
              throw Error("原有登记不完整，请点击重新接入");
            this.legacy = true;
          } else {
            this.db.set(
              "codexHelperHash",
              this.bridge.prepare(this.db.get("codexHelperHash", "")),
            );
          }
        }
        await this.bridge.start();
        this.enabled = true;
      } catch (err) {
        this.note =
          err instanceof Error && /^[\u4e00-\u9fff]/.test(err.message)
            ? err.message
            : "启动接收失败，请重新接入";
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
  }
  setManualApprovals(enabled: boolean) {
    this.manualApprovals = enabled;
    this.db.set("codexManualApprovals", enabled);
    if (!enabled) this.board.clearWaiting();
    this.host.notify();
  }
  setDisplay(mode: TaskDisplay) {
    this.db.set("codexDisplay", mode);
    this.mode = mode;
    this.host.notify();
  }
  async open(key?: number) {
    const target = key === undefined ? undefined : this.board.target(key);
    if (key !== undefined && !target)
      throw Error("无法定位这条对话，可直接打开 Codex 查看");
    try {
      await this.host.open(target?.link);
    } catch {
      throw Error("无法打开 Codex，请检查桌面应用及协议关联");
    }
    if (target?.dismissReply()) {
      this.display = JSON.stringify(this.board.list());
      this.host.notify();
    }
  }
  private async probe() {
    this.checked = false;
    await this.bridge.probe();
    if (!this.checked) throw Error("未收到自检消息，请检查本机接收状态");
    this.note = "本机通道正常。实际任务需在 Codex 中审核 Hook。";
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
      const connect =
        c.task === "connect" || c.task === "user" || c.task === "project";
      if (connect) {
        let path = this.installed;
        if (c.task === "project") {
          const root = await this.host.chooseProject();
          if (!root) return;
          path = join(root, ".codex", "hooks.json");
        } else if (c.task === "user" || !path) {
          path = join(
            process.env.CODEX_HOME || join(homedir(), ".codex"),
            "hooks.json",
          );
        }
        if (this.installed && path !== this.installed)
          throw Error("请先移除原有花伴 Hook，再更换范围");
        const available = await detectRuntime();
        const before = this.bridge.runtime;
        // 已审核的独立转发器保持原命令。原 Node.js 不再可用时，确认后仅替换花伴的规则。
        const switchRuntime =
          this.installed && before === "node" && available !== "node";
        const previousCommand = switchRuntime ? this.bridge.command : undefined;
        if (!this.installed || switchRuntime) this.bridge.runtime = available;
        let hash: string | undefined;
        try {
          if (
            !this.bridge.registered(path) &&
            !(await this.host.confirm(path, this.bridge.command))
          )
            return;
          hash = this.bridge.edit(
            path,
            true,
            switchRuntime ? undefined : this.db.get("codexHelperHash", ""),
            previousCommand,
          );
        } finally {
          if (!hash) this.bridge.runtime = before;
        }
        this.installed = path;
        this.legacy = false;
        this.db.set("codexHooks", path);
        this.db.set("codexRuntime", this.bridge.runtime);
        this.db.set("codexHelperHash", hash);
      }
      if (c.task === "remove" || c.task === "disable") {
        if (c.task === "remove" && this.installed) {
          this.bridge.edit(
            this.installed,
            false,
            this.db.get("codexHelperHash", ""),
          );
          this.installed = undefined;
          this.legacy = false;
          this.db.set("codexHooks", "");
          this.db.set("codexHelperHash", "");
        }
        this.db.set("codexEnabled", false);
        this.stop();
        this.note = undefined;
      } else if (c.task === "probe") {
        if (!this.installed || !this.bridge.registered(this.installed))
          throw Error("花伴 Hook 登记不完整，请重新接入");
        await this.probe();
      } else {
        await this.bridge.start();
        this.enabled = true;
        this.db.set("codexEnabled", true);
        this.note = this.installed
          ? "请在 Codex 审核花伴 Hook，然后提交一条新任务。"
          : "接收已开启，请安装 Hook。";
        if (connect) await this.probe();
      }
    } finally {
      this.changing = false;
      this.host.notify();
    }
  }
}
