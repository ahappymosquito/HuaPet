// 验证双人在线状态、消息与 Codex 提示的优先级、点击目标、个人设置、服装选择和首次接入。
import { stageNotice } from "../apps/desktop/attention";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { builtin } from "../packages/protocol";
import { outfits, wardrobe } from "../apps/desktop/artwork";
import { Local } from "../apps/desktop/local";
import { command, type Snapshot } from "../apps/desktop/model";
import { OutfitPicker } from "../apps/desktop/wardrobe";
import { HookDemo, CodexSettings } from "../apps/desktop/pairing";
import {
  Identity,
  PairPresence,
  Mailbox,
  Personalization,
  peerName,
} from "../apps/desktop/personal";

test("双人侧栏只有当前配对双方连接时一起亮起，掉线或换人时一起变灰", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const base: Snapshot = {
    pet: db.pet,
    prefs: db.prefs,
    mail: [],
    pending: 0,
    online: true,
    actionsOnly: true,
  };
  const render = (state: Partial<Snapshot>) =>
    renderToStaticMarkup(
      createElement(PairPresence, { s: { ...base, ...state }, toPair() {} }),
    );
  const waiting = render({});
  assert.equal(waiting.match(/class="pair-avatar"/g)?.length, 2);
  assert.match(waiting, /我 与 伙伴 · 待连接/);
  assert.doesNotMatch(waiting, /另一半|data-online="true"/);
  const pair = "current";
  const duet = {
    type: "state" as const,
    pair,
    mode: "motion" as const,
    leader: true,
  };
  const ready = { pair, push: true, duet };
  assert.equal(peerName({ ...base, pair }), "伙伴");
  for (const mode of ["motion", "asking", "asked", "linked"] as const) {
    const online = render({
      ...ready,
      duet: { ...duet, mode },
      profile: { name: "小明", status: "focus" },
      peerProfile: { name: "小云", status: "meeting" },
    });
    assert.match(online, /data-online="true"/);
    assert.match(online, /小明 与 小云 · 双方在线/);
    assert.equal(online.match(/class="pair-avatar"/g)?.length, 2);
  }
  for (const state of [
    { ...ready, push: false },
    { ...ready, duet: undefined },
    { ...ready, duet: { ...duet, mode: undefined } },
    { ...ready, pair: "new" },
    { ...ready, pair: undefined },
  ]) {
    const offline = render(state);
    assert.match(offline, /data-online="false"/);
    assert.doesNotMatch(offline, /双方在线/);
  }
  assert.match(render({ pair, push: true }), /伙伴离线/);
  assert.match(render({ pair, push: false }), /连接已断开/);
  assert.doesNotMatch(
    render({ peerProfile: { name: "旧伙伴", status: "unset" } }),
    /旧伙伴/,
  );
});

test("审批、提问与来信同时到达时，显示内容和点击目标一致", () => {
  const preview = { id: "letter", label: "点我查看" };
  const duet = {
    pair: "pair",
    type: "state" as const,
    mode: "asked" as const,
    leader: false,
  };
  for (const status of ["waiting", "input"] as const) {
    const codex = {
      enabled: true,
      listening: true,
      tasks: [{ status, key: 1, at: 1 }],
    };
    const shown = stageNotice(
      { preview, duet, codex, peerActivity: "drag" },
      "letter",
      1500,
    );
    assert.equal(shown?.target, "codex");
    const active = {
      preview,
      duet: { ...duet, mode: "motion" as const },
      codex: { ...codex, tasks: [] },
      peerActivity: "pat" as const,
    };
    assert.equal(stageNotice(active, "letter", 1500)?.target, "badge");
    assert.equal(
      stageNotice(active, undefined, 0)?.notice.label,
      "对方摸了摸我",
    );
    assert.equal(stageNotice(active, undefined, 0, false), undefined);
    assert.equal(
      shown?.notice.label,
      status === "waiting" ? "请确认审批" : "等你回复",
    );
    assert.equal(
      stageNotice(
        { preview, duet, codex: { ...codex, display: "off" } },
        "letter",
        1500,
      )?.target,
      "invite",
    );
    assert.equal(
      stageNotice({ preview, codex: { ...codex, tasks: [] } }, "letter", 1500)
        ?.target,
      "badge",
    );
  }
});
test("三款缩略图都能单独选中，首次演示只展示经典噜噜", (t) => {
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
  const demo = renderToStaticMarkup(
    createElement(HookDemo, { s: { ...s, intro: true }, run }),
  );
  assert.ok(demo.includes("经典噜噜演示"));
  assert.equal(demo.match(/<canvas/g)?.length, 1);
  for (const label of [
    "跳过演示",
    "处理中",
    "请确认审批",
    "等你回复",
    "有回复",
  ])
    assert.ok(demo.includes(label));
  const other = renderToStaticMarkup(
    createElement(HookDemo, { s: { ...s, pet: builtin("plum") }, run }),
  );
  assert.equal(other, "");
  assert.equal(peerName(s), "待配对");
  const settings = renderToStaticMarkup(
    createElement(Personalization, { s, run }),
  );
  assert.ok(settings.includes("个性化配置") && settings.includes("跟随屏幕"));
  assert.doesNotMatch(settings, /保存|Hook/);
  assert.ok(
    settings.includes("开机自启") && settings.includes("桌面显示私信内容"),
  );
  assert.equal(s.prefs.previewMessages, false);
  const paired = {
    ...s,
    pair: "pair",
    messages: true,
    peerProfile: { name: "小云", status: "focus" as const },
    profile: { name: "小明", status: "meeting" as const },
  };
  assert.equal(peerName(paired), "小云");
  const identity = renderToStaticMarkup(
    createElement(Identity, { s: paired, run }),
  );
  assert.ok(identity.includes("小明") && identity.includes("开会中"));
  const mail = renderToStaticMarkup(
    createElement(Mailbox, { s: paired, run, focus: 0, toPair() {} }),
  );
  for (const name of [
    "专注工作",
    "快捷回复表情",
    "给对方留一句话",
    "快捷短句",
    "永久保存",
  ])
    assert.ok(mail.includes(name));
  assert.ok(!mail.includes("保存周期"));
  assert.ok(
    !command.safeParse({ op: "preferences", patch: { mailHours: 20 } }).success,
  );
  assert.ok(
    !command.safeParse({ op: "profile", patch: { prompt: "hidden" } }).success,
  );
});
test("本机试穿保留昵称、横条、设置和配对，其他角色不能误改", (t) => {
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
