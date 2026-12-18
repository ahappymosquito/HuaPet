// 记录主指针的点击区域、提起状态和松手前的短轨迹，区分摆放、快甩和取消。
import type { Point } from "./physics";
export type Sample = Point & { t: number };
export class DragTrail {
  private points: Sample[] = [];
  private start = 0;
  reset(p: Point, t: number) {
    this.start = t;
    this.points = [{ ...p, t }];
  }
  add({ x, y }: Point, t: number) {
    const last = this.points.at(-1);
    if (last && (t < last.t || Math.hypot(x - last.x, y - last.y) < 0.5))
      return;
    if (last?.t === t) this.points.pop();
    this.points.push({ x, y, t });
    while (this.points.length > 1 && this.points[0].t < t - 160)
      this.points.shift();
  }
  release(now: number, size: number): Point | undefined {
    const tail = this.points.filter((q) => now - q.t <= 135);
    if (tail.length < 2) return;
    const b = tail.at(-1)!,
      a = tail[0],
      dt = b.t - a.t;
    if (now - b.t > 85 || dt < 18) return;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      net = Math.hypot(dx, dy);
    let path = 0;
    for (let i = 1; i < tail.length; i++)
      path += Math.hypot(tail[i].x - tail[i - 1].x, tail[i].y - tail[i - 1].y);
    const near = tail.find((q) => b.t - q.t <= 56)!;
    const endSpeed =
      near === b
        ? (net / dt) * 1000
        : (Math.hypot(b.x - near.x, b.y - near.y) * 1000) /
          Math.max(12, b.t - near.t);
    const speed = (0.45 * net * 1000) / dt + 0.55 * endSpeed,
      gate = now - this.start >= 480 ? 760 : 520;
    if (
      net < Math.max(19, size * 0.115) ||
      net < 0.78 * path ||
      speed < gate ||
      endSpeed < gate * 0.77
    )
      return;
    const power = 2250 * (1 - Math.exp(-speed / 2100));
    return { x: (dx / net) * power, y: (dy / net) * power };
  }
}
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
  lift() {
    if (!this.down || this.down.moving || this.down.target !== "actor")
      return false;
    this.down.moving = true;
    return true;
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
