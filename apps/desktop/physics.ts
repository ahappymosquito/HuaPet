// 以屏幕逻辑坐标描述脚底中心。窗口留白、像素倍率和显示器原点不参与物理积分。
export type Point = { x: number; y: number };
export type Area = Point & { width: number; height: number };
export type Phase = "still" | "walk" | "held" | "air" | "settle";
export type BodyFrame = {
  phase: Phase;
  facing: number;
  tilt: number;
  squash: number;
  stride: number;
  foot: Point;
  cursor?: Point;
  asleep: boolean;
};
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export function limits(area: Area, size: number) {
  const r = Math.min(area.width / 2, 0.53 * size);
  return {
    left: area.x + r,
    right: area.x + area.width - r,
    top: area.y + Math.min(area.height - 4, size * 1.09),
    bottom: area.y + area.height - 4,
  };
}
export function windowFor(point: Point, area: Area, size: number) {
  const side = Math.round(
    Math.min(area.width, area.height, Math.max(210, size * 2.18)),
  );
  const x = Math.round(
    clamp(point.x - side / 2, area.x, area.x + area.width - side),
  );
  const y = Math.round(
    clamp(point.y - side * 0.88, area.y, area.y + area.height - side),
  );
  return {
    x,
    y,
    width: side,
    height: side,
    foot: { x: point.x - x, y: point.y - y },
  };
}
export class Body {
  phase: Phase = "still";
  facing = -1;
  vx = 0;
  vy = 0;
  tilt = 0;
  squash = 0;
  stride = 0;
  private target = 0;
  private duration = 0;
  private elapsed = 0;
  private start = 0;
  private bounceTime = 0;
  private strength = 0;
  private grabOffset = { x: 0, y: 0 };
  constructor(
    public point: Point,
    public area: Area,
    public size: number,
  ) {
    this.constrain();
  }
  constrain() {
    const b = limits(this.area, this.size);
    this.point.x = clamp(this.point.x, b.left, b.right);
    this.point.y = clamp(this.point.y, b.top, b.bottom);
  }
  stop() {
    this.phase = "still";
    this.vx = this.vy = this.tilt = this.squash = this.strength = 0;
  }
  grab(cursor: Point) {
    this.stop();
    this.phase = "held";
    this.grabOffset = {
      x: this.point.x - cursor.x,
      y: this.point.y - cursor.y,
    };
  }
  release(throwing: boolean) {
    if (this.phase !== "held") return;
    if (!throwing || Math.hypot(this.vx, this.vy) < 315) {
      this.stop();
      return;
    }
    this.phase = "air";
    this.vx = clamp(this.vx * 0.86, -1850, 1850);
    this.vy = clamp(this.vy * 0.86, -1540, 1540);
  }
  walk(distance: number) {
    if (this.phase !== "still") return;
    const { left, right } = limits(this.area, this.size);
    this.start = this.point.x;
    const aim = (dx: number) => clamp(this.start + dx, left, right);
    this.target = aim(distance);
    if (Math.abs(this.target - this.start) < this.size * 0.7)
      this.target = aim(-distance);
    const dx = this.target - this.start;
    if (Math.abs(dx) < 5) return;
    this.facing = Math.sign(dx);
    this.phase = "walk";
    this.elapsed = 0;
    this.duration = 0.43 + Math.abs(dx) / (this.size * 0.88);
  }
  private impact(speed: number) {
    if (speed < 120) return;
    this.strength = clamp(speed / 3400, 0.07, 0.27);
    this.bounceTime = 0;
  }
  tick(seconds: number, cursor?: Point, rigid = false) {
    // 单帧最长追赶 64ms，子步长上限约 8ms，唤醒后不补算整段锁屏时间。
    let left = clamp(seconds, 0, 0.064);
    while (left > 0) {
      const dt = Math.min(left, 1 / 120);
      left -= dt;
      this.step(dt, cursor, rigid);
    }
  }
  private step(dt: number, cursor: Point | undefined, rigid: boolean) {
    const p = this.point;
    if (this.phase === "walk") {
      const f = clamp(
        ((this.elapsed += dt) - 0.2) / (this.duration - 0.43),
        0,
        1,
      );
      const k =
        f < 0.1 ? 5 * f * f : f > 0.9 ? 0.9 - 5 * (1 - f) ** 2 : f - 0.05;
      const x = this.start + ((this.target - this.start) * k) / 0.9;
      this.stride += Math.abs(x - p.x) / this.size;
      p.x = x;
      if (this.elapsed >= this.duration) this.stop();
    } else if (this.phase === "held" && cursor) {
      const dx = cursor.x + this.grabOffset.x - p.x,
        dy = cursor.y + this.grabOffset.y - p.y;
      if (rigid) {
        p.x += dx;
        p.y += dy;
        this.constrain();
        return;
      }
      this.vx += (dx * 2300 - this.vx * 83) * dt;
      this.vy += (dy * 2300 - this.vy * 83) * dt;
      p.x += this.vx * dt;
      p.y += this.vy * dt;
      this.constrain();
    } else if (this.phase === "air") {
      const b = limits(this.area, this.size);
      this.vy += 2480 * dt;
      p.x += this.vx * dt;
      p.y += this.vy * dt;
      if ((p.x < b.left && this.vx < 0) || (p.x > b.right && this.vx > 0)) {
        this.impact(Math.abs(this.vx));
        this.vx *= -0.61;
      }
      if (p.y < b.top && this.vy < 0) {
        this.impact(-this.vy);
        this.vy *= -0.46;
      }
      if (p.y >= b.bottom && this.vy >= 0) {
        this.impact(this.vy);
        this.vy = this.vy > 155 ? -0.43 * this.vy : 0;
        this.vx *= this.vy === 0 ? Math.exp(-8 * dt) : 0.78;
        if (!this.vy && Math.abs(this.vx) < 18) {
          this.phase = "settle";
          this.vx = 0;
          this.elapsed = 0;
        }
      }
      this.constrain();
    } else if (this.phase === "settle" && (this.elapsed += dt) > 0.42)
      this.stop();
    if (this.phase === "still") return;
    const lean = rigid
      ? 0
      : clamp(this.vx / (this.phase === "air" ? 2650 : -3100), -0.47, 0.47);
    this.tilt += (lean - this.tilt) * (1 - Math.exp(-dt * 18));
    this.bounceTime += dt;
    this.squash =
      this.strength *
      Math.sin(this.bounceTime * 33) *
      Math.exp(-this.bounceTime * 8);
  }
}
