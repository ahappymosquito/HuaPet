// 绘制桌宠、私信提示和位置邀请，处理像素命中、单击和拖拽及独立预览。
import type { Slot, LocalPet } from "./artwork";
import React, { useEffect, useRef } from "react";
import { Continuity } from "./continuity";
import { drawCompanion } from "./companion";
import type { Snapshot, Scene } from "./model";
import type { BodyFrame } from "./physics";
import { paint } from "./paint";
import { journey } from "./journey";
import { stepFor } from "./exchange";
import { timeline, duration } from "./runtime";
import { idleDeck, hintFor } from "./behavior";
import { PetGesture, hitTarget, type Hits } from "./gesture";
import { messageHint } from "./attention";
import { taskNotice } from "./tasks";
export function Portrait({ p }: { p: LocalPet }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const track = p.tracks?.idle;
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    if (!track) {
      canvas.width = canvas.height = 256;
      drawCompanion(ctx, p.skin, "rest", 0, 0, 1, 0, p.outfit);
      return;
    }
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
  }, [track?.image, track?.frames, p.skin, p.outfit]);
  return <canvas className="portrait" ref={ref} aria-label={p.displayName} />;
}
export function Stage({
  state,
  stage = false,
  scene,
  preview,
}: {
  state: Snapshot;
  stage?: boolean;
  scene?: Scene;
  preview?: Slot;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef({ state, scene });
  latest.current = { state, scene };
  const down = useRef(new PetGesture());
  const hits = useRef<Hits>({});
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
    const flow = new Continuity();
    let started = init,
      next = init + 2700,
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
      if (!stage || down.current.active) return;
      const { x, y } = pointer.current;
      const d = canvas.width / canvas.clientWidth;
      const alpha =
        x >= 0 && y >= 0 && x < canvas.clientWidth && y < canvas.clientHeight
          ? ctx.getImageData(Math.floor(x * d), Math.floor(y * d), 1, 1).data[3]
          : 0;
      const inside = alpha > 60;
      if (inside !== hit) {
        hit = inside;
        window.pet.hit(hit);
      }
    }
    function begin(s: Scene, now: number) {
      current = s;
      started = now;
      next =
        now +
        (s.exchange ? 4200 : duration(s.motion)) +
        4200 +
        Math.random() * 5400;
      hint = s.exchange ? stepFor(s, 0).hint : hintFor(s.motion);
      until = now + (s.exchange ? 3150 : 1650);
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
            next = performance.now() + 2900;
          }
          if (frame.phase !== body.phase) last = -1000;
          body = frame;
        })
      : undefined;
    function draw(now: number) {
      raf = requestAnimationFrame(draw);
      const {
        scene,
        state: { pet, prefs, mail },
      } = latest.current;
      if (material !== pet.tracks?.idle.image) {
        images.clear();
        material = pet.tracks?.idle.image;
      }
      if (scene !== previous) {
        previous = scene;
        if (scene) begin(scene, now);
      }
      const active = body.phase !== "still";
      if (stage && (active || down.current.active)) window.pet.pulse();
      const motion = current ? timeline(current, now - started) : "idle";
      if (current && motion === "idle" && current.exchange) {
        current = undefined;
      }
      const slow = prefs.reduced && !active;
      const delta = now - last;
      if (slow && delta < 180) return;
      last = now;
      const width = canvas.clientWidth;
      if (!width || document.hidden) return;
      if (!stage) body.foot = { x: width * 0.5, y: width * 0.865 };
      else if (!body.foot.y) return;
      if (
        !preview &&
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
        const motion = chooseIdle();
        begin({ motion }, now);
        if (stage) void window.pet.run({ op: "ambient", motion });
      }
      const pixels = Math.round(width * devicePixelRatio);
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
      ctx.setTransform(pixels / width, 0, 0, pixels / width, 0, 0);
      ctx.clearRect(0, 0, width, width);
      const size = stage ? (body.size ?? prefs.size) : width * 0.53;
      const x = pointer.current.x;
      const focus =
        x < 0 ? 0 : Math.min(1, Math.max(-1, ((x - body.foot.x) / size) * 2.5));
      look += (focus - look) * (1 - Math.exp(-Math.min(delta, 64) / 92));
      const ms = now - started;
      let bubble = now < until ? hint : "";
      if (current?.exchange === "in" && ms < 800) bubble = "";
      if (!current && !body.asleep && now - init < 2200) bubble = "右键找我玩";
      const visit = journey(stage ? latest.current.state.outing : undefined);
      if (visit.key && !body.asleep) bubble = visit.hint;
      const mailId = current && !current.exchange ? current.mailId : undefined;
      const invite = latest.current.state.duet?.mode === "asked";
      const alert = invite
        ? { label: "同步位置吗？点我", count: 1, urgent: true }
        : messageHint(latest.current.state.preview, mailId, ms);
      if (mailId && ms < 6100) bubble = "";
      const notice =
        stage && !prefs.dnd && !visit.visitor && !current?.exchange
          ? (alert ?? taskNotice(latest.current.state.codex))
          : undefined;
      const keepBubble =
        !alert &&
        bubble &&
        !notice?.urgent &&
        (visit.key ||
          (current && !["wave", "code", "read", "idle"].includes(motion)));
      hits.current = paint(ctx, {
        noticeTarget: invite ? "invite" : alert ? "badge" : "codex",
        visitor: visit.visitor,
        flow,
        width,
        size,
        body: { ...body, cursor: pointer.current },
        pet,
        scene: current,
        preview,
        notice:
          keepBubble && prefs.bubbles && notice?.label ? undefined : notice,
        ms,
        clock: now - init,
        look,
        reduced: prefs.reduced,
        side: prefs.side === "left" ? 1 : -1,
        unread: stage && !(mailId && ms < 1100) && mail.some((m) => !m.seen),
        hint: stage && prefs.bubbles ? bubble : "",
        load,
      });
      check();
    }
    const move = (e: MouseEvent) => {
      pointer.current = { x: e.offsetX, y: e.offsetY };
      if (down.current.active && !(e.buttons & 1)) release(true);
      check();
    };
    const leave = () => {
      pointer.current.x = -1;
      check();
    };
    canvas.addEventListener("mousemove", move);
    canvas.addEventListener("mouseleave", leave);
    draw(init);
    return () => {
      off?.();
      cancelAnimationFrame(raf);
      canvas.removeEventListener("mousemove", move);
      canvas.removeEventListener("mouseleave", leave);
    };
  }, [stage, preview]);
  function release(cancel = false, e?: React.PointerEvent) {
    const result = down.current.finish(e, cancel);
    if (!stage || !result) return;
    if (result.drag) void window.pet.run({ op: "drag" });
    void window.pet.run({ op: "drop", cancel, click: result.click });
  }
  return (
    <canvas
      className="stage"
      ref={ref}
      aria-label={state.pet.displayName}
      onContextMenu={(e) => {
        e.preventDefault();
        release(true);
        if (stage) void window.pet.run({ op: "menu" });
      }}
      onPointerDown={(e) => {
        if (!stage) return;
        const target = hitTarget(
          hits.current,
          e.nativeEvent.offsetX,
          e.nativeEvent.offsetY,
        );
        if (down.current.press(e, target)) {
          e.currentTarget.setPointerCapture(e.pointerId);
          void window.pet.run({ op: "press" });
        }
      }}
      onPointerMove={(e) => {
        if (stage && down.current.move(e)) {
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
