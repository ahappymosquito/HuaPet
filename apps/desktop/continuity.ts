// 保留换动作时的舞台位移、旋转和缩放，并在短暂的缓冲期消去偏移。轨迹始终使用原时间轴，不累计延迟。
export class Continuity {
  private last = new Map<string, number>();
  private offsets = new Map<string, number>();
  private key = "";
  private start = 0;
  private amount = 0;
  private changed = false;
  private sign = 0;
  private turnAt = 0;
  private turning = false;
  turn = 0;
  begin(key: string, now: number, face: number) {
    this.changed = this.key !== key;
    if (this.changed) {
      this.key = key;
      this.start = now;
      this.offsets.clear();
    }
    const u = Math.min(1, Math.max(0, (now - this.start) / 165));
    this.amount = (1 - u) ** 3 * (1 + 3 * u);
    if (!this.sign) this.sign = face;
    if (face !== this.sign && !this.turning) {
      this.turning = true;
      this.turnAt = now;
    }
    const progress = Math.min(1, Math.max(0, (now - this.turnAt) / 210));
    this.turn = this.turning ? Math.sin(Math.PI * progress) ** 2 : 0;
    if (this.turning && progress >= 0.5) this.sign = face;
    if (progress >= 1) this.turning = false;
    return this.sign;
  }
  value(id: string, v: number) {
    if (this.changed) this.offsets.set(id, (this.last.get(id) ?? v) - v);
    const next = v + (this.offsets.get(id) ?? 0) * this.amount;
    this.last.set(id, next);
    return next;
  }
}
