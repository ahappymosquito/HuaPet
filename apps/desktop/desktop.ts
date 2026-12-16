// 管理桌面运动、拖放、睡眠和落点，繁忙时暂停主动走动与任务提示。
import {
  Body,
  windowFor,
  type Point,
  type Area,
  type BodyFrame,
} from "./physics";
import type { Local } from "./local";
import type { Motion } from "./model";
import { exchangeDuration } from "./exchange";
import { duration } from "./runtime";
export interface Host {
  primary(): Area;
  area(p: Point): Area;
  cursor(): Point;
  place(bounds: Area, frame: BodyFrame): void;
  intercept(on: boolean): void;
}
export class Desktop {
  body: Body;
  asleep: boolean;
  menu = false;
  hovering = false;
  hidden = false;
  pressed?: Point;
  next = 0;
  private last = 0;
  private busyUntil = 0;
  private prefs;
  constructor(
    private db: Local,
    private host: Host,
    now: number,
  ) {
    this.prefs = db.prefs;
    const size = this.prefs.size;
    const old = db.get<Point | null>("position", null);
    const point = db.get<Point>(
      "foot",
      old ? { x: old.x + size * 0.925, y: old.y + size * 1.61 } : this.home(),
    );
    this.body = new Body(point, host.area(point), size);
    this.asleep = db.get<boolean>("sleeping", false);
    this.next = now + 8500;
  }
  private home() {
    const a = this.host.primary();
    return { x: a.x + a.width - this.prefs.size * 1.15, y: a.y + a.height - 4 };
  }
  refresh(home = false) {
    this.prefs = this.db.prefs;
    this.body.stop();
    this.pressed = undefined;
    this.body.size = this.prefs.size;
    if (home) this.body.point = this.home();
    this.body.area = this.host.area(this.body.point);
    this.body.constrain();
    this.save();
    this.publish();
  }
  publish() {
    const b = this.body;
    const { foot, ...rect } = windowFor(b.point, b.area, b.size);
    const p = this.host.cursor();
    this.host.place(rect, {
      phase: b.phase,
      tilt: b.tilt,
      squash: b.squash,
      stride: b.stride,
      gait: b.gait,
      altitude: b.area.y + b.area.height - 4 - b.point.y,
      facing: b.facing,
      asleep: this.asleep,
      foot,
      cursor: { x: p.x - rect.x, y: p.y - rect.y },
    });
  }
  private save() {
    this.db.set("foot", this.body.point);
  }
  private pause(now: number) {
    if (this.body.phase !== "still") {
      this.body.stop();
      this.publish();
      this.save();
    }
    this.next = now + 15000;
  }
  visibility(hide: boolean, now: number) {
    this.hidden = hide;
    this.pressed = undefined;
    this.hovering = false;
    this.host.intercept(false);
    this.pause(now);
    if (!hide) this.publish();
  }
  toggleSleep(now: number) {
    this.pause(now);
    this.asleep = !this.asleep;
    this.db.set("sleeping", this.asleep);
    this.publish();
  }
  reserve(m: Motion, now: number) {
    this.busyUntil = Math.max(this.busyUntil, now + duration(m));
  }
  canHint(now: number) {
    return (
      !this.hidden &&
      !this.menu &&
      !this.pressed &&
      !this.asleep &&
      !this.prefs.reduced &&
      this.body.phase === "still" &&
      now >= this.busyUntil
    );
  }
  action(m: Motion, now: number, exchange = false) {
    if (this.hidden || this.pressed || this.asleep) return false;
    this.pause(now);
    this.busyUntil = now + (exchange ? exchangeDuration : duration(m));
    return true;
  }
  hover(on: boolean, now: number) {
    this.hovering = on;
    if (this.pressed) return;
    if (on && this.body.phase === "walk") this.pause(now);
    this.host.intercept(on);
  }
  press(now: number) {
    if (this.hidden) return;
    this.pressed = this.host.cursor();
    this.pause(now);
    this.host.intercept(true);
  }
  drag() {
    if (this.pressed) {
      this.body.grab(this.pressed);
      this.publish();
    }
  }
  drop(cancel: boolean, now: number) {
    if (!this.pressed) return;
    this.pressed = undefined;
    const b = this.body;
    if (b.phase === "held" && !cancel) {
      const p = this.host.cursor();
      b.area = this.host.area(p);
      b.tick(
        1 / 120,
        p,
        !this.prefs.inertia || this.prefs.reduced || this.asleep,
      );
    }
    b.release(
      this.prefs.inertia && !this.prefs.reduced && !this.asleep && !cancel,
    );
    if (b.phase === "still") this.save();
    this.host.intercept(this.hovering);
    this.next = now + 15000;
    this.publish();
  }
  walk(now: number, direction = 0) {
    if (this.hidden || this.asleep || this.prefs.reduced || this.pressed)
      return;
    this.pause(now);
    const sign = direction || (Math.random() < 0.5 ? -1 : 1);
    this.body.walk(sign * this.prefs.size * (1.1 + Math.random() * 1.75));
    this.next = now + 18000 + Math.random() * 18000;
    this.publish();
  }
  tick(now: number, pauseRoam = false) {
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (this.hidden) return;
    const b = this.body;
    if (b.phase === "still") {
      if (
        pauseRoam ||
        !this.prefs.roam ||
        this.prefs.reduced ||
        this.asleep ||
        this.menu ||
        this.hovering ||
        this.pressed ||
        now < this.busyUntil ||
        now < this.next
      )
        return;
      this.walk(now);
      return;
    }
    let cursor: Point | undefined;
    if (b.phase === "held") {
      cursor = this.host.cursor();
      b.area = this.host.area(cursor);
    }
    b.tick(
      dt,
      cursor,
      !this.prefs.inertia || this.prefs.reduced || this.asleep,
    );
    if (this.body.phase === "still") this.save();
    this.publish();
  }
}
