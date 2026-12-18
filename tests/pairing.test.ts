// 验证双人状态、互动与信箱、配对流程、消息与 Codex 提示、点击目标、个人设置、服装选择和首次接入。
import { Inbox, filterMail } from "../apps/desktop/inbox";
import { InteractionPage } from "../apps/desktop/interaction";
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
  Mailbox,
  Personalization,
  peerName,
} from "../apps/desktop/personal";

import { Pair } from "../apps/desktop/friends";
import { PairPresence } from "../apps/desktop/teammates";

test("互动页区分邀请和接待，信箱按类型和未读筛选，未读正文需点开", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const letter = {
    kind: "bell",
    id: "a",
    pair: "pair",
    nonce: "n",
    created: Date.now(),
    incoming: true,
    seen: false,
    text: "下班记得买草莓",
    answer: null,
    asset: null,
  } as const;
  const s: Snapshot = {
    pet: db.localPet,
    prefs: db.prefs,
    mail: [
      letter,
      { ...letter, id: "b", text: undefined, seen: true, kind: "flower" },
    ],
    pending: 0,
    online: true,
    actionsOnly: true,
    pair: "pair",
    peer: "p",
    messages: true,
    outing: {
      mode: "ask",
      peerMode: "ask",
      now: Date.now(),
      gifts: 0,
      guestLooks: true,
    },
  };
  const run = async () => ({ state: s });
  const render = () =>
    renderToStaticMarkup(createElement(InteractionPage, { s, run, page() {} }));
  assert.match(render(), /去好友家串门.*预览送出.*预览接收.*送心意.*回礼预览/);
  s.outing!.current = {
    id: "v",
    phase: "pending",
    host: true,
    guest: { skin: "plum", skirt: "holly" },
    expires: Date.now() + 30000,
  };
  assert.match(render(), /好友想来串门.*撸妹.*请进.*婉拒/);
  s.pet = builtin("plum");
  assert.match(
    renderToStaticMarkup(createElement(PairPresence, { s, toPair() {} })),
    /data-skin="plum".*data-skin="plum"/,
  );
  const box = (opened: string) =>
    renderToStaticMarkup(
      createElement(Inbox, {
        s,
        run,
        focus: 0,
        opened,
        open() {},
        compose() {},
        toPair() {},
        clearScene() {},
      }),
    );
  const closed = box("");
  assert.match(closed, /全部.*未读.*留言.*心意.*今天.*新留言/);
  assert.ok(!closed.includes(letter.text));
  assert.ok(box("a").includes(letter.text));
  assert.deepEqual(filterMail(s.mail, "留言", ""), [letter]);
  assert.deepEqual(filterMail(s.mail, "心意", ""), [s.mail[1]]);
  assert.deepEqual(filterMail(s.mail, "未读", ""), [letter]);
  s.mail[0].seen = true;
  assert.deepEqual(filterMail(s.mail, "未读", "a"), [letter]);
  assert.deepEqual(filterMail(s.mail, "未读", ""), []);
});
test("自己始终在线，只有当前伙伴的实时连接能让石像亮起", (t) => {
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
  assert.match(waiting, /data-player="me" data-active="true"/);
  assert.match(waiting, /data-player="partner" data-active="false"/);
  assert.match(
    waiting,
    /data-skin="citrus".*噜噜.*data-skin="plum".*撸妹.*待连接/,
  );
  assert.equal(waiting.match(/class="portrait"/g)?.length, 2);
  db.savePet({ ...db.localPet, displayName: "大橘" });
  db.selectPet("plum");
  db.savePet({ ...db.localPet, displayName: "小花" });
  const swapped = render({ pet: db.localPet, closet: db.closet });
  assert.match(
    swapped,
    /data-active="true"[^>]+data-skin="plum".*小花.*data-active="false"[^>]+data-skin="citrus".*大橘/,
  );
  db.selectPet("citrus");
  assert.match(render({ pet: db.localPet, closet: db.closet }), /大橘.*小花/);
  assert.doesNotMatch(waiting, /另一半|lucide-heart/);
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
    assert.match(online, /小明.*小云/);
    assert.match(online, /team-pass/);
    assert.equal(
      online.match(/data-player="\w+" data-active="true"/g)?.length,
      2,
    );
  }
  assert.doesNotMatch(
    render({ ...ready, prefs: { ...base.prefs, reduced: true } }),
    /team-pass/,
  );
  for (const state of [
    { ...ready, push: false },
    { ...ready, duet: undefined },
    { ...ready, duet: { ...duet, mode: undefined } },
    { ...ready, pair: "new" },
    { ...ready, pair: undefined },
  ]) {
    const offline = render(state);
    assert.doesNotMatch(offline, /team-pass/);
    assert.match(offline, /data-player="me" data-active="true"/);
    assert.match(offline, /data-player="partner" data-active="false"/);
  }
  assert.match(render({ pair, push: true }), /离线/);
  assert.match(render({ pair, push: false, online: false }), /待确认/);
  assert.doesNotMatch(
    render({ peerProfile: { name: "旧伙伴", status: "unset" } }),
    /旧伙伴/,
  );
});

test("配对页按设备、邀请和在线状态选择下一步，位置授权只对当前伙伴可用", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const base: Snapshot = {
    pet: db.pet,
    prefs: db.prefs,
    mail: [],
    pending: 0,
    online: false,
    actionsOnly: true,
  };
  const render = (state: Partial<Snapshot>) =>
    renderToStaticMarkup(
      createElement(Pair, {
        s: { ...base, ...state },
        run: async () => assert.fail("渲染时不得发出配对命令"),
        page() {},
      }),
    );
  const fresh = render({});
  assert.match(fresh, /中转地址.*我的连接密钥.*type="password".*连接设备/);
  assert.doesNotMatch(fresh, /邀请码|设备与连接管理/);
  const account = { account: "local" };
  assert.match(render(account), /正在确认配对/);
  const synced = { ...account, lastSync: 1, online: true };
  assert.match(render(synced), /我来邀请.*我有邀请码.*生成邀请码/);
  assert.doesNotMatch(render({ ...synced, managed: true }), /生成邀请码/);
  const paired = {
    ...synced,
    pair: "current",
    peer: "remote",
    messages: true,
    push: true,
  };
  const waiting = render(paired);
  assert.match(waiting, /伙伴离线.*给伙伴留言/);
  assert.match(
    waiting,
    /<details class="fold team-devices"><summary>.*本机编号.*伙伴编号.*移除本机连接.*解除配对/,
  );
  assert.doesNotMatch(waiting, /连接密钥|生成邀请码|同步桌宠位置/);
  const duet = {
    type: "state" as const,
    pair: paired.pair,
    leader: false,
    mode: "asked" as const,
  };
  for (const state of [
    { ...paired, duet, push: false },
    { ...paired, duet, pair: "new" },
  ]) {
    assert.doesNotMatch(render(state), /同意|拒绝|去互动/);
  }
  assert.match(render({ ...paired, push: false }), /正在重新连接/);
  for (const [mode, label] of [
    ["motion", "邀请同步"],
    ["asked", "拒绝.*同意"],
    ["asking", "取消邀请"],
    ["linked", "停止同步"],
  ] as const) {
    const html = render({
      ...paired,
      managed: true,
      duet: { ...duet, mode },
      outing: { mode: "ask", peerMode: "off", now: 1, gifts: 0 },
      door: { hours: 12, peerHours: 0, current: null, lastAuto: null },
    });
    assert.match(
      html,
      new RegExp("双方在线.*去互动.*" + label + ".*伙伴来串门.*自动来信"),
    );
    assert.doesNotMatch(html, /解除配对|给伙伴留言/);
  }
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
test("三款缩略图都能单独选中，Codex 演示随当前角色切换且可重播", (t) => {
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
  assert.match(demo, /噜噜的任务演示.*跳过演示.*处理中/);
  assert.equal(demo.match(/<canvas/g)?.length, 1);
  const other = renderToStaticMarkup(
    createElement(HookDemo, { s: { ...s, pet: builtin("plum") }, run }),
  );
  assert.match(other, /撸妹的任务演示.*预览任务提醒/);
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
test("未安装时提示两个范围和审核步骤，监听后可自检，显示真实事件时间", (t) => {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const s: Snapshot = {
    pet: db.localPet,
    prefs: db.prefs,
    online: false,
    actionsOnly: true,
    mail: [],
    pending: 0,
  };
  const run = async () => assert.fail("查看指引不应修改 Hook");
  const render = (
    installed?: string,
    runtime: "node" | "exe" = "node",
    overrides: Partial<NonNullable<Snapshot["codex"]>> = {},
  ) =>
    renderToStaticMarkup(
      createElement(CodexSettings, {
        s,
        state: {
          enabled: !!installed,
          listening: !!installed,
          installed,
          runtime,
          tasks: [],
          last: installed ? 1 : undefined,
          ...overrides,
        },
        run,
      }),
    );
  const initial = render();
  for (const label of [
    "仅接入指定项目",
    "一键接入 Codex",
    "/hooks",
    "连接本机 Codex",
  ])
    assert.ok(initial.includes(label));
  assert.doesNotMatch(initial, /本机自检|移除花伴 Hook|暂停联动/);
  const pending = render("project", "node", { last: undefined });
  assert.match(pending, /等待首次任务.*hook-help" open=""/);
  assert.match(
    render("project", "node", { enabled: false, listening: false }),
    /联动已暂停.*恢复联动/,
  );
  assert.match(
    render("project", "node", { listening: false }),
    /本机通道未连接.*重新接入并自检/,
  );
  assert.match(
    render("project", "node", {
      tasks: [{ status: "waiting", key: 2, at: 99 }],
    }),
    /本机任务.*任务 2 · 请确认审批.*忽略本轮/,
  );
  const replies = render("project", "node", {
    tasks: [{ status: "reply", key: 1, at: 99 }],
    recentReplies: [{ status: "reply", key: 2, at: 1 }],
  });
  assert.match(
    replies,
    /本机任务.*任务 1 · 有回复.*收起提醒.*最近回复.*任务 2.*移出列表/,
  );
  assert.doesNotMatch(replies, /任务 2 · 有回复/);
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
