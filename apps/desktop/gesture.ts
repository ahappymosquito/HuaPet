// 记录主指针从按下到抬起的完整手势。越过阈值后不可再变回单击。
type Pointer = { pointerId: number; screenX: number; screenY: number };
export class PetGesture {
  private down?: Pointer & { moving: boolean; badge: boolean };
  get active() {
    return !!this.down;
  }
  press(e: Pointer & { button: number; isPrimary: boolean }, badge: boolean) {
    if (this.down || e.button !== 0 || !e.isPrimary) return false;
    this.down = {
      pointerId: e.pointerId,
      screenX: e.screenX,
      screenY: e.screenY,
      moving: false,
      badge,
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
    const click =
      cancel || p.moving
        ? undefined
        : p.badge
          ? ("badge" as const)
          : ("actor" as const);
    return { drag, click, cancel };
  }
}
