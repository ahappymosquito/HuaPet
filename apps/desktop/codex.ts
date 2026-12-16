// 本机 Hook 配置合并、会话事件传输与自检。仅在用户显式操作时写 Codex 配置。
import { createServer, type Server } from "node:net";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  mkdirSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { spawn } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { hookEvents, signal, type Signal } from "./tasks";

export function hookSource(pipe: string) {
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
    "    const packet = JSON.stringify({ event:e.hook_event_name, session:e.session_id, turn:e.turn_id ?? undefined, at, reply:!!e.last_assistant_message });",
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
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + randomUUID() + ".tmp";
  writeFileSync(temp, content, { flag: "wx", mode: 0o600 });
  try {
    if (read(file) !== old) throw Error("配置已变化，请重新检查");
    renameSync(temp, file);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
}
export class CodexBridge {
  private server?: Server;
  private readonly helper: string;
  private readonly source: string;
  readonly command: string;
  constructor(
    private pipe: string,
    dir: string,
    private onEvent: (e: Signal) => void,
  ) {
    this.helper = join(dir, "huapet-codex-v1.cjs");

    this.source = hookSource(pipe);
    this.command = 'node "' + this.helper + '"';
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
  edit(file: string, install: boolean) {
    if (/["%$\r\n]/.test(this.helper)) throw Error("配置路径包含不支持的字符");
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
      const entries = rules[event] ?? [];
      if (!Array.isArray(entries)) throw Error("原有 Hook 列表无法合并");
      // 极短的 CLI 轮次会在后台 Hook 完成前退出。同步转发只写本机管道，不等待界面。
      const match = {
        hooks: [{ type: "command", command: this.command, timeout: 2 }],
      };
      const ours = (v: unknown) => isDeepStrictEqual(v, match);
      if (
        entries.some(
          (x) => !ours(x) && JSON.stringify(x).includes("huapet-codex-v1.cjs"),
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
    const saved = read(this.helper);
    if (install && saved !== undefined && saved !== this.source)
      throw Error("本机 Hook 脚本已修改，未覆盖");
    if (install && !saved) write(this.helper, undefined, this.source);
    if (changed) write(file, old, JSON.stringify(doc, null, 2) + "\n");
    if (!install && saved === this.source) unlinkSync(this.helper);
  }
  async probe() {
    if (!this.listening || read(this.helper) !== this.source)
      throw Error("请先安装并启用花伴 Hook");
    await new Promise<void>((resolve, reject) => {
      const p = spawn("node", [this.helper], {
        windowsHide: true,
        timeout: 3000,
        stdio: ["pipe", "ignore", "ignore"],
      });
      p.on("error", () =>
        reject(Error("未找到 Node.js，请安装 Node.js 24 并重新启动花伴")),
      );
      p.on("close", (code) =>
        code === 0 ? resolve() : reject(Error("本机脚本执行失败")),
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
