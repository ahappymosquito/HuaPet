// 汇总本机 Hook 运行方式与任务状态，为真实提醒和配对演示提供统一动作映射。
import { z } from "zod";
export const hookEvents = [
  "UserPromptSubmit",
  "PermissionRequest",
  "Stop",
  "Interrupt",
  "SessionEnd",
] as const;
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
export const signal = z
  .object({
    event: z.enum(hookEvents),
    session: id,
    turn: id.optional(),
    at: z.int().nonnegative(),
    reply: z.boolean(),
  })
  .strict()
  .refine((e) => e.event === "SessionEnd" || !!e.turn);
export type Signal = z.infer<typeof signal>;
export const statusNames = {
  waiting: "请查看审批",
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
  runtime?: "node" | "exe";
  enabled: boolean;
  listening: boolean;
  installed?: string;
  last?: number;
  tasks: Task[];
  note?: string;
};
type Entry = Task & {
  turn: string;
  retired: Set<string>;
  ignored: boolean;
  terminal: boolean;
};
const rank = Object.keys(statusNames);
export class TaskBoard {
  private seq = 0;
  private sessions = new Map<string, Entry>();
  private closed = new Map<string, number>();
  clear() {
    this.sessions.clear();
    this.closed.clear();
  }
  list(now = Date.now()): Task[] {
    return [...this.sessions.values()]
      .filter((t) => !t.ignored)
      .map(({ key, status, at }) => {
        if (
          now - at > (status === "waiting" ? 60000 : 900000) &&
          (status === "working" || status === "waiting")
        )
          status = "unknown";
        return { key, status, at };
      })
      .sort(
        (a, b) =>
          rank.indexOf(a.status) - rank.indexOf(b.status) ||
          b.at - a.at ||
          a.key - b.key,
      );
  }
  ignore(key: number) {
    for (const item of this.sessions.values())
      if (item.key === key) item.ignored = true;
  }
  // 参数只能是当前表的临时编号，不能让渲染进程传入 URL。
  link(key?: number) {
    if (key === undefined) return "codex://threads/new";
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
    const status =
      event === "Stop"
        ? e.reply
          ? "reply"
          : "stopped"
        : event === "Interrupt"
          ? "interrupted"
          : event === "PermissionRequest"
            ? "waiting"
            : "working";
    if (
      same &&
      (old.status === status || old.terminal || event === "UserPromptSubmit")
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
      terminal: status !== "waiting" && status !== "working",
    } satisfies Entry;
    this.sessions.set(session, entry);
    if (!entry.ignored) return status;
  }
}
export function clickTarget(tasks: Task[]) {
  return tasks.length === 0 ? "new" : tasks.length > 1 ? "list" : tasks[0].key;
}
export function resolveClick(
  before: ReturnType<typeof clickTarget> | undefined,
  tasks: Task[],
) {
  return before !== undefined && before === clickTarget(tasks)
    ? before
    : "list";
}
