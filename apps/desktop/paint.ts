// 桌面与预览共用的舞台，绘制提起、跨跳、屏边探头、透明短片、图集与访客，定位消息、信物和任务提示。
import { playPose, type PerformanceKind } from "./play-poses";
import { berryMovie, type CompanionVideo } from "./companion-video";
import { drawCompanion, poseTransition } from "./companion";
import { pen, type Ink } from "../../packages/animals";
import { pickFrame, fallback, type LocalPet, type Slot } from "./artwork";
import { movement, timeline, duration } from "./runtime";
import type { Motion, Scene } from "./model";
import type { BodyFrame, Point } from "./physics";
import { drawParcel, stepFor } from "./exchange";
import { rope } from "./activity";
import { props } from "./props";
const unit = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => unit(v) ** 2 * (3 - 2 * unit(v));
type Load = (image: string) => HTMLImageElement | undefined;
import type { Hits, Target } from "./gesture";
type View = {
  performance?: { atlas: HTMLImageElement; kind: PerformanceKind; ms: number };
  controlsOpen?: boolean;
  playing?: boolean;
  photo?: boolean;
  video?: Pick<CompanionVideo, "frame">;
  question?: boolean;
  together?: boolean;
  noticeTarget?: Target;
  flow?: import("./continuity").Continuity;
  width: number;
  size: number;
  body: BodyFrame;
  pet: LocalPet;
  preview?: Slot;
  notice?: ReturnType<typeof import("./tasks").taskNotice>;
  visitor?: LocalPet;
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
  p: LocalPet,
  action: Motion,
  time: number,
  at: Point,
  size: number,
  world: View,
  dir: number,
  beatLength = 0,
) {
  const { body, load, reduced } = world;
  const m = reduced
    ? "idle"
    : world.preview
      ? (
          {
            idle: "idle",
            left: "walk",
            right: "walk",
            running: "code",
            waiting: "wave",
            wave: "wave",
            review: "read",
            jump: "jump",
            failed: "bow",
            depart: "wave",
            arrive: "wave",
            return: "hug",
          } as const
        )[world.preview]
      : action;
  if (world.preview === "left") dir = -1;
  const ms = reduced
    ? 0
    : world.preview && !p.bindings?.[world.preview] && !p.atlas
      ? time % duration(m)
      : time;
  const f = movement(m, ms);
  const exchanging = beatLength > 0;
  const local = p.skin === "citrus" || p.skin === "plum";
  const flow = reduced ? undefined : world.flow;
  if (flow)
    dir = flow.begin(m + (exchanging ? "-exchange" : ""), world.clock, dir);
  const blend = (key: string, v: number) => flow?.value(key, v) ?? v;
  const walking = m === "walk";
  const chosen = reduced
    ? "idle"
    : (world.preview ??
      (!world.scene?.exchange && world.scene?.motion === m
        ? world.scene.slot
        : undefined));
  const slot =
    chosen ??
    (walking
      ? dir < 0
        ? "left"
        : "right"
      : m === "wave"
        ? "wave"
        : m === "jump"
          ? "jump"
          : m === "code"
            ? "running"
            : m === "read"
              ? "review"
              : m === "idle"
                ? "idle"
                : undefined);
  const cursor = body.cursor;
  const gaze =
    !reduced &&
    cursor &&
    cursor.x >= 0 &&
    cursor.y >= 0 &&
    cursor.x < world.width &&
    cursor.y < world.width
      ? { x: cursor.x - at.x, y: cursor.y - at.y + size * 0.6 }
      : undefined;
  const tile = pickFrame(p, slot, ms, gaze);
  const sheet = tile && load(tile.image);
  const custom = !!sheet?.naturalWidth;
  const baked = local && !custom && !p.tracks;
  const question = world.preview
    ? world.question
    : !world.scene?.exchange && world.scene?.question;
  const movie = world.video?.frame(
    baked &&
      !reduced &&
      !world.visitor &&
      !exchanging &&
      !body.asleep &&
      body.phase === "still"
      ? berryMovie(p, slot, question)
      : undefined,
    !!world.preview,
  );
  const length = beatLength || duration(m);
  const style = p.skin === "plum" ? "plum" : (p.outfit ?? "berry");
  if (movie) {
    // 表情、呼吸、翻页、敲键与点头已同步，保留外层的脚底定位和方向。
    f.x = f.y = f.angle = 0;
    f.sx = f.sy = 1;
  } else if (baked) {
    // 原画已经包含姿势，保留小幅重心变化。呼吸贯穿相邻动作，切换时不重置。
    f.angle *= 0.28;
    f.sx = f.sy = 1;
    if (m === "code") f.sy -= 0.012 * Math.sin((ms * Math.PI) / 220) ** 2;
    if (m === "read") f.angle = 0.022 * Math.sin((ms * Math.PI) / 1400);
    if (m === "walk") {
      const stride = world.preview ? time / 720 : (body.stride * 256) / 84;
      const step = Math.sin(stride * Math.PI * 2);
      f.y = -0.016 * step ** 2;
      f.angle = 0.021 * step;
    }
    if (m === "skate") f.y = 0;
    if (m === "jump" || m === "cheer") {
      const u = ((ms / length) * (style === "melon" ? 3 : 2)) % 1;
      f.y =
        -(style === "orange" ? 0.19 : 0.28) *
        Math.max(0, 1 - ((u - 0.54) / 0.31) ** 2);
      f.effect = "";
    }
  }
  const physical = !exchanging && ["air", "held", "walk", "land"].includes(m);
  const resting = m === "idle" || (m === "sleep" && body.asleep);
  const weight =
    walking && local
      ? (body.gait ?? 1)
      : physical || resting
        ? 1
        : smooth(ms / 190) * smooth(((beatLength || duration(m)) - ms) / 230);
  const phase = walking
    ? body.stride * ((2 * Math.PI * 256) / 84)
    : ms *
      0.001 *
      (m === "idle" || m === "sleep"
        ? 2.5
        : m === "code"
          ? 16
          : m === "zoom"
            ? 12
            : Math.PI * 2);
  const pose =
    reduced || (local && m === "idle")
      ? "rest"
      : weight < 0.06 && !local
        ? "rest"
        : f.pose;
  const x = at.x + size * blend("shift", custom ? 0 : f.x * weight);
  const y =
    at.y +
    size *
      blend(
        "rise",
        custom
          ? 0
          : f.y * weight -
              (walking && !local ? 0.043 * Math.abs(Math.sin(phase)) : 0),
      );
  const ownTilt = reduced ? 0 : body.tilt,
    squash = reduced ? 0 : body.squash;
  const breath =
    baked && !reduced && !movie
      ? 0.012 * Math.sin((world.clock * Math.PI * 2) / 3000)
      : 0;
  const h = size / 256;
  const tall = blend(
    "tall",
    1 + breath + (custom ? 0 : (f.sy - 1) * weight) - squash,
  );
  const { oval } = pen(c);
  c.save();
  const altitude =
    walking || !["air", "held"].includes(m)
      ? 0
      : Math.max(0, body.altitude ?? 0);
  c.globalAlpha *= 1 - smooth(altitude / (size * 0.48));
  c.translate(x, at.y - 2 + altitude);
  c.scale(h, h);
  oval(0, 0, 61 - 20 * unit((at.y - y + altitude) / size), 6, "#5128152b");
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(blend("angle", (custom ? 0 : f.angle * weight) + ownTilt));
  c.scale(
    h *
      (custom ? 1 : dir) *
      (m === "zoom" && (!baked || (ms >= length * 0.025 && ms < length * 0.975))
        ? f.mirror
        : 1) *
      blend(
        "wide",
        1 +
          (custom ? 0 : (f.sx - 1) * weight) +
          squash * 0.62 -
          (baked ? 0 : 0.13) * (flow?.turn ?? 0),
      ),
    h * tall,
  );
  if (m === "rope") {
    c.save();
    c.translate(-128, -236);
    c.globalAlpha *= weight;
    rope(c, ms / 1000, true);
    c.restore();
  }
  if (movie) {
    // 与原画共用 176 格内的脚底基线，呼吸已渲染在短片内。
    c.drawImage(movie, -120, -236, 240, 240);
    c.restore();
    return { x, top: y - size * tall * 0.85 };
  }
  if (custom && tile && sheet) {
    const fw = sheet.naturalWidth / tile.cols,
      fh = sheet.naturalHeight / tile.rows;
    const scale = 248 / Math.max(fw, fh),
      w = fw * scale,
      hh = fh * scale;
    c.drawImage(
      sheet,
      fw * tile.x,
      fh * tile.y,
      fw,
      fh,
      -p.anchor.x * w,
      -p.anchor.y * hh,
      w,
      hh,
    );
    c.restore();
    return { x, top: y - p.anchor.y * hh * h * tall };
  }
  const key = chosen
    ? fallback(chosen)
    : pose === "run"
      ? "walk"
      : pose === "wave"
        ? "wave"
        : ["happy", "play", "embrace", "kiss"].includes(pose)
          ? "happy"
          : "idle";
  let track = p.tracks?.[key] ?? p.tracks?.idle;
  let img = track && load(track.image);
  if (p.tracks && !img?.naturalWidth) {
    track = p.tracks.idle;
    img = load(track.image);
  }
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
  } else if (p.skin !== "custom") {
    c.save();
    c.translate(-128, -236);
    drawCompanion(
      c,
      p.skin,
      pose,
      phase,
      reduced ? 0 : world.look * dir,
      weight,
      reduced || !baked
        ? 0
        : poseTransition(
            m,
            ms,
            length,
            world.clock,
            style,
            world.preview ? ((time / 720) * 84) / 256 : body.stride,
            body.asleep,
          ),
      p.outfit,
      p.skirt,
    );
    c.restore();
  }
  c.translate(-128, -236);
  c.globalAlpha *= weight;
  if (exchanging && ["tea", "munch", "bell", "rain"].includes(m))
    c.globalAlpha *= smooth((ms - 1010) / 240);
  if (
    !baked ||
    ![
      "code",
      "read",
      "melon",
      "noodle",
      "milk",
      "munch",
      "snack",
      "drum",
      "guitar",
      "listen",
      "camera",
      "corn",
      "quilt",
      "bath",
      "bubbles",
      "magic",
      "windmill",
      "paint",
      "fishing",
      "skate",
      "basket",
    ].includes(m)
  )
    props(c, m, ms / 1000, f.effect);
  c.restore();
  // 噜噜的图集包含透明留白，头顶的小橘子约在脚底上方 0.85 个身位。
  return { x, top: y - size * tall * (baked ? 0.85 : 0.98) };
}
export function paint(c: Ink, v: View) {
  const hits: Hits = {};
  const { width, size, body, scene, pet, ms, clock, reduced } = v;
  const foot = body.foot;
  const m = scene ? timeline(scene, ms) : "idle";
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
  const interacting =
    scene?.exchange &&
    m !== "idle" &&
    step === "still" &&
    !body.asleep &&
    !reduced;
  let head: ReturnType<typeof drawActor>;
  if (body.parked && !v.visitor) {
    const sign = body.parked;
    const edge = sign < 0 ? 0 : width;
    const at = { x: edge, y: foot.y };
    // 以脸颊为轴从屏边探出头来，衣服和脚藏在工作区外。
    const cheekY = foot.y - size * 0.54;
    c.save();
    c.translate(edge, cheekY);
    c.rotate(-sign * 0.81);
    c.translate(-edge, -cheekY);
    head = drawActor(
      c,
      pet,
      "idle",
      clock,
      at,
      size,
      { ...v, flow: undefined },
      -sign,
    );
    c.restore();
    // 爪子贴在屏幕内侧，最小尺寸下也有一块可点击的把手。
    const { oval } = pen(c);
    const x = edge - sign * Math.max(14, size * 0.105),
      y = foot.y - size * 0.32;
    oval(x, y, 13, 11, "#fff5dc", 1.7);
    oval(x, y + 3, 5, 3.7, "#e68b78");
    for (const i of [-1, 0, 1])
      oval(x + i * 5, y - 3 + Math.abs(i), 1.9, 2, "#e68b78");
  } else if (v.visitor && step === "still" && !body.asleep && !reduced) {
    const center = Math.max(size * 0.8, Math.min(width - size * 0.8, foot.x));
    const spacing = v.photo ? 0.23 : 0.37;
    const arriving =
      !!scene && "outing" in scene && scene.outing && scene.slot === "arrive";
    const guestMotion = arriving ? m : v.photo ? "heart" : "wave";
    const hostMotion = arriving
      ? m === "wave"
        ? "bow"
        : m
      : v.photo
        ? "hug"
        : "idle";
    const guestHead = drawActor(
      c,
      v.visitor,
      guestMotion,
      v.photo || arriving ? ms : clock,
      { x: center - size * spacing, y: foot.y },
      size * 0.74,
      {
        ...v,
        flow: undefined,
        preview: v.photo || arriving ? undefined : "arrive",
      },
      1,
    );
    const hostHead = drawActor(
      c,
      pet,
      hostMotion,
      v.photo || arriving ? ms : clock,
      { x: center + size * spacing, y: foot.y },
      size * 0.74,
      { ...v, flow: undefined, scene: undefined },
      -1,
    );
    head = { x: center, top: Math.min(hostHead.top, guestHead.top) };
  } else if (v.performance && !body.asleep && !reduced) {
    v.video?.frame(undefined);
    const { atlas, kind, ms } = v.performance;
    // 其他内置衣服沿用本套原画，复用同一条跨跳轨迹和玩具，不在半空换装。
    const alternate =
      kind === "course" && !berryMovie(pet, "idle")
        ? (frame: number) => {
            const slots = [0, 0, 0, 0, 0, 16, 0, 1, 4, 19, 21, 13, 14, 15, 4];
            drawCompanion(
              c,
              pet.skin,
              "rest",
              0,
              0,
              1,
              slots[frame],
              pet.outfit,
              pet.skirt,
            );
          }
        : undefined;
    head = playPose(
      c,
      atlas,
      kind,
      foot,
      size,
      width,
      ms,
      body,
      false,
      alternate,
    );
  } else if (interacting && scene?.exchange) {
    const out = scene.exchange === "out";
    // 本机选择来信方向，送出朝另一侧；不接收对方的坐标或贴图。
    const dir = out ? v.side : -v.side;
    const beat = stepFor(scene, ms);
    head = drawActor(
      c,
      pet,
      beat.motion,
      beat.time,
      foot,
      size,
      v,
      dir,
      beat.length,
    );
    drawParcel(c, scene.motion, out, ms, foot, size, dir, width);
  } else {
    head = drawActor(
      c,
      pet,
      active,
      step === "still" && !body.asleep && m !== "idle" ? ms : clock,
      foot,
      size,
      v,
      body.facing,
    );
    if (
      !scene?.exchange &&
      scene?.slot === "return" &&
      active === "hug" &&
      !reduced
    )
      drawParcel(c, "flower", false, 1550, foot, size, v.side, width);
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
  const notice =
    !body.asleep && (body.phase === "still" || body.phase === "walk")
      ? v.notice
      : undefined;
  const gap = Math.max(6, Math.min(14, size * 0.065));
  const above = head.top - gap - 21;
  const text =
    notice?.label || (body.phase === "still" && above >= 18 ? v.hint : "");
  if (text) {
    c.save();
    c.font = 'bold 13px "Microsoft YaHei UI", sans-serif';
    const w = Math.min(width - 12, c.measureText(text).width + 26);
    const x = Math.min(width - w / 2 - 5, Math.max(w / 2 + 5, head.x));
    const below = above < 18 && foot.y + gap + 39 <= width;
    const y = v.controlsOpen
      ? foot.y - size * 0.44 >= width / 2
        ? 23
        : width - 23
      : below
        ? foot.y + gap + 21
        : Math.max(18, above);
    if (notice?.label)
      hits.notice = { x, y, w, h: 42, target: v.noticeTarget ?? "codex" };
    const urgent = notice?.label && notice.urgent;
    const fill = urgent ? "#fff1df" : notice?.label ? "#effbf4" : "#fffef8";
    const edge = urgent ? "#a33b1a" : notice?.label ? "#295d4c" : "#6e4240";
    c.translate(x, y);
    c.fillStyle = fill;
    c.strokeStyle = edge;
    c.lineWidth = urgent
      ? 2.4 + (reduced ? 0 : 0.6 * Math.sin(clock * 0.005))
      : 1.6;
    c.beginPath();
    c.roundRect(-w / 2, -15, w, 30, 14);
    c.fill();
    c.stroke();
    path(below ? "M-6 -14L0 -21L7 -14" : "M-6 14L0 21L7 14", fill, 1.6, edge);
    c.fillStyle = edge;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 0, 0, w - 14);
    c.restore();
  }
  if (notice && !notice.label) {
    const x = Math.max(17, foot.x - size * (v.playing ? 0.29 : 0.39)),
      y = Math.max(17, foot.y - size * (v.playing ? 0.65 : 0.89));
    hits.notice = { x, y, w: 30, h: 30, target: "codex" };
    oval(x, y, 13, 13, notice.urgent ? "#a33b1a" : "#356855", 2, "#fff");
    c.save();
    c.font = 'bold 12px "Segoe UI"';
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(notice.count > 99 ? "99+" : String(notice.count), x, y, 22);
    c.restore();
  }
  if (v.together) {
    const x = Math.max(12, foot.x - size * 0.37),
      y = Math.min(width - 12, foot.y - size * 0.14);
    group(x, y, 0, () => {
      const k = Math.min(1.15, Math.max(0.8, size / 148));
      c.scale(k, k);
      oval(0, 0, 9, 9, "#218468", 1.8, "#fffaf0");
      for (const dx of [-3, 3]) {
        oval(dx, -2.5, 2.1, 2.1, "#fffaf0");
        oval(dx, 2.6, 2.7, 2.1, "#fffaf0");
      }
    });
  }
  if (v.unread) {
    const badge = {
      x: body.parked
        ? body.parked < 0
          ? 25
          : width - 25
        : Math.min(width - 17, foot.x + size * (v.playing ? 0.29 : 0.41)),
      y: Math.max(
        17,
        foot.y - size * (body.parked ? 0.84 : v.playing ? 0.65 : 0.88),
      ),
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
    hits.badge = badge;
  }
  return hits;
}
