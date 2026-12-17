// 验证选角舞台的默认内容、即时保存、跨角色恢复和自定义素材隔离。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Local } from "../apps/desktop/local";
import { Wardrobe } from "../apps/desktop/wardrobe";
import { command } from "../apps/desktop/model";
import { skirts, skirtNames } from "../apps/desktop/artwork";
import { builtin, pet } from "../packages/protocol";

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
  assert.match(first, /更多装扮/);
  assert.match(first, /草莓裤/);
  assert.doesNotMatch(first, /保存|橘子|雪团|PNG|Codex|试穿|帧率/);
  assert.equal(first.match(/<button/g)?.length, 5);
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
  db.selectPet("fox");
  assert.match(render(), /data-selected="fox" data-guest="true"/);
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
