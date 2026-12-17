// 验证选角舞台的互动、待机、即时保存、跨角色恢复和自定义背景隔离。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Local } from "../apps/desktop/local";
import { Wardrobe } from "../apps/desktop/wardrobe";
import { command } from "../apps/desktop/model";
import { skirts, skirtNames } from "../apps/desktop/artwork";
import { builtin, pet } from "../packages/protocol";
import { castingPose, dress } from "../apps/desktop/companion";
import { paintPortrait } from "../apps/desktop/canvas";
import { costume } from "../scripts/costume";
import { createCanvas } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { importBackdrop } from "../apps/desktop/import-art";
import sharp from "sharp";

test("选角首页只展示两位主角、当前三套衣服和折叠入口", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const render = () =>
    renderToStaticMarkup(
      createElement(Wardrobe, {
        s: {
          pet: db.localPet,
          closet: db.closet,
          prefs: db.prefs,
          mail: [],
          pending: 0,
          online: false,
          actionsOnly: true,
        },
        run: async () => assert.fail("展示舞台不应自动换装"),
      }),
    );
  const first = render();
  assert.match(first, /class="spotlight"/);
  assert.match(first, /data-selected="citrus"/);
  assert.match(first, /导入与动作/);
  assert.match(first, /换背景/);
  assert.match(first, /aria-label="暂停待机动作"/);
  db.set("prefs", { reduced: true });
  assert.match(render(), /aria-label="播放待机动作"/);
  db.set("prefs", { reduced: false });
  assert.match(first, /宠物名字/);
  assert.match(first, /id="pet-name"[^>]+value="噜噜"/);
  assert.match(first, /草莓裤/);
  assert.doesNotMatch(first, /保存|橘子|雪团|PNG|Codex|试穿|帧率/);
  assert.equal(first.match(/class="performer"/g)?.length, 2);
  assert.equal(first.match(/aria-pressed="true"/g)?.length, 2);
  db.selectPet("plum");
  for (const skirt of skirts) {
    db.setSkirt(skirt);
    const html = render();
    assert.match(html, /data-selected="plum"/);
    assert.ok(
      html.includes(`aria-label="${skirtNames[skirt]}" aria-pressed="true"`),
    );
    assert.doesNotMatch(html, /草莓裤|保存/);
  }
  for (const skin of ["fox", "bun"] as const) {
    assert.equal(command.safeParse({ op: "selectPet", skin }).success, false);
    db.set("pet", builtin(skin));
    assert.doesNotMatch(render(), /橘子|雪团|spotlight/);
  }
});

test("Windows 关闭动画时，选角画布仍按应用选择播放，两只角色挥手后继续换帧，静态缩略图不调度", async (t) => {
  dress((await costume()) as unknown as CanvasImageSource);
  let pending: FrameRequestCallback | undefined;
  const env = {
    window: {
      matchMedia: () => ({
        matches: true,
        addEventListener() {},
        removeEventListener() {},
      }),
    },
    document: { hidden: false },
    requestAnimationFrame: (fn: FrameRequestCallback) => {
      pending = fn;
      return 1;
    },
    cancelAnimationFrame: () => {
      pending = undefined;
    },
  };
  for (const [key, value] of Object.entries(env)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  for (const skin of ["citrus", "plum"] as const) {
    const canvas = createCanvas(256, 256);
    const p = { ...builtin(skin), outfit: "orange" as const };
    const start = performance.now();
    const stop = paintPortrait(
      canvas as unknown as HTMLCanvasElement,
      p,
      skin === "citrus" ? "selected" : "waiting",
    );
    const images = new Set<string>();
    for (let ms = 1400; ms <= 10000; ms += 100) {
      pending?.(start + ms);
      images.add(createHash("sha256").update(canvas.data()).digest("hex"));
    }
    stop();
    assert.ok(
      images.size > 20,
      skin + " 在 87 次采样中只有 " + images.size + " 幅画面",
    );
    assert.equal(pending, undefined);
    const dispose = paintPortrait(canvas as unknown as HTMLCanvasElement, p);
    assert.equal(pending, undefined);
    dispose();
  }
});

test("选中后循环挥手以外的小动作，候选角色也有独立的待机节奏", () => {
  for (const style of ["plum", "berry", "melon", "orange"] as const) {
    for (const selected of [true, false]) {
      const frames = new Set<number>();
      for (let ms = 1600; ms < 24000; ms += 50) {
        const pose = castingPose(ms, style, selected);
        if (typeof pose.frame === "number") frames.add(pose.frame);
        assert.ok(
          Math.abs(pose.tilt) < 0.03 && Math.abs(pose.breath - 1) < 0.01,
        );
      }
      assert.ok(frames.size > 8);
      assert.ok(
        [...frames].some(
          (i) => Math.floor(i / 6) === (style === "plum" ? 8 : 11),
        ),
      );
    }
  }
  assert.notDeepEqual(
    castingPose(3000, "berry", false),
    castingPose(3000, "plum", false),
  );
});

test("名字可独立编辑，背景只允许本机选择、读取和恢复", () => {
  assert.ok(
    command.safeParse({ op: "save", skin: "plum", name: "桃桃" }).success,
  );
  assert.ok(
    !command.safeParse({ op: "save", skin: "plum", name: " " }).success,
  );
  for (const action of ["choose", "read", "reset"]) {
    assert.deepEqual(
      command.parse({ op: "backdrop", action, path: "ignored" }),
      { op: "backdrop", action },
    );
  }
  assert.ok(!command.safeParse({ op: "backdrop", action: "url" }).success);
});

test("舞台背景自动转正、居中裁剪和清除元数据，拒绝坏图及超限文件", async () => {
  for (const format of ["png", "jpeg", "webp"] as const) {
    const input = await sharp({
      create: { width: 300, height: 400, channels: 3, background: "#d49063" },
    })
      .withMetadata({ orientation: 6 })
      .toFormat(format)
      .toBuffer();
    const bytes = Buffer.from(await importBackdrop(input), "base64");
    const meta = await sharp(bytes).metadata();
    assert.equal(meta.format, "webp");
    assert.equal(meta.width, 1760);
    assert.equal(meta.height, 880);
    assert.equal(meta.exif, undefined);
  }
  await assert.rejects(importBackdrop(Buffer.from("invalid")), /静态背景/);
  await assert.rejects(
    importBackdrop(Buffer.alloc(10 * 1024 * 1024 + 1)),
    /10 MiB/,
  );
});

test("切换角色保留各自的名字、脚底、服装和动作，导入素材不进入缩略信息或共享协议", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  assert.throws(() => db.selectPet("custom"), /先导入/);
  const strip = { image: "local-only", frames: 1, fps: 6 };
  db.set("pet", { ...db.pet, displayName: "橙橙", anchor: { x: 0.4, y: 0.7 } });
  db.set("artwork", { outfit: "sun", bindings: { wave: strip } });
  const lulu = db.localPet;
  assert.equal(lulu.outfit, "melon");
  db.selectPet("plum");
  assert.equal(db.closet.outfit, "melon");
  assert.equal(db.closet.names?.citrus, "橙橙");
  assert.equal(db.localPet.bindings, undefined);
  db.set("shared", "current");
  db.setSkirt("holly");
  assert.equal(db.get("shared", ""), "current");
  assert.deepEqual(pet.parse(db.pet), builtin("plum"));
  db.selectPet("citrus");
  assert.equal(db.get("shared", null), null);
  assert.deepEqual(db.localPet, lulu);
  assert.throws(() => db.setSkirt("snow"), /选用噜妹/);
  const custom = {
    ...builtin("bun"),
    skin: "custom" as const,
    tracks: { idle: strip },
    atlas: { version: 2 as const, image: "local-only" },
  };
  db.savePet(custom);
  db.selectPet("plum");
  assert.equal(db.localPet.skirt, "holly");
  assert.equal(db.localPet.outfit, undefined);
  assert.doesNotMatch(JSON.stringify(db.closet), /local-only/);
  db.selectPet("custom");
  assert.deepEqual(db.localPet, custom);
  db.selectPet("citrus");
  assert.deepEqual(db.localPet, lulu);
  assert.ok(command.safeParse({ op: "selectPet", skin: "plum" }).success);
  assert.ok(command.safeParse({ op: "skirt", skirt: "holly" }).success);
  assert.ok(!command.safeParse({ op: "skirt", skirt: "melon" }).success);
  assert.ok(!command.safeParse({ op: "selectPet", skin: "invalid" }).success);
});
