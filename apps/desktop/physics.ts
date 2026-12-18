// 计算跨屏运动、抓点跟随、定向走动及三次逐渐变低的落地回弹。
export type Point = { x: number; y: number };
export type Area = Point & { width: number; height: number };
export type Phase = "still" | "walk" | "held" | "air" | "settle";
export type BodyFrame = {
  size?: number;
  phase: Phase;
  facing: number;
  tilt: number;
  squash: number;
  stride: number;
  gait?: number;
  altitude?: number;
  foot: Point;
  cursor?: Point;
  asleep: boolean;
  parked?: number;
  rebounds?: number;
  swing?: { angle: number; hip: number; knee: number };
};
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export function desktopSize(
  area: Area,
  prefs: { autoSize: boolean; size: number },
) {
  // 工作区已经过系统 DPI 换算。手动尺寸跨屏保持不变。
  return prefs.autoSize
    ? clamp(Math.round(Math.min(area.width, area.height) * 0.155), 144, 208)
    : prefs.size;
}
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
    Math.min(area.width, area.height, Math.max(340, size * 2.18)),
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
  gait = 0;
  rebounds = 0;
  swing = { angle: 0, hip: 0, knee: 0 };
  private spin = 0;
  private hipSpeed = 0;
  private kneeSpeed = 0;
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
    this.rebounds = 0;
    this.swing = { angle: 0, hip: 0, knee: 0 };
    this.spin = this.hipSpeed = this.kneeSpeed = 0;
    this.phase = "still";
    this.gait = 0;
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
  release(throwing: boolean, velocity?: Point) {
    if (this.phase !== "held") return;
    if (velocity) {
      this.vx = velocity.x;
      this.vy = velocity.y;
    }
    if (!throwing || Math.hypot(this.vx, this.vy) < 315) {
      this.stop();
      return;
    }
    this.phase = "air";
    this.vx = clamp(this.vx * 0.86, -1850, 1850);
    this.vy = clamp(this.vy * 0.86, -1540, 1540);
    if (Math.abs(this.vy) < this.size * 0.5) this.vy = -this.size * 1.15;
  }
  walk(distance: number, follow = false) {
    if (this.phase !== "still") return;
    const { left, right } = limits(this.area, this.size);
    this.start = this.point.x;
    const aim = (dx: number) => clamp(this.start + dx, left, right);
    this.target = aim(distance);
    if (!follow && Math.abs(this.target - this.start) < this.size * 0.7)
      this.target = aim(-distance);
    const dx = this.target - this.start;
    if (Math.abs(dx) < 5) {
      if (follow && distance) this.facing = Math.sign(distance);
      return;
    }
    this.facing = Math.sign(dx);
    this.phase = "walk";
    this.elapsed = 0;
    this.stride = 0;
    this.duration = 0.37 + Math.abs(dx) / (this.size * 0.72);
    return dx;
  }
  private impact(speed: number) {
    if (speed < 120) return;
    this.strength = clamp(speed / 4200, 0.045, 0.2);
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
      // 对平滑变速曲线积分，起止速度、加速度均为零。步频取决于脚底位移。
      const f = clamp(
        ((this.elapsed += dt) - 0.16) / (this.duration - 0.37),
        0,
        1,
      );
      const ramp = Math.min(0.26, 0.24 / (this.duration - 0.37));
      const a = Math.min(f, 1 - f);
      const u = Math.min(1, a / ramp);
      this.gait = u * u * (3 - 2 * u);
      const half = a < ramp ? ramp * (u ** 3 - 0.5 * u ** 4) : a - ramp * 0.5;
      const ratio = half / (1 - ramp);
      const x =
        this.start +
        (this.target - this.start) * (f <= 0.5 ? ratio : 1 - ratio);
      this.stride += Math.abs(x - p.x) / this.size;
      p.x = x;
      if (this.elapsed >= this.duration) this.stop();
    } else if (this.phase === "held" && cursor) {
      const limitsNow = limits(this.area, this.size);
      const dx =
          clamp(cursor.x + this.grabOffset.x, limitsNow.left, limitsNow.right) -
          p.x,
        dy =
          clamp(cursor.y + this.grabOffset.y, limitsNow.top, limitsNow.bottom) -
          p.y;
      if (rigid) {
        p.x += dx;
        p.y += dy;
        this.constrain();
        return;
      }
      // 临界阻尼解析解避免高刷新率下甩出速度随积分步长变化。
      const previousVx = this.vx;
      const omega = 56,
        decay = Math.exp(-omega * dt);
      const cx = this.vx - omega * dx,
        cy = this.vy - omega * dy;
      p.x += dx + (cx * dt - dx) * decay;
      p.y += dy + (cy * dt - dy) * decay;
      this.vx = (this.vx - cx * omega * dt) * decay;
      this.vy = (this.vy - cy * omega * dt) * decay;
      // 一审的悬挂动作。肩跟着手的加速度摆动，髋和小腿依次跟上。
      const scale = this.size * 0.864,
        s = this.swing;
      this.spin += clamp((this.vx - previousVx) / scale, -0.85, 0.85) * 1.72;
      this.spin +=
        (-84 * Math.sin(s.angle) -
          7.6 * this.spin +
          clamp(this.vx / scale, -3, 3) * 3.7) *
        dt;
      s.angle = clamp(s.angle + this.spin * dt, -0.37, 0.37);
      if (Math.abs(s.angle) >= 0.37) this.spin *= 0.52;
      this.hipSpeed +=
        (141 * (1.3 * s.angle - s.hip) - 11 * this.hipSpeed) * dt;
      s.hip = clamp(s.hip + this.hipSpeed * dt, -0.52, 0.52);
      this.kneeSpeed += (178 * (s.hip - s.knee) - 10 * this.kneeSpeed) * dt;
      s.knee = clamp(s.knee + this.kneeSpeed * dt, -0.54, 0.54);
      this.constrain();
    } else if (this.phase === "air") {
      const b = limits(this.area, this.size);
      p.y -= 1240 * dt * dt;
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
        if (this.rebounds < 3) {
          const n = this.rebounds++;
          const base = Math.sqrt(2 * 2480 * this.size);
          this.vy = -clamp(
            this.vy * 0.61,
            [0.39, 0.23, 0.125][n] * base,
            [0.59, 0.34, 0.19][n] * base,
          );
          this.vx *= 0.53;
        } else {
          this.vy = 0;
          this.vx *= Math.exp(-12 * dt);
        }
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
      Math.sin(this.bounceTime * 28) *
      Math.exp(-this.bounceTime * 10);
  }
}
