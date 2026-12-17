// 按隐私设置截取私信预览，选择桌宠提示、在线标记及对应的点击目标。
import type { Snapshot } from "./model";

import { taskNotice } from "./tasks";
export function together(s: Pick<Snapshot, "pair" | "push" | "duet">) {
  return !!(s.pair && s.push && s.duet?.mode && s.duet.pair === s.pair);
}
export function presenceLabel(s: Pick<Snapshot, "pair" | "push" | "duet">) {
  return !s.pair
    ? "待配对"
    : together(s)
      ? "双方在线"
      : s.push
        ? "对方未连接"
        : "连接中";
}
function activityText(kind: Snapshot["peerActivity"]) {
  return kind === "pat" ? "摸了摸我" : kind === "drag" ? "挪了挪我" : "";
}
export function stageNotice(
  state: Pick<Snapshot, "codex" | "duet" | "preview" | "peerActivity">,
  mailId: string | undefined,
  ms: number,
  showActivity = true,
) {
  const task = taskNotice(state.codex);
  if (task?.urgent) return { target: "codex", notice: task } as const;
  if (state.duet?.mode === "asked")
    return {
      target: "invite",
      notice: { label: "同步位置吗？点我", count: 1, urgent: true },
    } as const;
  const mail = messageHint(state.preview, mailId, ms);
  if (mail) return { target: "badge", notice: mail } as const;
  if (
    showActivity &&
    state.duet?.mode &&
    state.peerActivity &&
    (!mailId || ms >= 6100)
  )
    return {
      target: "actor",
      notice: {
        label: "对方" + activityText(state.peerActivity),
        count: 1,
        urgent: false,
      },
    } as const;
  if (task) return { target: "codex", notice: task } as const;
}
export function previewFor(state: Snapshot) {
  const m = state.mail.find((row) => !row.seen);
  if (!m?.incoming || !m.text || state.prefs.dnd || !state.prefs.door) return;
  const chars = Array.from(m.text);
  return {
    id: m.id,
    label: state.prefs.previewMessages
      ? chars.slice(0, 12).join("") + (chars.length > 12 ? "…" : "")
      : "有新私信，点我查看",
  };
}
export function messageHint(
  preview: Snapshot["preview"],
  id: string | undefined,
  ms: number,
) {
  if (!id || !preview || preview.id !== id || ms < 1100 || ms >= 6100) return;
  return { count: 1, label: preview.label, urgent: false };
}
