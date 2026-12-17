// 按隐私设置截取私信预览，统一选择桌宠提示和对应的点击目标。
import type { Snapshot } from "./model";

import { taskNotice } from "./tasks";
export function stageNotice(
  state: Pick<Snapshot, "codex" | "duet" | "preview">,
  mailId: string | undefined,
  ms: number,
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
