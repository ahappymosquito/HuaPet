// 根据绘制区域记录按下时的桌宠点击目标，拖动、取消时不触发点击。
export const targets = ["actor", "badge", "codex", "invite"] as const;
export type Target = (typeof targets)[number];
export type Hits = {
  badge?: { x: number; y: number };
  notice?: { x: number; y: number; w: number; h: number; target: Target };
};
export function hitTarget(hits: Hits, x: number, y: number): Target {
  const { badge, notice } = hits;
  if (badge && Math.hypot(x - badge.x, y - badge.y) < 18) return "badge";
  if (
    notice &&
    Math.abs(x - notice.x) <= notice.w / 2 &&
    Math.abs(y - notice.y) <= notice.h / 2
  )
    return notice.target;
  return "actor";
}
type Pointer = { pointerId: number; screenX: number; screenY: number };
export class PetGesture {
  private down?: Pointer & { moving: boolean; target: Target };
  get active() {
    return !!this.down;
  }
  press(e: Pointer & { button: number; isPrimary: boolean }, target: Target) {
    if (this.down || e.button !== 0 || !e.isPrimary) return false;
    this.down = {
      pointerId: e.pointerId,
      screenX: e.screenX,
      screenY: e.screenY,
      moving: false,
      target,
    };
    return true;
  }
  move(e: Pointer) {
    const p = this.down;
    if (
      !p ||
      p.pointerId !== e.pointerId ||
      p.moving ||
      Math.hypot(e.screenX - p.screenX, e.screenY - p.screenY) <= 4
    )
      return false;
    return (p.moving = true);
  }
  finish(e?: Pointer, cancel = false) {
    const p = this.down;
    if (!p || (e && p.pointerId !== e.pointerId)) return;
    const drag = !cancel && !!e && this.move(e);
    this.down = undefined;
    const click = cancel || p.moving ? undefined : p.target;
    return { drag, click, cancel };
  }
}
