// 调度桌面和选角的待机、任务短片、图集及访客，处理气泡、像素命中、拖放、弧形菜单和本机小游戏。
import type { Slot, LocalPet } from "./artwork";
import React, { useEffect, useRef } from "react";
import { Continuity } from "./continuity";
import { castingPose, drawCompanion } from "./companion";
import { berryMovie, CompanionVideo } from "./companion-video";
import type { Snapshot, Scene } from "./model";
import type { BodyFrame } from "./physics";
import { paint } from "./paint";
import { loadPlaySheet, type PerformanceKind } from "./play-poses";
import {
  Playground,
  bodyPart,
  controlAt,
  type Control,
  type Layout,
  type Key,
} from "./playground";
import { drawPlay } from "./play-art";
import { journey, visitActors } from "./journey";
import { stepFor } from "./exchange";
import { timeline, duration } from "./runtime";
import { idleDeck, hintFor } from "./behavior";
import { PetGesture, hitTarget, type Hits } from "./gesture";
import { stageNotice, together } from "./attention";
type Casting = "selected" | "waiting";

export function paintPortrait(
  canvas: HTMLCanvasElement,
  p: LocalPet,
  casting?: Casting,
  frame = 0,
  previous?: HTMLCanvasElement,
) {
  const ctx = canvas.getContext("2d")!;
  canvas.width = canvas.height = 256;
  // 播放状态由装扮页统一决定，和桌宠一样按应用偏好播放。
  const animate = !!casting && (p.skin === "citrus" || p.skin === "plum");
  const clip =
    animate && berryMovie(p, "idle") ? new CompanionVideo() : undefined;
  const start = performance.now();
  let raf = 0,
    last = -Infinity;
  function draw(now: number) {
    if (animate) {
      raf = requestAnimationFrame(draw);
      if (document.hidden || now - last < 1000 / 60 - 1) return;
      if (now - last < 40) last += 1000 / 60;
      else last = now;
    }
    const video = clip?.frame(
      casting !== "selected" || now - start >= 3000 ? "idle" : undefined,
    );
    const pose =
      animate && !video
        ? castingPose(
            Math.max(0, now - start),
            p.skin === "plum" ? "plum" : (p.outfit ?? "berry"),
            casting === "selected",
          )
        : undefined;
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    if (pose) {
      ctx.translate(128, 222);
      ctx.rotate(pose.tilt);
      ctx.scale(1, pose.breath);
      ctx.translate(-128, -222);
    }
    if (video) ctx.drawImage(video, 8, 0, 240, 240);
    else
      drawCompanion(
        ctx,
        p.skin,
        "rest",
        0,
        0,
        1,
        pose?.frame ?? frame,
        p.outfit,
        p.skirt,
      );
    ctx.restore();
    // 切换角色、衣服或重播时从上一张实际画面过渡，透明边缘按同一权重相加。
    if (previous) {
      const fade = Math.max(0, 1 - (now - start) / 180);
      if (fade) {
        ctx.save();
        ctx.globalCompositeOperation = "destination-in";
        ctx.globalAlpha = 1 - fade;
        ctx.fillRect(0, 0, 256, 256);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = fade;
        ctx.drawImage(previous, 0, 0, 256, 256);
        ctx.restore();
      } else previous = undefined;
    }
  }
  draw(start);
  return () => {
    clip?.dispose();
    if (animate) cancelAnimationFrame(raf);
  };
}

export function Portrait({
  p,
  casting,
  frame = 0,
  replay = 0,
}: {
  p: LocalPet;
  casting?: Casting;
  frame?: number;
  replay?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rendered = useRef(false);
  const track = p.tracks?.idle;
  useEffect(() => {
    const canvas = ref.current!;
    if (!track) {
      let previous: HTMLCanvasElement | undefined;
      if (
        casting &&
        rendered.current &&
        (p.skin === "plum" || p.skin === "citrus")
      ) {
        previous = document.createElement("canvas");
        previous.width = previous.height = 256;
        previous.getContext("2d")!.drawImage(canvas, 0, 0);
      }
      rendered.current = true;
      return paintPortrait(canvas, p, casting, frame, previous);
    }
    const ctx = canvas.getContext("2d")!;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth / track.frames;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
    };
    img.src = "data:image/png;base64," + track.image;
    return () => {
      img.onload = null;
    };
  }, [
    track?.image,
    track?.frames,
    p.atlas,
    p.bindings?.idle,
    p.skin,
    p.outfit,
    p.skirt,
    casting,
    frame,
    replay,
  ]);
  return <canvas className="portrait" ref={ref} aria-label={p.displayName} />;
}
export function Stage({
  state,
  stage = false,
  scene,
  preview,
  question,
}: {
  state: Snapshot;
  stage?: boolean;
  scene?: Scene;
  preview?: Slot;
  question?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef({ state, scene, preview, question });
  latest.current = { state, scene, preview, question };
  const down = useRef(new PetGesture());
  const hits = useRef<Hits>({});
  const game = useRef(new Playground()).current;
  const ui = useRef<{
    layout: Layout;
    controls: Control[];
    part?: Key;
    tap?: Key;
    held?: { id: Key; pointer: number };
    pressedAt: number;
    lift: boolean;
    photoUntil: number;
    epoch: number;
  }>({
    layout: { width: 0, size: 0, foot: { x: 0, y: 0 } },
    controls: [],
    pressedAt: 0,
    lift: false,
    photoUntil: 0,
    epoch: 0,
  }).current;
  const pointer = useRef({ x: -1, y: -1 });
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d", { willReadFrequently: stage })!;
    let body: BodyFrame = {
      foot: { x: 0, y: 0 },
      phase: "still",
      squash: 0,
      tilt: 0,
      stride: 0,
      asleep: false,
      facing: 1,
    };
    let current: Scene | undefined,
      previous: Scene | undefined,
      chooseIdle = idleDeck();
    const init = performance.now();
    let previewAt = init,
      lastPreview = preview,
      lastQuestion = question;
    const flow = new Continuity();
    const clip = new CompanionVideo();
    const atlas = stage ? loadPlaySheet() : undefined;
    let phaseAt = 0,
      landUntil = 0,
      blinkUntil = 0,
      engaged = false,
      courseAt = init + 18500;
    let outsideSince = 0;
    const cancel = () => {
      release(true);
      game.close();
    };
    // 首次亮相留出一整轮。用户交互、任务和走动仍可立即打断。
    const idleDelay = () =>
      berryMovie(latest.current.state.pet, "idle") ? 10400 : 2700;
    let started = init,
      next = init + idleDelay(),
      last = -1000,
      raf = 0,
      look = 0,
      hint = "",
      until = 0,
      hit = false;
    const images = new Map<string, HTMLImageElement>();
    let material = state.pet.tracks?.idle.image;
    function load(src: string) {
      const old = images.get(src);
      if (old) return old;
      const img = new Image();
      img.src =
        "data:image/" +
        (src.startsWith("UklG") ? "webp" : "png") +
        ";base64," +
        src;
      if (images.size >= 20) images.delete(images.keys().next().value!);
      images.set(src, img);
      return img;
    }
    function check() {
      if (!stage || down.current.active || ui.held) return;
      const { x, y } = pointer.current;
      const d = canvas.width / canvas.clientWidth;
      const alpha =
        x >= 0 && y >= 0 && x < canvas.clientWidth && y < canvas.clientHeight
          ? ctx.getImageData(Math.floor(x * d), Math.floor(y * d), 1, 1).data[3]
          : 0;
      const inside = alpha > 60 || !!controlAt(ui.controls, pointer.current);
      canvas.style.cursor =
        controlAt(ui.controls, pointer.current) || ui.part
          ? "pointer"
          : inside
            ? "grab"
            : "default";
      if (inside !== hit) {
        hit = inside;
        window.pet.hit(hit);
      }
    }
    function begin(s: Scene, now: number) {
      if (
        !s.exchange &&
        s.slot &&
        !current?.exchange &&
        current?.slot === s.slot &&
        current.question === s.question &&
        timeline(current, now - started) === s.motion
      )
        clip.restart();
      current = s;
      started = now;
      next =
        now +
        (s.exchange ? 4200 : duration(s.motion)) +
        Math.max(4200, idleDelay()) +
        Math.random() * 5400;
      hint = s.exchange ? stepFor(s, 0).hint : (s.hint ?? hintFor(s.motion));
      until = now + (s.exchange ? 3150 : s.hint ? 5000 : 1650);
      last = -1000;
    }
    const off = stage
      ? window.pet.body((frame) => {
          if (frame.cursor) {
            const { x, y } = frame.cursor;
            pointer.current =
              x >= 0 &&
              y >= 0 &&
              x < canvas.clientWidth &&
              y < canvas.clientHeight
                ? frame.cursor
                : { x: -1, y: -1 };
          }
          if (frame.asleep !== body.asleep) {
            current = undefined;
            hint = hintFor(frame.asleep ? "sleep" : "wake");
            until = performance.now() + 1600;
          }
          if (frame.phase !== "still" || frame.asleep) {
            current = undefined;
            next = performance.now() + Math.max(2900, idleDelay());
          }
          if (frame.phase !== body.phase) {
            last = -1000;
            phaseAt = performance.now();
            landUntil =
              body.phase === "held" && frame.phase === "still"
                ? phaseAt + 400
                : 0;
          }
          if (frame.parked || frame.phase !== "still" || frame.asleep)
            game.close();
          body = frame;
        })
      : undefined;
    function draw(now: number) {
      raf = requestAnimationFrame(draw);
      const {
        scene,
        preview,
        question,
        state: { pet, prefs, mail },
      } = latest.current;
      // 演示换段保留画布和上一帧，图集的动作时钟从新段首拍重新开始。
      if (preview !== lastPreview || question !== lastQuestion) {
        lastPreview = preview;
        lastQuestion = question;
        previewAt = now;
      }
      if (material !== pet.tracks?.idle.image) {
        images.clear();
        material = pet.tracks?.idle.image;
      }
      if (scene !== previous) {
        previous = scene;
        if (scene) {
          game.close();
          ui.held = undefined;
          begin(scene, now);
          if (stage && !scene.exchange && !prefs.reduced) {
            if (scene.localGame) game.open(scene.localGame, now);
            if (scene.motion === "camera") ui.photoUntil = now + 1800;
          }
        }
      }
      const active = body.phase !== "still";
      if (stage && (active || down.current.active)) window.pet.pulse();
      if (
        stage &&
        ui.lift &&
        !body.asleep &&
        now - ui.pressedAt >= 240 &&
        down.current.lift()
      ) {
        ui.lift = false;
        void window.pet.run({ op: "drag" });
      }
      const motion = current ? timeline(current, now - started) : "idle";
      if (current && motion === "idle" && current.exchange) {
        current = undefined;
      }
      const slow =
        prefs.reduced && !active && !game.mode && !down.current.active;
      const delta = now - last;
      if (slow && delta < 180) return;
      last = now;
      const width = canvas.clientWidth;
      if (!width || document.hidden) return;
      if (!stage) body.foot = { x: width * 0.5, y: width * 0.865 };
      else if (!body.foot.y) return;
      const live = latest.current.state;
      const size = stage ? (body.size ?? prefs.size) : width * 0.53;
      const visit = journey(stage ? live.outing : undefined);
      const layout = (ui.layout = {
        width,
        foot: body.foot,
        size,
        reduced: prefs.reduced,
        builtIn:
          !prefs.reduced &&
          (pet.skin === "citrus" || pet.skin === "plum") &&
          !pet.atlas &&
          !pet.tracks,
      });
      const special = !!(
        stage &&
        atlas?.naturalWidth &&
        berryMovie(pet, "idle") &&
        !prefs.reduced
      );
      const courseReady = !!(
        stage &&
        atlas?.naturalWidth &&
        layout.builtIn &&
        !prefs.reduced &&
        !pet.bindings?.jump &&
        !pet.bindings?.idle
      );
      const free =
        stage &&
        !active &&
        !body.parked &&
        !body.asleep &&
        !visit.visitor &&
        !prefs.reduced &&
        !down.current.active &&
        !ui.held;
      const p = pointer.current;
      if (stage) {
        if (
          (visit.visitor && game.mode && game.mode !== "wheel") ||
          (game.mode === "course" &&
            stageNotice(live, undefined, 0)?.notice.urgent)
        )
          game.close();
        if (
          (game.mode === "course" && !courseReady) ||
          (prefs.reduced && game.mode && game.mode !== "wheel")
        )
          game.close();
        if (game.mode && current && !current.exchange && current.localGame)
          current = undefined;
        if (game.menu && p.x < 0) {
          if (!outsideSince) outsideSince = now;
          if (now - outsideSince > 550) game.close();
        } else outsideSince = 0;
        if (
          free &&
          !game.mode &&
          motion === "idle" &&
          !current?.exchange &&
          !stageNotice(live, undefined, 0)?.notice.urgent
        ) {
          const gesture = game.trail.sample(layout, p, now);
          if (gesture === "blink") blinkUntil = now + 260;
          else if (gesture) game.open(gesture, now);
        } else game.trail.clear();
        game.tick(now, layout, p);
        if (engaged !== !!game.mode) {
          engaged = !!game.mode;
          void window.pet.run({ op: "engaged", active: engaged });
          if (!engaged) next = now + idleDelay();
        }
        ui.part =
          free && !game.mode && motion === "idle" && hit && p.x >= 0
            ? bodyPart(layout, p)
            : undefined;
      }
      if (
        !preview &&
        !game.mode &&
        !down.current.active &&
        !body.parked &&
        !visit.visitor &&
        (!stage || latest.current.state.duet?.leader !== false) &&
        motion === "idle" &&
        !active &&
        !body.asleep &&
        now >= next &&
        (!current ||
          current.exchange ||
          !current.mailId ||
          now - started >= 6100) &&
        !prefs.reduced
      ) {
        if (
          courseReady &&
          now >= courseAt &&
          body.foot.y >= size * 1.32 &&
          !live.preview &&
          !mail.some((m) => !m.seen) &&
          !stageNotice(live, undefined, 0)
        ) {
          game.open("course", now);
          courseAt = now + 85000 + Math.random() * 45000;
        } else {
          const motion = chooseIdle();
          begin({ motion }, now);
          if (stage) void window.pet.run({ op: "ambient", motion });
        }
      }
      const pixels = Math.round(width * devicePixelRatio);
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
      ctx.setTransform(pixels / width, 0, 0, pixels / width, 0, 0);
      ctx.clearRect(0, 0, width, width);
      const x = pointer.current.x;
      const focus =
        x < 0 ? 0 : Math.min(1, Math.max(-1, ((x - body.foot.x) / size) * 2.5));
      look += (focus - look) * (1 - Math.exp(-Math.min(delta, 64) / 92));
      const ms = now - started;
      let bubble = now < until ? hint : "";
      if (current?.exchange === "in" && ms < 800) bubble = "";
      if (!current && !body.asleep && now - init < 2200)
        bubble = "左键玩耍，右键回小窝";
      if (visit.key && !body.asleep) bubble = visit.hint;
      const mailId = current && !current.exchange ? current.mailId : undefined;
      if (mailId && ms < 6100) bubble = "";
      const alert =
        stage && !prefs.dnd
          ? stageNotice(live, mailId, ms, prefs.bubbles && together(live))
          : undefined;
      const notice =
        alert?.notice.urgent || (!visit.visitor && !current?.exchange)
          ? alert?.notice
          : undefined;
      const keepBubble =
        !game.mode &&
        alert?.target === "codex" &&
        bubble &&
        !notice?.urgent &&
        (visit.key ||
          (current && !["wave", "code", "read", "idle"].includes(motion)));
      if (game.mode) bubble = game.hint(now);
      const returning = live.outing?.current;
      const cardBack =
        returning?.phase === "gift" &&
        !returning.host &&
        !!live.card &&
        live.card.id === returning.id;
      if (cardBack && !game.mode && now < until && current?.motion === "hug")
        bubble = "花里藏着合影，点相册看看";
      const local = !!game.mode && !game.menu;
      const blinking =
        now < blinkUntil &&
        !game.mode &&
        !active &&
        !down.current.active &&
        motion === "idle";
      const poseFoot = game.actorOffset(layout, look, now);
      const kind: PerformanceKind | undefined =
        body.phase === "held"
          ? "held"
          : body.phase === "air"
            ? "air"
            : body.phase === "settle" || now < landUntil
              ? "land"
              : game.mode === "course"
                ? "course"
                : game.mode === "rub"
                  ? "rub"
                  : blinking
                    ? "blink"
                    : ui.lift && down.current.active && now - ui.pressedAt > 65
                      ? "press"
                      : undefined;
      const acting = kind === "course" || kind === "rub" ? game.start : phaseAt;
      ui.controls =
        stage && !active && !body.asleep && !body.parked && !down.current.active
          ? game.controls(layout, now, visit.visitor, cardBack, courseReady)
          : [];
      if (visit.visitor && !game.menu && !notice) bubble = "";

      hits.current = paint(ctx, {
        performance:
          kind && (special || (kind === "course" && courseReady)) && atlas
            ? { atlas, kind, ms: now - acting }
            : undefined,
        photo: now < ui.photoUntil,
        controlsOpen: game.menu,
        playing: !!game.mode,
        video: clip,
        question,
        together: stage && together(live) && !visit.visitor,
        noticeTarget: alert?.target,
        flow,
        width,
        size,
        body: {
          ...body,
          foot: poseFoot,
          facing:
            game.mode === "fish"
              ? body.foot.x < width / 2
                ? 1
                : -1
              : game.mode === "bubbles"
                ? body.foot.x < width / 2
                  ? -1
                  : 1
                : body.facing,
          cursor: pointer.current,
        },
        ...(visit.visitor ? visitActors(live) : { pet }),
        scene: local
          ? { motion: game.motion }
          : blinking
            ? { motion: "nuzzle" }
            : current,
        preview,
        notice:
          keepBubble && prefs.bubbles && notice?.label
            ? undefined
            : game.mode &&
                bubble &&
                alert?.target === "codex" &&
                notice &&
                !notice.urgent
              ? { ...notice, label: "" }
              : notice,
        ms: local
          ? game.sceneTime(now) % duration(game.motion)
          : blinking
            ? 850
            : ms,
        clock: now - (preview ? previewAt : init),
        look,
        reduced: prefs.reduced,
        side: prefs.side === "left" ? 1 : -1,
        unread: stage && !(mailId && ms < 1100) && mail.some((m) => !m.seen),
        hint: stage && (prefs.bubbles || !!game.mode) ? bubble : "",
        load,
      });
      if (stage)
        drawPlay(
          ctx,
          layout,
          game,
          ui.controls,
          p,
          now,
          prefs.reduced,
          ui.part,
        );
      check();
    }
    const move = (e: MouseEvent) => {
      pointer.current = { x: e.offsetX, y: e.offsetY };
      if ((down.current.active || ui.held) && !(e.buttons & 1)) release(true);
      check();
    };
    const leave = () => {
      pointer.current.x = -1;
      check();
    };
    if (stage) window.addEventListener("blur", cancel);
    canvas.addEventListener("mousemove", move);
    canvas.addEventListener("mouseleave", leave);
    draw(init);
    return () => {
      off?.();
      if (stage) {
        window.removeEventListener("blur", cancel);
        cancel();
        if (engaged) void window.pet.run({ op: "engaged", active: false });
      }
      clip.dispose();
      cancelAnimationFrame(raf);
      canvas.removeEventListener("mousemove", move);
      canvas.removeEventListener("mouseleave", leave);
    };
  }, [stage]);
  function release(cancel = false, e?: React.PointerEvent) {
    if (ui.held && (!e || e.pointerId === ui.held.pointer)) {
      const { id } = ui.held;
      ui.held = undefined;
      if (cancel || !e) {
        game.dragging = undefined;
        return;
      }
      const p = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
      const now = performance.now();
      if (id === "cookie" && game.mode === "feed") {
        game.bite(now, p, ui.layout);
        return;
      }
      if (controlAt(ui.controls, p)?.id !== id) return;
      const command = game.choose(id, now);
      ui.controls = [];
      if (
        command === "menu" ||
        command === "mailbox" ||
        command === "photo" ||
        command === "album"
      )
        void window.pet.run({ op: command });
      return;
    }
    const result = down.current.finish(e, cancel);
    if (!stage || !result) return;
    ui.lift = false;
    const tap = ui.tap,
      epoch = ui.epoch;
    if (result.drag) void window.pet.run({ op: "drag" });
    void window.pet
      .run({ op: "drop", cancel, click: result.click })
      .then(({ wheel }) => {
        if (!wheel || epoch !== ui.epoch || tap === "close") return;
        if (tap === "left" || tap === "right")
          void window.pet.run({
            op: "footstep",
            direction: tap === "left" ? -1 : 1,
          });
        else game.open(tap === "rps" ? "rps" : "wheel", performance.now());
      });
  }
  return (
    <canvas
      className="stage"
      ref={ref}
      aria-label={state.pet.displayName}
      onContextMenu={(e) => {
        e.preventDefault();
        release(true);
        game.close();
        ui.epoch++;
        if (stage) void window.pet.run({ op: "home" });
      }}
      onPointerDown={(e) => {
        if (
          !stage ||
          e.button !== 0 ||
          !e.isPrimary ||
          ui.held ||
          down.current.active
        )
          return;
        const target = hitTarget(
          hits.current,
          e.nativeEvent.offsetX,
          e.nativeEvent.offsetY,
        );
        const p = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
        const item = target === "actor" && controlAt(ui.controls, p);
        ui.epoch++;
        if (item) {
          ui.held = { id: item.id, pointer: e.pointerId };
          if (item.id === "cookie") game.dragging = p;
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
        ui.tap = game.menu ? "close" : ui.part;
        ui.pressedAt = performance.now();
        ui.lift = target === "actor";
        game.close();
        if (down.current.press(e, target)) {
          e.currentTarget.setPointerCapture(e.pointerId);
          void window.pet.run({ op: "press" });
        }
      }}
      onPointerMove={(e) => {
        if (ui.held?.id === "cookie" && ui.held.pointer === e.pointerId)
          game.dragging = {
            x: e.nativeEvent.offsetX,
            y: e.nativeEvent.offsetY,
          };
        if (stage && down.current.move(e)) {
          ui.lift = false;
          void window.pet.run({ op: "drag" });
        }
      }}
      onPointerUp={(e) => {
        if (e.button === 0) release(false, e);
      }}
      onPointerCancel={(e) => release(true, e)}
      onLostPointerCapture={(e) => release(true, e)}
    />
  );
}
