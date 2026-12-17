// 检测本机 Node.js，登记生命周期与提问规则，过滤自动审批并管理跨平台转发与自检。
import { createServer, type Server } from "node:net";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  mkdirSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { execFile, spawn } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { hookEvents, signal, type Signal } from "./tasks";

declare const HOOK_EXE: string;
export type Runtime = "node" | "exe" | "electron";
export function linuxHookCommand(file: string, executable?: string) {
  const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
  const command = executable
    ? "ELECTRON_RUN_AS_NODE=1 " + quote(executable)
    : "node";
  return command + " " + quote(file);
}
export function detectRuntime(): Promise<Runtime> {
  return new Promise((resolve) => {
    execFile(
      "node",
      ["--version"],
      { windowsHide: true, timeout: 2000, maxBuffer: 512 },
      (err, stdout) => {
        const major = /^v(\d+)\.\d+\.\d+$/.exec(stdout.trim())?.[1];
        resolve(
          !err && Number(major) >= 24
            ? "node"
            : process.platform === "linux"
              ? "electron"
              : "exe",
        );
      },
    );
  });
}
function binary() {
  return typeof HOOK_EXE === "string"
    ? Buffer.from(HOOK_EXE, "base64")
    : readFileSync(join("dist", "HuaPetHook.exe"));
}
const digest = (data: Buffer) =>
  createHash("sha256").update(data).digest("hex");

// 异步提问工具在用户回答前就返回，不能用它的 PostToolUse 解除提醒。
const questionMatchers = {
  PreToolUse:
    "^(request_user_input|request_user_input_async|message_user__request_user_input|mcp__message_user__request_user_input)$",
  PostToolUse:
    "^(request_user_input|message_user__request_user_input|mcp__message_user__request_user_input)$",
};
export function hookSource(pipe: string, legacy = false) {
  return [
    "// HuaPet: forward only local lifecycle identifiers. Never forward chat or tool text.",
    "const net = require('node:net');",
    "let input = '';",
    "const at = Date.now();",
    "const timer = setTimeout(() => process.exit(0), 850);",
    "process.stdin.setEncoding('utf8');",
    "process.stdin.on('data', part => { if (input.length + part.length > 4194304) process.exit(0); input += part; });",
    "process.stdin.on('end', () => {",
    "  try {",
    "    const e = JSON.parse(input);",
    "    if (e.agent_id || e.agent_type) return;",
    ...(legacy
      ? []
      : [
          "    const tools = " + JSON.stringify(questionMatchers) + ";",
          "    const name = e.hook_event_name;",
          "    if (Object.hasOwn(tools, name) && (typeof e.tool_name !== 'string' || !new RegExp(tools[name]).test(e.tool_name))) return;",
        ]),
    ...(legacy
      ? [
          "    const packet = JSON.stringify({ event:e.hook_event_name, session:e.session_id, turn:e.turn_id ?? undefined, at, reply:!!e.last_assistant_message });",
        ]
      : [
          "    const approval = name === 'PermissionRequest';",
          "    if (approval && (e.approvals_reviewer === 'auto_review' || ['dontAsk', 'bypassPermissions'].includes(e.permission_mode))) return;",
          "    const manual = approval && e.approvals_reviewer === 'user' ? true : undefined;",
          "    const packet = JSON.stringify({ event:e.hook_event_name, session:e.session_id, turn:e.turn_id ?? undefined, at, manual, reply:!!e.last_assistant_message });",
        ]),
    "    if (packet.length > 1024) return;",
    "    const socket = net.createConnection(" + JSON.stringify(pipe) + ");",
    "    socket.on('error', () => socket.destroy());",
    "    socket.on('connect', () => socket.end(packet));",
    "    socket.on('close', () => clearTimeout(timer));",
    "  } catch {}",
    "});",
    "timer.unref();",
    "",
  ].join("\n");
}
type HookDoc = { hooks?: Record<string, unknown[]> };
const object = (v: unknown) =>
  v !== null && typeof v === "object" && !Array.isArray(v);
function read(file: string) {
  return existsSync(file) ? readFileSync(file, "utf8") : undefined;
}
function write(file: string, old: string | undefined, content: string) {
  replace(
    file,
    old === undefined ? undefined : Buffer.from(old),
    Buffer.from(content),
  );
}
function replace(file: string, old: Buffer | undefined, content: Buffer) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + randomUUID() + ".tmp";
  writeFileSync(temp, content, { flag: "wx", mode: 0o600 });
  try {
    if (existsSync(file) ? !old?.equals(readFileSync(file)) : old !== undefined)
      throw Error("配置已变化，请重新检查");
    renameSync(temp, file);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
}
export class CodexBridge {
  private server?: Server;
  private readonly source: string;
  runtime: Runtime = "node";
  private get helper() {
    return join(
      this.dir,
      this.runtime !== "exe" ? "huapet-codex-v1.cjs" : "HuaPetHook.exe",
    );
  }
  private get channel() {
    const channel = this.pipe.split("huapet-").at(-1)!;
    if (!/^[a-f0-9-]{36}$/i.test(channel)) throw Error("花伴通道无效");
    return channel;
  }
  get command() {
    if (process.platform === "linux")
      return linuxHookCommand(
        this.helper,
        this.runtime === "electron" ? process.execPath : undefined,
      );
    return this.runtime !== "exe"
      ? 'node "' + this.helper + '"'
      : 'cmd.exe /d /c call "' + this.helper + '" ' + this.channel;
  }
  constructor(
    private pipe: string,
    private dir: string,
    private onEvent: (e: Signal) => void,
  ) {
    this.source = hookSource(pipe);
  }
  get listening() {
    return this.server?.listening === true;
  }
  async start() {
    if (this.listening) return;
    const server = (this.server = createServer((s) => {
      let text = "";
      s.setTimeout(1200, () => s.destroy());
      s.on("error", () => s.destroy());
      s.on("data", (data) => {
        text += data.toString();
        if (text.length > 1024) s.destroy();
      });
      s.on("end", () => {
        if (this.server !== server || text.length > 1024) return;
        let raw: unknown;
        try {
          raw = JSON.parse(text);
        } catch {
          return;
        }
        const check = signal.safeParse(raw);
        if (check.success && Math.abs(Date.now() - check.data.at) < 60000)
          this.onEvent(check.data);
      });
    }));
    server.maxConnections = 8;
    await new Promise<void>((resolve, reject) => {
      server.on("error", () => {
        if (this.server === server) this.server = undefined;
        reject(Error("本机接收失败，请重新启用"));
      });
      server.listen(this.pipe, resolve);
    });
  }
  stop() {
    this.server?.close();
    this.server = undefined;
  }
  private match(event: Signal["event"], command = this.command) {
    return {
      ...(event === "PreToolUse" || event === "PostToolUse"
        ? { matcher: questionMatchers[event] }
        : {}),
      hooks: [{ type: "command", command, timeout: 2 }],
    };
  }
  registered(file: string, events: readonly Signal["event"][] = hookEvents) {
    try {
      const rules = JSON.parse(
        read(file)?.replace(/^\uFEFF/, "") || "{}",
      ).hooks;
      return events.every(
        (event) =>
          Array.isArray(rules?.[event]) &&
          rules[event].some((item: unknown) =>
            isDeepStrictEqual(item, this.match(event)),
          ),
      );
    } catch {
      return false;
    }
  }
  // 只更新上次由花伴写入且内容未被外部修改的副本，保持已审核命令的路径稳定。
  prepare(previous?: string) {
    const next = this.runtime !== "exe" ? Buffer.from(this.source) : binary();
    const saved = existsSync(this.helper)
      ? readFileSync(this.helper)
      : undefined;
    if (!saved?.equals(next)) {
      if (
        saved &&
        digest(saved) !== previous &&
        !(
          this.runtime !== "exe" &&
          saved.equals(Buffer.from(hookSource(this.pipe, true)))
        )
      )
        throw Error("本机 Hook 文件已修改，未覆盖");
      replace(this.helper, saved, next);
    }
    return digest(next);
  }
  edit(
    file: string,
    install: boolean,
    previous?: string,
    previousCommand?: string,
  ) {
    if (/["%$!`\r\n]/.test(this.helper))
      throw Error("配置路径包含不支持的字符");
    const old = read(file);
    if (!install && old === undefined) return;
    let doc: HookDoc;
    try {
      doc = JSON.parse((old ?? "{}").replace(/^\uFEFF/, ""));
    } catch {
      throw Error("原 hooks.json 不是有效 JSON，未写入");
    }
    if (!object(doc) || (doc.hooks !== undefined && !object(doc.hooks)))
      throw Error("原有 Hook 配置格式无法合并");
    const rules = (doc.hooks ??= {});
    let changed = false;
    for (const event of hookEvents) {
      let entries = rules[event] ?? [];
      if (!Array.isArray(entries)) throw Error("原有 Hook 列表无法合并");
      if (previousCommand && install) {
        const oldRule = this.match(event, previousCommand);
        const kept = entries.filter(
          (item) => !isDeepStrictEqual(item, oldRule),
        );
        if (kept.length !== entries.length) {
          rules[event] = entries = kept;
          changed = true;
        }
      }
      // 极短的 CLI 轮次会在后台 Hook 完成前退出。同步转发只写本机管道，不等待界面。
      const match = this.match(event);
      const ours = (v: unknown) => isDeepStrictEqual(v, match);
      if (
        entries.some(
          (x) =>
            !ours(x) &&
            /huapet-codex-v1\.cjs|HuaPetHook\.exe/i.test(JSON.stringify(x)),
        )
      )
        throw Error("发现其他或已修改的花伴 Hook，请先检查配置");
      if (install && !entries.some(ours)) {
        rules[event] = [...entries, match];
        changed = true;
      }
      if (!install && entries.some(ours)) {
        rules[event] = entries.filter((x) => !ours(x));
        if (!rules[event].length) delete rules[event];
        changed = true;
      }
    }
    const hash = install ? this.prepare(previous) : undefined;
    if (changed) write(file, old, JSON.stringify(doc, null, 2) + "\n");
    if (!install && existsSync(this.helper)) {
      const saved = readFileSync(this.helper);
      if (
        digest(saved) === previous ||
        saved.equals(
          this.runtime !== "exe" ? Buffer.from(this.source) : binary(),
        )
      )
        unlinkSync(this.helper);
    }
    return hash;
  }
  async probe() {
    if (
      !this.listening ||
      !existsSync(this.helper) ||
      !readFileSync(this.helper).equals(
        this.runtime !== "exe" ? Buffer.from(this.source) : binary(),
      )
    )
      throw Error("请先安装并启用花伴 Hook");
    await new Promise<void>((resolve, reject) => {
      const p = spawn(
        this.runtime === "electron"
          ? process.execPath
          : this.runtime === "node"
            ? "node"
            : this.helper,
        this.runtime !== "exe" ? [this.helper] : [this.channel],
        {
          windowsHide: true,
          env:
            this.runtime === "electron"
              ? { ...process.env, ELECTRON_RUN_AS_NODE: "1" }
              : process.env,
          timeout: 3000,
          stdio: ["pipe", "ignore", "ignore"],
        },
      );
      p.on("error", () => reject(Error("转发器不可用，请重新接入 Codex")));
      p.on("close", (code) =>
        code === 0 ? resolve() : reject(Error("本机转发器执行失败")),
      );
      p.stdin.on("error", () => {});
      p.stdin.end(
        JSON.stringify({
          hook_event_name: "SessionEnd",
          session_id: "huapet_probe",
        }),
      );
    });
  }
}
