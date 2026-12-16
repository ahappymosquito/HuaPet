// 用 React 静态渲染和内存数据库验证试穿、任务提示、接入范围和自检入口。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { builtin } from "../packages/protocol";
import { outfits, wardrobe } from "../apps/desktop/artwork";
import { Local } from "../apps/desktop/local";
import { command, type Snapshot } from "../apps/desktop/model";
import { HookDemo, CodexSettings, OutfitPicker } from "../apps/desktop/pairing";

test("三款缩略图都能单独选中，配对页默认显示已保存的内裤", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const s: Snapshot = {
    pet: { ...db.pet, outfit: "melon" },
    prefs: db.prefs,
    mail: [],
    pending: 0,
    online: false,
    actionsOnly: true,
  };
  const run = async () => assert.fail("预览不应发送命令");
  for (const value of outfits) {
    const html = renderToStaticMarkup(
      createElement(OutfitPicker, { value, choose() {} }),
    );
    assert.equal(html.match(/aria-pressed="true"/g)?.length, 1);
    assert.ok(
      html.includes(
        `aria-label="${wardrobe[value].title}" aria-pressed="true"`,
      ),
    );
    assert.equal(html.match(/<canvas/g)?.length, 3);
  }
  const demo = renderToStaticMarkup(createElement(HookDemo, { s, run }));
  assert.ok(demo.includes('aria-label="西瓜裤" aria-pressed="true"'));
  assert.equal(demo.match(/<canvas/g)?.length, 4);
  for (const label of [
    "演示 Hook",
    "处理中",
    "请确认审批",
    "等你回复",
    "有回复",
  ])
    assert.ok(demo.includes(label));
  const other = renderToStaticMarkup(
    createElement(HookDemo, { s: { ...s, pet: builtin("plum") }, run }),
  );
  assert.ok(other.includes("仅试穿"));
  assert.ok(!other.includes('class="apply-outfit"'));
});
test("配对页只更新本机内裤，保留昵称、横条、偏好和配对，其他角色不能误改", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const art = { bindings: { wave: { image: "custom", frames: 3, fps: 8 } } };
  db.set("artwork", art);
  db.set("pet", { ...db.pet, displayName: "小橘" });
  db.set("prefs", { reduced: true });
  db.set("pair", "paired");
  db.set("shared", "shared");
  for (const outfit of outfits) {
    assert.ok(command.safeParse({ op: "outfit", outfit }).success);
    db.setOutfit(outfit);
    assert.deepEqual(db.get("artwork", null), { ...art, outfit });
    assert.equal(db.pet.displayName, "小橘");
    assert.ok(db.prefs.reduced);
    assert.equal(db.get("pair", ""), "paired");
    assert.equal(db.get("shared", ""), "shared");
  }
  assert.ok(!command.safeParse({ op: "outfit", outfit: "unknown" }).success);
  db.set("pet", builtin("plum"));
  assert.throws(() => db.setOutfit("berry"), /选用噜噜/);
  assert.deepEqual(db.get("artwork", null), { ...art, outfit: "melon" });
});
test("未安装时提示两个范围和审核步骤，监听后可自检，显示真实事件时间", () => {
  const run = async () => assert.fail("查看指引不应修改 Hook");
  const render = (installed?: string, runtime: "node" | "exe" = "node") =>
    renderToStaticMarkup(
      createElement(CodexSettings, {
        state: {
          enabled: !!installed,
          listening: !!installed,
          installed,
          runtime,
          tasks: [],
          last: installed ? 1 : undefined,
        },
        run,
      }),
    );
  const initial = render();
  for (const label of [
    "仅接入指定项目",
    "一键接入 Codex",
    "/hooks",
    "尚未收到真实事件",
  ])
    assert.ok(initial.includes(label));
  assert.match(initial, /<button disabled="">本机自检/);
  const live = render("project/.codex/hooks.json");
  for (const label of ["简短状态", "仅数量", "关闭提示", "打开 Codex"])
    assert.ok(live.includes(label));
  assert.ok(!live.includes("新建 Codex"));
  assert.ok(
    command.safeParse({ op: "codexDisplay", display: "count" }).success,
  );
  assert.ok(
    !command.safeParse({ op: "codexDisplay", display: "chat" }).success,
  );
  assert.match(live, /<button>本机自检/);
  assert.ok(live.includes("最近收到事件") && live.includes("移除花伴 Hook"));
  assert.ok(
    live.includes("复用本机 Node.js") && live.includes("重新接入并自检"),
  );
  assert.ok(!live.includes("仅接入指定项目"));
  const fallback = render("project/.codex/hooks.json", "exe");
  assert.ok(fallback.includes("HuaPetHook.exe") && !fallback.includes(".cjs"));
});
