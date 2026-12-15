// 在高分屏 Canvas 上绘制角色和粒子，使用真实像素透明度判断桌面点击区域。
import React, { useEffect, useRef } from "react";
import { animal } from "../../packages/animals";
import type { Pet } from "../../packages/protocol";
import { movement, timeline } from "./runtime";
import type { Scene, Snapshot } from "./model";
const images = new Map<string, HTMLImageElement>();
function load(src: string) {
  let image = images.get(src);
  if (!image) {
    image = new Image();
    image.src = src;
    if (src.startsWith("data:image/png")) return image;
    if (images.size > 130) images.delete(images.keys().next().value!);
    images.set(src, image);
  }
  return image;
}
const sheet = (p: Pet) => p.tracks?.idle;
export function Portrait({ p }: { p: Pet }) {
  const t = sheet(p);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const img = load(
      t
        ? "data:image/png;base64," + t.image
        : "data:image/svg+xml;charset=utf-8," +
            encodeURIComponent(animal(p.skin === "bun")),
    );
    let active = true;
    img
      .decode()
      .then(() => {
        if (!active || !ref.current) return;
        const canvas = ref.current;
        canvas.width = img.naturalWidth / (t?.frames || 1);
        canvas.height = img.naturalHeight;
        canvas.getContext("2d")!.drawImage(img, 0, 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [p.skin, t?.image]);
  return <canvas ref={ref} className="portrait" aria-label={p.displayName} />;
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
    latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d", { willReadFrequently: stage })!;
    const init = performance.now();
    let last = -1000,
      tick = 0,
      lastHit = false,
      pointer = { x: -1, y: -1 },
      next = init + 12000;
    let current = scene,
      started = init;
    const source = new Map<string, HTMLImageElement>();
    function hit() {
      if (!stage) return;
      const { x, y } = pointer;
      const on =
        x >= 0 &&
        y >= 0 &&
        x < canvas.width &&
        y < canvas.height &&
        ctx.getImageData(x, y, 1, 1).data[3] > 40;
      if (on !== lastHit) {
        lastHit = on;
        window.pet.hit(on);
      }
    }
    function draw(now: number) {
      tick = requestAnimationFrame(draw);
      const { pet, prefs, mail } = latest.current;
      const ms = now - started;
      const motion = current ? timeline(current, ms) : "idle";
      if (now - last < (prefs.reduced ? 400 : motion === "idle" ? 80 : 33))
        return;
      last = now;
      if (motion === "idle" && now > next && !prefs.reduced) {
        current = {
          pet,
          motion: (["stretch", "wiggle", "sleep", "peek", "sneeze"] as const)[
            Math.floor(Math.random() * 5)
          ],
        };
        started = now;
        next = now + 18000 + Math.random() * 24000;
        return;
      }
      const p = motion !== "idle" && current ? current.pet : pet;
      const d = window.devicePixelRatio;
      const size = Math.round(canvas.clientWidth * d);
      if (size < 1) return;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      ctx.setTransform(size / 256, 0, 0, size / 256, 0, 0);
      ctx.clearRect(0, 0, 256, 256);
      const time = prefs.reduced ? 0 : ms;
      const { x, y, sx, sy, angle, pose, effect, mirror } = movement(
        prefs.reduced ? "idle" : motion,
        time,
        prefs.side === "left" ? 1 : -1,
      );
      const key =
        pose === "run"
          ? "walk"
          : pose === "wave"
            ? "wave"
            : pose === "happy"
              ? "happy"
              : "idle";
      const track = p.tracks?.[key] ?? p.tracks?.idle;
      const step = Math.floor(time / (motion === "idle" ? 190 : 95)) % 8;
      const name = track ? track.image : p.skin + pose + step;
      let img = source.get(name);
      if (!img) {
        if (track && source.size >= 4) source.clear();
        img = load(
          track
            ? "data:image/png;base64," + track.image
            : "data:image/svg+xml;charset=utf-8," +
                encodeURIComponent(
                  animal(p.skin === "bun", prefs.reduced ? "rest" : pose, step),
                ),
        );
        source.set(name, img);
      }
      if (img.naturalWidth) {
        const fw = img.naturalWidth / (track?.frames ?? 1),
          fh = img.naturalHeight;
        const frame = track
          ? Math.floor((time / 1000) * track.fps) % track.frames
          : 0;
        const scale = 138 / Math.max(fw, fh);
        const w = fw * scale,
          h = fh * scale;
        const foot = Math.min(223, 250 - (1 - p.anchor.y) * h);
        const center = Math.max(
          p.anchor.x * w + 2,
          Math.min(128, 254 - w * (1 - p.anchor.x)),
        );
        ctx.save();
        ctx.translate(center + x * 138, foot + y * 138);
        ctx.rotate(angle);
        ctx.scale(sx * mirror, sy);
        ctx.drawImage(
          img,
          fw * frame,
          0,
          fw,
          fh,
          -w * p.anchor.x,
          -h * p.anchor.y,
          w,
          h,
        );
        ctx.restore();
      }
      if (effect) {
        for (let i = 0; i < 5; i++) {
          const u = (time / 1600 + i * 0.2) % 1;
          ctx.save();
          ctx.globalAlpha = Math.sin(Math.PI * u);
          ctx.translate(128 + Math.sin(i * 7 + u * 2) * 72, 118 - 98 * u);
          ctx.rotate(0.2 * Math.sin(i + u * 5));
          ctx.fillStyle =
            effect === "★" || effect === "✦"
              ? "#ed9a2c"
              : effect === "z"
                ? "#397cad"
                : "#f05d78";
          ctx.font = "bold " + (16 + 8 * u) + 'px "Segoe UI Emoji",sans-serif';
          ctx.fillText(effect, -9, 0);
          ctx.restore();
        }
      }
      if (stage && mail.some((m) => !m.seen)) {
        ctx.fillStyle = "#cb405c";
        ctx.beginPath();
        ctx.arc(193, 82, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "white";
        for (const [x, y, r] of [
          [193, 86, 6],
          [185, 80, 2.6],
          [190, 75, 2.6],
          [196, 75, 2.6],
          [201, 80, 2.6],
        ]) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      hit();
    }
    function move(e: MouseEvent) {
      pointer = {
        x: e.offsetX * devicePixelRatio,
        y: e.offsetY * devicePixelRatio,
      };
      hit();
    }
    function leave() {
      pointer.x = -1;
      hit();
    }
    canvas.addEventListener("mousemove", move);
    canvas.addEventListener("mouseleave", leave);
    draw(init);
    return () => {
      cancelAnimationFrame(tick);
      canvas.removeEventListener("mousemove", move);
      canvas.removeEventListener("mouseleave", leave);
    };
  }, [scene, state.pet.skin, state.prefs.reduced]);
  const down = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  function release(cancel = false) {
    const p = down.current;
    down.current = null;
    if (!p) return;
    if (p.moved) void window.pet.run({ op: "drop" });
    else if (!cancel)
      void window.pet.run({
        op: stage && state.mail.some((m) => !m.seen) ? "show" : "pat",
      });
  }
  return (
    <canvas
      ref={ref}
      className="stage"
      aria-label={state.pet.displayName}
      onContextMenu={(e) => {
        e.preventDefault();
        void window.pet.run({ op: "show" });
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        down.current = { x: e.screenX, y: e.screenY, moved: false };
      }}
      onPointerMove={(e) => {
        const p = down.current;
        if (
          stage &&
          p &&
          !p.moved &&
          Math.hypot(p.x - e.screenX, p.y - e.screenY) > 3
        ) {
          p.moved = true;
          void window.pet.run({ op: "drag" });
        }
      }}
      onPointerUp={() => release()}
      onLostPointerCapture={() => release(true)}
      onPointerCancel={() => release(true)}
    />
  );
}
