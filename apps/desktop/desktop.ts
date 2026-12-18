// 管理桌宠运动、轨迹轻放与抛掷、屏边藏身和表演占用，避免静按、取消或远端动作回传。
import { DragTrail } from "./gesture";
import {
  Body,
  desktopSize,
  limits,
  windowFor,
  type Point,
  type Area,
  type BodyFrame,
} from "./physics";
import type { Local } from "./local";
import type { Move } from "../../packages/duet";
import type { Motion } from "./model";
import { exchangeDuration } from "./exchange";
import { duration } from "./runtime";
export function tapAction(target: import("./gesture").Target, asleep: boolean) {
  if (target === "badge") return "mail";
  if (target === "codex" || target === "invite") return target;
  return asleep ? "wake" : "wheel";
}
export interface Host {
  primary(): Area;
  area(p: Point): Area;
  cursor(): Point;
  place(bounds: Area, frame: BodyFrame): void;
  intercept(on: boolean): void;
  sync?(move: Move): void;
}
export class Desktop {
  body: Body;
  asleep: boolean;
  menu = false;
  playing = false;
  parked = 0;
  private trail = new DragTrail();
  private origin?: Point;
  private moved = false;
  hovering = false;
  hidden = false;
  pressed?: Point;
  next = 0;
  private last = 0;
  private busyUntil = 0;
  private playingCodex = false;
  private sendLanding = false;
  private prefs;
  constructor(
    private db: Local,
    private host: Host,
    now: number,
  ) {
    this.prefs = db.prefs;
    const size = desktopSize(host.primary(), this.prefs);
    const old = db.get<Point | null>("position", null);
    const point = db.get<Point>(
      "foot",
      old ? { x: old.x + size * 0.925, y: old.y + size * 1.61 } : this.home(),
    );
    const area = host.area(point);
    this.body = new Body(point, area, desktopSize(area, this.prefs));
    this.asleep = db.get<boolean>("sleeping", false);
    this.next = now + 8500;
  }
  private home() {
    const a = this.host.primary();
    return {
      x: a.x + a.width - desktopSize(a, this.prefs) * 1.15,
      y: a.y + a.height - 4,
    };
  }
  private fit(point: Point) {
    this.body.area = this.host.area(point);
    this.body.size = desktopSize(this.body.area, this.prefs);
  }
  refresh(home = false) {
    this.parked = 0;
    this.prefs = this.db.prefs;
    this.body.stop();
    this.pressed = undefined;
    if (home) this.body.point = this.home();
    this.fit(this.body.point);
    this.body.constrain();
    this.save();
    this.publish();
  }
  publish() {
    const b = this.body;
    const { foot, ...rect } = windowFor(b.point, b.area, b.size);
    const p = this.host.cursor();
    this.host.place(rect, {
      size: b.size,
      phase: b.phase,
      parked: this.parked,
      rebounds: b.rebounds,
      swing: b.phase === "held" ? { ...b.swing } : undefined,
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
    if (this.sendLanding) {
      this.sendLanding = false;
      this.sharePosition();
    }
  }
  sharePosition() {
    const { point, area, size } = this.body;
    const b = limits(area, size);
    const fraction = (v: number, a: number, z: number) =>
      z <= a
        ? 0.5
        : Math.round(10000 * Math.min(1, Math.max(0, (v - a) / (z - a)))) /
          10000;
    this.host.sync?.({
      type: "place",
      x: fraction(point.x, b.left, b.right),
      y: fraction(point.y, b.top, b.bottom),
    });
  }
  follow(move: Exclude<Move, { type: "act" | "drag" }>, now: number) {
    if (
      this.pressed ||
      this.hidden ||
      this.asleep ||
      this.menu ||
      this.playing ||
      this.parked ||
      this.prefs.dnd
    )
      return;
    if (move.type === "walk" && (this.prefs.reduced || this.hovering)) return;
    this.sendLanding = false;
    this.pause(now);
    const body = this.body;
    if (move.type === "walk") body.walk(move.distance * body.size, true);
    else {
      const b = limits(body.area, body.size);
      body.point = {
        x: b.left + move.x * (b.right - b.left),
        y: b.top + move.y * (b.bottom - b.top),
      };
      this.save();
    }
    this.publish();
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
    this.playing = false;
    this.hidden = hide;
    this.pressed = undefined;
    this.hovering = false;
    this.host.intercept(false);
    this.pause(now);
    if (!hide) this.publish();
  }
  toggleSleep(now: number) {
    this.parked = 0;
    this.pause(now);
    this.asleep = !this.asleep;
    this.db.set("sleeping", this.asleep);
    this.publish();
  }
  reserve(m: Motion, now: number, min = 0) {
    this.playingCodex = false;
    this.busyUntil = Math.max(this.busyUntil, now + Math.max(min, duration(m)));
  }
  canHint(now: number, source?: "codex") {
    return (
      !this.hidden &&
      !this.menu &&
      !this.playing &&
      !this.parked &&
      !this.pressed &&
      !this.asleep &&
      !this.prefs.reduced &&
      this.body.phase === "still" &&
      (now >= this.busyUntil || (source === "codex" && this.playingCodex))
    );
  }
  action(m: Motion, now: number, exchange = false, source?: "codex") {
    if (this.hidden || this.pressed || this.asleep) return false;
    this.pause(now);
    this.playingCodex = source === "codex" && !exchange;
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
    this.trail.reset(this.pressed, now);
    this.origin = { ...this.body.point };
    this.moved = false;
    this.pause(now);
    this.host.intercept(true);
  }
  drag() {
    if (this.pressed) {
      this.parked = 0;
      this.body.grab(this.pressed);
      this.publish();
    }
  }
  drop(cancel: boolean, now: number) {
    if (!this.pressed) return;
    const cursor = this.host.cursor();
    this.record(cursor, now);
    this.pressed = undefined;
    const b = this.body;
    const flick =
      this.prefs.inertia && !this.prefs.reduced && !this.asleep
        ? this.trail.release(now, b.size)
        : undefined;
    if (b.phase === "held" && (cancel || !this.moved) && this.origin) {
      b.point = this.origin;
      this.fit(b.point);
      b.stop();
      b.constrain();
    } else if (b.phase === "held" && !cancel) {
      this.host.sync?.({ type: "drag" });
      this.sendLanding = true;
      const p = cursor;
      this.fit(p);
      b.tick(1 / 120, p, !flick);
    }
    b.release(!!flick && !cancel, flick);
    if (b.phase === "still") this.save();
    this.host.intercept(this.hovering);
    this.next = now + 15000;
    this.publish();
  }
  private record(p: Point, now: number) {
    if (!this.pressed) return;
    this.trail.add(p, now);
    this.moved ||= Math.hypot(p.x - this.pressed.x, p.y - this.pressed.y) > 4;
  }
  footstep(now: number, direction: -1 | 1) {
    if (this.hidden || this.asleep || this.pressed || this.prefs.reduced)
      return;
    const b = this.body,
      bounds = limits(b.area, b.size);
    const edge = direction < 0 ? bounds.left : bounds.right;
    if (Math.abs(b.point.x - edge) < Math.max(6, b.size * 0.12)) {
      this.pause(now);
      this.parked = direction;
      this.publish();
      return;
    }
    this.walk(now, direction, true);
  }
  reveal() {
    this.parked = 0;
    this.publish();
  }
  walk(now: number, direction = 0, directed = false) {
    if (this.hidden || this.asleep || this.prefs.reduced || this.pressed)
      return;
    this.pause(now);
    this.parked = 0;
    const sign = direction || (Math.random() < 0.5 ? -1 : 1);
    const dx = this.body.walk(
      sign * this.body.size * (1.1 + Math.random() * 1.75),
      directed,
    );
    if (dx) {
      this.sendLanding = true;
      this.host.sync?.({ type: "walk", distance: dx / this.body.size });
    }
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
        this.playing ||
        this.parked ||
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
      this.record(cursor, now);
      this.fit(cursor);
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
