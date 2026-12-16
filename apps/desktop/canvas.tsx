// 桌面舞台及预览共用连续绘制循环，拖动时保持捕获，其余时间只接收实心像素点击。
import React, { useEffect, useRef } from "react";
import { Continuity } from "./continuity";
import { drawCompanion } from "./companion";
import type { Pet } from "../../packages/protocol";
import type { Snapshot, Scene } from "./model";
import type { BodyFrame } from "./physics";
import { paint } from "./paint";
import { stepFor } from "./exchange";
import { timeline, duration } from "./runtime";
import { idleDeck, hintFor } from "./behavior";
export function Portrait({ p }: { p: Pet }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const track = p.tracks?.idle;
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    if (!track) {
      canvas.width = canvas.height = 256;
      drawCompanion(ctx, p.skin, "rest", 0);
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
  }, [track?.image, track?.frames, p.skin]);
  return <canvas className="portrait" ref={ref} aria-label={p.displayName} />;
}
export function Stage({
  state,
  stage = false,
  scene,
}: {
  state: Snapshot;
  stage?: boolean;
  scene?: Scene;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef({ state, scene });
  latest.current = { state, scene };
  const down = useRef<{
    x: number;
    y: number;
    moving: boolean;
    badge: boolean;
  } | null>(null);
  const badge = useRef<{ x: number; y: number } | undefined>(undefined);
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
      img.src = "data:image/png;base64," + src;
      if (images.size >= 8) images.delete(images.keys().next().value!);
      images.set(src, img);
      return img;
    }
    function check() {
      if (!stage || down.current) return;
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
      if (stage && (active || down.current)) window.pet.pulse();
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
        motion === "idle" &&
        !active &&
        !body.asleep &&
        now >= next &&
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
      const size = stage ? prefs.size : width * 0.53;
      const x = pointer.current.x;
      const focus =
        x < 0 ? 0 : Math.min(1, Math.max(-1, ((x - body.foot.x) / size) * 2.5));
      look += (focus - look) * (1 - Math.exp(-Math.min(delta, 64) / 92));
      const ms = now - started;
      let bubble = now < until ? hint : "";
      if (current?.exchange === "in" && ms < 800) bubble = "";
      if (!current && !body.asleep && now - init < 2200) bubble = "右键找我玩";
      badge.current = paint(ctx, {
        flow,
        width,
        size,
        body,
        pet,
        scene: current,
        ms,
        clock: now - init,
        look,
        reduced: prefs.reduced,
        side: prefs.side === "left" ? 1 : -1,
        unread: stage && mail.some((m) => !m.seen),
        hint: stage && prefs.bubbles ? bubble : "",
        load,
      });
      check();
    }
    const move = (e: MouseEvent) => {
      pointer.current = { x: e.offsetX, y: e.offsetY };
      if (down.current && !(e.buttons & 1)) release(true);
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
  }, [stage]);
  function release(cancel = false) {
    const p = down.current;
    if (!p) return;
    down.current = null;
    if (stage) void window.pet.run({ op: "drop", cancel });
    if (!cancel && !p.moving)
      void window.pet.run({ op: p.badge ? "show" : "pat" });
  }
  return (
    <canvas
      className="stage"
      ref={ref}
      aria-label={state.pet.displayName}
      onContextMenu={(e) => {
        e.preventDefault();
        if (stage) void window.pet.run({ op: "menu" });
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const b = badge.current;
        down.current = {
          x: e.screenX,
          y: e.screenY,
          moving: false,
          badge:
            !!b &&
            Math.hypot(
              e.nativeEvent.offsetX - b.x,
              e.nativeEvent.offsetY - b.y,
            ) < 18,
        };
        if (stage) void window.pet.run({ op: "press" });
      }}
      onPointerMove={(e) => {
        const p = down.current;
        if (
          stage &&
          p &&
          !p.moving &&
          Math.hypot(p.x - e.screenX, p.y - e.screenY) > 4
        ) {
          p.moving = true;
          void window.pet.run({ op: "drag" });
        }
      }}
      onPointerUp={(e) => {
        if (e.button === 0) release();
      }}
      onPointerCancel={() => release(true)}
      onLostPointerCapture={() => release(true)}
    />
  );
}
