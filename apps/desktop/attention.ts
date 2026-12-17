// 桌宠仅接收当前未读私信的短预览，先挥手，再按隐私设置展示提示。
import type { Snapshot } from "./model";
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
