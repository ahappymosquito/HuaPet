// 桌面和离屏验收使用同一条绘制路径。角色、锚点、访客和气泡均使用逻辑像素。
import { animal, pen, type Ink } from "../../packages/animals";
import type { Pet } from "../../packages/protocol";
import { movement, timeline, duration } from "./runtime";
import type { Motion, Scene } from "./model";
import type { BodyFrame, Point } from "./physics";
import { props } from "./props";
const unit = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => unit(v) ** 2 * (3 - 2 * unit(v));
type Load = (image: string) => HTMLImageElement | undefined;
type View = {
  width: number;
  size: number;
  body: BodyFrame;
  pet: Pet;
  scene?: Scene;
  ms: number;
  clock: number;
  look: number;
  reduced: boolean;
  side: number;
  unread: boolean;
  hint: string;
  load: Load;
};
export function drawActor(
  c: Ink,
  p: Pet,
  action: Motion,
  time: number,
  at: Point,
  size: number,
  world: View,
  dir: number,
  guest = false,
) {
  const { body, load, reduced } = world;
  const m = reduced ? "idle" : action;
  const ms = reduced ? 0 : time;
  const f = movement(m, ms);
  const walking = m === "walk";
  const physical = !guest && ["air", "held", "walk", "land"].includes(m);
  const resting = m === "idle" || (m === "sleep" && body.asleep);
  const weight =
    physical || resting || guest
      ? 1
      : smooth(ms / 145) * smooth((duration(m) - ms) / 195);
  const phase = walking
    ? body.stride * 9.7
    : ms *
      0.001 *
      (m === "idle" || m === "sleep"
        ? 2.5
        : m === "code"
          ? 16
          : m === "zoom"
            ? 12
            : 6.28);
  const pose = reduced ? "rest" : weight < 0.06 && !guest ? "rest" : f.pose;
  const x =
    at.x + size * (guest && ["enter", "leave"].includes(m) ? 0 : f.x * weight);
  const y =
    at.y +
    size * (f.y * weight - (walking ? 0.043 * Math.abs(Math.sin(phase)) : 0));
  const ownTilt = guest ? 0 : body.tilt,
    squash = guest ? 0 : body.squash;
  const h = size / 256;
  const { oval } = pen(c);
  c.save();
  c.translate(x, at.y - 2);
  c.scale(h, h);
  oval(0, 0, 77 - 24 * unit((at.y - y) / size), 8, "#2e142931");
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(f.angle * weight + ownTilt);
  c.scale(
    h *
      dir *
      (m === "zoom" ? f.mirror : 1) *
      (1 + (f.sx - 1) * weight + squash * 0.76),
    h * (1 + (f.sy - 1) * weight - squash),
  );
  const key =
    pose === "run"
      ? "walk"
      : pose === "wave"
        ? "wave"
        : pose === "happy" || pose === "play"
          ? "happy"
          : "idle";
  const track = p.tracks?.[key] ?? p.tracks?.idle;
  const img = track && load(track.image);
  if (track && img && img.naturalWidth) {
    const fw = img.naturalWidth / track.frames,
      fh = img.naturalHeight;
    const frame = Math.floor((ms / 1000) * track.fps) % track.frames;
    const scale = 248 / Math.max(fw, fh),
      w = fw * scale,
      hh = fh * scale;
    const dx = Math.max(
      -at.x / h,
      Math.min((world.width - at.x) / h - w, -w * p.anchor.x),
    );
    const dy = Math.max(
      -at.y / h,
      Math.min((world.width - at.y) / h - hh, -hh * p.anchor.y),
    );
    c.drawImage(
      img,
      frame * fw,
      0,
      fw,
      fh,
      dir === 1 ? dx : -dx - w,
      dy,
      w,
      hh,
    );
  } else {
    c.save();
    c.translate(-128, -236);
    animal(
      c,
      p.skin === "bun",
      pose,
      phase,
      reduced ? 0 : world.look * dir,
      weight,
    );
    c.restore();
  }
  c.translate(-128, -236);
  c.globalAlpha *= weight;
  props(c, m, ms / 1000, f.effect);
  c.restore();
}
export function paint(c: Ink, v: View) {
  const { width, size, body, scene, pet, ms, clock, reduced } = v;
  const foot = body.foot;
  const m = scene ? timeline(scene, ms) : "idle";
  const guest =
    scene?.visit && m !== "idle" && !body.asleep && body.phase === "still";
  const step = body.phase;
  const active: Motion = body.asleep
    ? "sleep"
    : step === "held"
      ? "held"
      : step === "air"
        ? "air"
        : step === "settle"
          ? "land"
          : step === "walk"
            ? "walk"
            : m;
  if (guest && scene) {
    // 访客从边缘进出，主人向旁边让位；两者的脚底始终在同一条基线上。
    const enter = smooth(ms / 1050),
      leave = smooth((ms - 6950) / 1050),
      join = enter - leave;
    const side = v.side;
    const mid = Math.min(width - 0.89 * size, Math.max(0.89 * size, foot.x));
    const visitingSize = size * 0.82;
    const home = mid + side * 0.43 * size;
    const there = mid - side * 0.43 * size;
    const edge = side > 0 ? -size * 0.56 : width + size * 0.56;
    // 主人先挥手，随后对礼物作出本地表情，不触发网络回礼。
    const response =
      ms > 1150 && ms < 2550
        ? "wave"
        : ms > 3100 && ms < 4550
          ? "bow"
          : ms > 5900 && ms < 7250
            ? "wave"
            : "idle";
    const since =
      response === "bow"
        ? ms - 3100
        : response === "wave"
          ? ms - (ms > 5900 ? 5900 : 1150)
          : clock;
    drawActor(
      c,
      pet,
      response,
      since,
      { x: foot.x + (home - foot.x) * join, y: foot.y },
      size + (visitingSize - size) * join,
      v,
      -side,
    );
    drawActor(
      c,
      scene.pet,
      m,
      ms,
      { x: edge + (there - edge) * join, y: foot.y },
      visitingSize,
      v,
      m === "leave" ? -side : side,
      true,
    );
  } else {
    drawActor(
      c,
      pet,
      active,
      step === "still" && !body.asleep && m !== "idle" ? ms : clock,
      foot,
      size,
      v,
      body.facing,
    );
  }
  const { path, oval, group } = pen(c);
  // 落地那一拍只从脚边冒出两簇短促的尘点。
  if (body.squash > 0.025 && !reduced) {
    const amount = Math.min(1, body.squash * 6);
    group(foot.x, foot.y, 0, () => {
      c.globalAlpha = amount;
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const u = (i + 1) / 3;
          oval(
            side * size * (0.3 + 0.25 * u),
            -size * (0.035 + 0.08 * (1 - amount) + 0.02 * i),
            size * 0.034 * (1.3 - u * 0.4),
            size * 0.024,
            "#fff6dd",
            1,
            "#b87c5c",
          );
        }
    });
  }
  if (v.hint && body.phase === "still" && foot.y > size + 42) {
    c.save();
    c.font = 'bold 13px "Microsoft YaHei UI", sans-serif';
    const w = Math.min(width - 12, c.measureText(v.hint).width + 26);
    const x = Math.min(width - w / 2 - 5, Math.max(w / 2 + 5, foot.x));
    const y = Math.max(20, foot.y - size * (guest ? 1.23 : 1.37) - 21);
    c.translate(x, y);
    c.fillStyle = "#fffef8";
    c.strokeStyle = "#6e4240";
    c.lineWidth = 1.6;
    c.beginPath();
    c.roundRect(-w / 2, -15, w, 30, 14);
    c.fill();
    c.stroke();
    path("M-6 14L0 21L7 14", "#fffef8", 1.6, "#6e4240");
    c.fillStyle = "#543636";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(v.hint, 0, 0, w - 14);
    c.restore();
  }
  if (v.unread) {
    const badge = {
      x: Math.min(width - 17, foot.x + size * 0.41),
      y: Math.max(17, foot.y - size * 0.88),
    };
    group(badge.x, badge.y, 0, () => {
      const k = reduced ? 1 : 1 + 0.055 * Math.sin(clock * 0.004);
      c.scale(k, k);
      oval(0, 0, 14, 14, "#cf3f60", 2, "#fff");
      oval(0, 3, 5.5, 4.6, "white");
      for (const d of [-1, 1]) {
        oval(d * 7, -2, 2.2, 2.2, "white");
        oval(d * 2.7, -6, 2.3, 2.5, "white");
      }
    });
    return badge;
  }
}
