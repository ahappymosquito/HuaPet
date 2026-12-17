// 汇总本机 Hook 和人工审批状态并自动收起中断提示，按优先级生成桌宠提示，并为显式选择的任务提供链接。
import { z } from "zod";
export const lifecycleEvents = [
  "UserPromptSubmit",
  "PermissionRequest",
  "Stop",
  "Interrupt",
  "SessionEnd",
] as const;
export const hookEvents = [
  ...lifecycleEvents,
  "PreToolUse",
  "PostToolUse",
] as const;
export const displayModes = ["status", "count", "off"] as const;
export type TaskDisplay = (typeof displayModes)[number];
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
export const signal = z
  .object({
    event: z.enum(hookEvents),
    session: id,
    turn: id.optional(),
    at: z.int().nonnegative(),
    reply: z.boolean(),
    manual: z.literal(true).optional(),
  })
  .strict()
  .refine((e) => e.event === "SessionEnd" || !!e.turn);
export type Signal = z.infer<typeof signal>;
export const statusNames = {
  waiting: "请确认审批",
  input: "等你回复",
  reply: "有回复",
  working: "处理中",
  unknown: "状态待确认",
  stopped: "已停止",
  interrupted: "已中断",
};
export const hookScenes = [
  {
    event: "UserPromptSubmit",
    status: "working",
    scene: { motion: "code", slot: "running" },
    detail: "提交任务，噜噜敲键盘。",
  },
  {
    event: "PreToolUse",
    status: "input",
    scene: { motion: "wave", slot: "waiting" },
    detail: "需要你回答问题，噜噜挥爪。",
  },
  {
    event: "PermissionRequest",
    status: "waiting",
    scene: { motion: "wave", slot: "waiting" },
    detail: "需要审批，噜噜挥爪。",
  },
  {
    event: "Stop",
    status: "reply",
    scene: { motion: "read", slot: "review" },
    detail: "任务结束且有回复，噜噜读绘本。",
  },
] as const;
export type Task = {
  key: number;
  status: keyof typeof statusNames;
  at: number;
};
export type CodexState = {
  display?: TaskDisplay;
  manualApprovals?: boolean;
  runtime?: import("./codex").Runtime;
  linux?: boolean;
  enabled: boolean;
  listening: boolean;
  installed?: string;
  last?: number;
  tasks: Task[];
  note?: string;
};
export function taskNotice(state?: CodexState) {
  if (!state?.enabled || !state.tasks.length || state.display === "off") return;
  const count = state.tasks.length;
  const { status } = state.tasks[0];
  const urgent = status === "waiting" || status === "input";
  const label =
    state.display === "count"
      ? ""
      : (count > 1 ? count + " 项 · " : "") + statusNames[status];
  return { count, label, urgent };
}
type Entry = Task & {
  turn: string;
  retired: Set<string>;
  ignored: boolean;
  terminal: boolean;
};
const rank = Object.keys(statusNames);
function stale(status: Task["status"], age: number) {
  return status === "waiting"
    ? age > 60000
    : (status === "working" || status === "input") && age > 900000;
}
export class TaskBoard {
  private seq = 0;
  private sessions = new Map<string, Entry>();
  private closed = new Map<string, number>();
  clear() {
    this.sessions.clear();
    this.closed.clear();
  }
  list(now = Date.now()): Task[] {
    return (
      [...this.sessions.values()]
        // 留下已结束轮次的标记，防止迟到的 Hook 把任务重新唤醒。
        .filter(
          (t) =>
            !t.ignored && (t.status !== "interrupted" || now - t.at < 5000),
        )
        .map(({ key, status, at }) => {
          if (stale(status, now - at)) status = "unknown";
          return { key, status, at };
        })
        .sort(
          (a, b) =>
            rank.indexOf(a.status) - rank.indexOf(b.status) ||
            b.at - a.at ||
            a.key - b.key,
        )
    );
  }
  clearWaiting() {
    for (const task of this.sessions.values())
      if (task.status === "waiting") task.status = "working";
  }
  ignore(key: number) {
    for (const item of this.sessions.values())
      if (item.key === key) item.ignored = true;
  }
  // 参数只能是当前表的临时编号，不能让渲染进程传入 URL。
  link(key: number) {
    for (const [session, t] of this.sessions)
      if (t.key === key && !t.ignored) {
        if (
          !/^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|thr_[\w-]+)$/i.test(
            session,
          )
        )
          return;
        return "codex://threads/" + session;
      }
  }
  receive(e: Signal) {
    const { session, event, at, turn } = e;
    const old = this.sessions.get(session);
    if (at <= (this.closed.get(session) ?? -1) || (old && at < old.at)) return;
    if (event === "SessionEnd") {
      this.sessions.delete(session);
      this.closed.set(session, at);
      if (this.closed.size > 256)
        this.closed.delete(this.closed.keys().next().value!);
      return;
    }
    if (!turn || old?.retired.has(turn)) return;
    const same = old?.turn === turn;
    if (old && !same && event !== "UserPromptSubmit") return;
    if (event === "PostToolUse" && (!same || old.status !== "input")) return;
    const status =
      event === "Stop"
        ? e.reply
          ? "reply"
          : "stopped"
        : event === "Interrupt"
          ? "interrupted"
          : event === "PermissionRequest"
            ? "waiting"
            : event === "PreToolUse"
              ? "input"
              : "working";
    if (
      same &&
      (old.terminal ||
        event === "UserPromptSubmit" ||
        (old.status === status && !stale(status, at - old.at)))
    )
      return;
    const retired = old?.retired ?? new Set<string>();
    if (old && !same) retired.add(old.turn);
    if (retired.size > 64) retired.delete(retired.values().next().value!);
    if (!old && this.sessions.size >= 128)
      this.sessions.delete(this.sessions.keys().next().value!);
    const entry = {
      key: old?.key ?? ++this.seq,
      turn,
      retired,
      at,
      status,
      ignored: same && !!old?.ignored,
      terminal: event === "Stop" || event === "Interrupt",
    } satisfies Entry;
    this.sessions.set(session, entry);
    if (!entry.ignored) return status;
  }
}
