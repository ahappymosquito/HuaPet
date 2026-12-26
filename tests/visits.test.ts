// 用回环中转和独立 SQLite 验证配对资料、永久私信、双端动作、位置授权、串门装扮与合影、门牌和跨重启去重。
import {
  album,
  photograph,
  shareable,
  keepCard,
} from "../apps/desktop/postcard";
import { journey, demoOuting, visitActors } from "../apps/desktop/journey";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { once } from "node:events";
import WS from "ws";
import { Local } from "../apps/desktop/local";
import { command, type Scene } from "../apps/desktop/model";
import { Sync } from "../apps/desktop/sync";
import { Store } from "../apps/relay/db";
import { createRelay } from "../apps/relay/server";
import { builtin, hour, page, outingRequest } from "../packages/protocol";
import { hookMotion, visitMenu, VisitLab } from "../scripts/visit-lab";

async function setup(t: TestContext, share = true) {
  const clips: Record<string, Scene[]> = { a: [], b: [] };
  const root = mkdtempSync(join(tmpdir(), "huapet-door-"));
  const dir = join(root, "relay");
  let app = createRelay(dir, 0);
  let url = await app.listen({ host: "127.0.0.1", port: 0 });
  // Windows 偶尔分配到 Fetch 禁止的端口，只在命中该限制时重新分配。
  try {
    await fetch(url + "/healthz").then((r) => r.json());
  } catch (e) {
    if (!(
      e instanceof TypeError &&
      e.cause instanceof Error &&
      e.cause.message === "bad port"
    ))
      throw e;
    await app.close();
    app = createRelay(dir, 0);
    url = await app.listen({ host: "127.0.0.1", port: 0 });
  }
  const admin = new Store(dir);
  const clients: Sync[] = [];
  const busy = { value: false };
  t.after(async () => {
    for (const client of clients) {
      client.stop();
      if (client.db.db.isOpen) client.db.db.close();
    }
    admin.db.close();
    await app.close();
    rmSync(root, { recursive: true, force: true });
  });
  async function profile(name: string) {
    const db = new Local(join(root, name + ".sqlite"));
    const c = new Sync(
      db,
      () => db.get("key", ""),
      () => {},
      (scene) => clips[name].push(scene),
      () => busy.value,
    );
    clients.push(c);
    if (!c.server) {
      const { token } = await c.request(
        "device/bootstrap",
        { code: admin.issue() },
        "POST",
        url,
      );
      db.set("server", url);
      db.set("key", token);
    }
    return c;
  }
  const a = await profile("a"),
    b = await profile("b");
  await b.request("pair-invites/redeem", await a.request("pair-invites", {}));
  await Promise.all([a.sync(), b.sync()]);
  const pair = a.pair!;
  if (share) await a.share(pair, a.peer!);
  const schedule = {
    pair,
    version: a.shared!,
    kind: "flower",
    hours: 6,
  } as const;
  return { a, b, admin, dir, busy, pair, profile, schedule, clips };
}

test("双端昵称和状态、保密边界、永久私信、快捷表情与解绑", async (t) => {
  const { a, b, admin, pair } = await setup(t, false);
  assert.ok(a.state().messages);
  a.db.set("profile", { name: "小豆", status: "meeting" });
  await a.sync();
  await b.sync();
  assert.deepEqual(b.state().peerProfile, { name: "小豆", status: "meeting" });
  await assert.rejects(
    a.request("profile", {
      pair,
      name: "甲",
      status: "available",
      prompt: "private",
    }),
  );
  await assert.rejects(
    a.request("profile", {
      pair: randomUUID(),
      name: "甲",
      status: "available",
    }),
  );
  assert.throws(() => a.message(randomUUID(), "错误配对"));
  assert.throws(() => a.message(pair, "   "));
  assert.throws(() => a.message(pair, "x".repeat(121)));
  a.db.set("prefs", { mailHours: 1 });
  a.message(pair, "  午饭吃什么？  ");
  const queued = a.db.jobs()[0];
  await a.sync();
  await a.request(queued.path, queued.body);
  await assert.rejects(
    a.request(queued.path, {
      ...queued.body,
      note: { text: "另一条", hours: 1 },
    }),
  );
  await b.sync();
  assert.equal(a.db.jobs().length, 0);
  assert.equal(b.db.mail().length, 1);
  const m = b.db.mail()[0];
  assert.equal(m.text, "午饭吃什么？");
  assert.equal(m.seen, false);
  assert.ok(!("expires" in m));
  assert.throws(() => a.message(pair, "字".repeat(61)));
  b.db.put({ ...m, seen: true });
  b.message(pair, "🤗");
  await b.sync();
  await a.sync();
  assert.ok(a.db.mail().some((x) => x.incoming && x.text === "🤗"));
  b.db.set("cursor", 0);
  await b.sync();
  assert.ok(b.db.mail().find((x) => x.id === m.id)?.seen);
  admin.run("UPDATE visits SET created=?", Date.now() - 365 * 24 * hour);
  admin.run("UPDATE events SET created=?", Date.now() - 365 * 24 * hour);
  admin.collect();
  assert.equal(
    admin.one("SELECT text FROM notes WHERE visit=?", m.id)?.text,
    m.text,
  );
  b.db.set("cursor", 0);
  await b.sync();
  assert.equal(b.db.mail().length, 2);
  await a.request("pairs/" + pair, undefined, "DELETE");
  await b.sync();
  assert.equal(b.state().peerProfile, undefined);
  assert.equal(b.db.mail().length, 0);
  assert.equal(admin.one("SELECT COUNT(*) AS n FROM notes")?.n, 0);
  assert.equal(admin.one("SELECT COUNT(*) AS n FROM profiles")?.n, 0);
});
test("中转兼容和短消息补投，旧版保留期限不再清除历史", async (t) => {
  const { a, b, admin, pair } = await setup(t, false);
  a.db.set("permanentMail", false);
  assert.throws(() => a.message(pair, "等升级"), /升级中转/);
  a.db.set("messages", false);
  assert.throws(() => a.message(pair, "测试"), /升级中转/);
  await a.sync();
  const request = a.request.bind(a);
  let lost = true;
  a.request = async (...args) => {
    const result = await request(...args);
    if (lost && args[0] === "visits") {
      lost = false;
      throw Error("lost response");
    }
    return result;
  };
  a.message(pair, "喝口水");
  await a.running;
  assert.equal(a.db.jobs().length, 1);
  await a.sync();
  assert.equal(a.db.jobs().length, 0);
  assert.equal(admin.one("SELECT count(*) n FROM notes")?.n, 1);
  admin.run("UPDATE visits SET created=?", Date.now() - 2 * hour);
  await b.sync();
  assert.equal(b.db.mail().length, 1);
  b.db.set("prefs", { mailHours: 1 });
  b.db.set("prefs", { mailHours: 168 });
  assert.equal(b.db.unread()?.id, b.db.mail()[0].id);
  b.db.set("cursor", 0);
  await b.sync();
  assert.equal(b.db.mail().length, 1);
});
test("串门兼容旧邀请和离线演示，禁止携带自定义素材或名字", () => {
  const body = { pair: randomUUID(), id: randomUUID(), action: "invite" };
  assert.ok(outingRequest.safeParse(body).success);
  for (const extra of [
    { displayName: "秘密" },
    { tracks: {} },
    { outfit: "orange" },
  ]) {
    assert.ok(
      !outingRequest.safeParse({
        ...body,
        guest: { skin: "plum", skirt: "holly", ...extra },
      }).success,
    );
  }
  const pet = builtin("plum");
  const outing = demoOuting(1000, 5000);
  assert.equal(visitActors({ pet, outing }).visitor?.skin, "citrus");
  assert.equal(visitActors({ pet, outing, demo: true }).visitor, pet);
});
test("串门 · 撸妹穿冬青红裙到访，接待方看到发起时的装扮", async (t) => {
  const { a, b, pair } = await setup(t, false);
  a.db.selectPet("plum");
  a.db.setSkirt("holly");
  await b.travel({ pair, mode: "ask" });
  const id = randomUUID();
  await a.travel({ pair, id, action: "invite" });
  a.db.selectPet("citrus");
  a.db.setOutfit("melon");
  await a.travel({ pair, id, action: "invite" });
  await b.sync();
  await assert.rejects(
    b.request("outings", {
      pair,
      id,
      action: "accept",
      guest: { skin: "citrus", outfit: "berry" },
    }),
    { status: 400 },
  );
  await b.travel({ pair, id, action: "accept" });
  assert.equal(journey(b.outing).visitor, true);
  assert.deepEqual(b.outing?.current?.guest, { skin: "plum", skirt: "holly" });
  const actors = visitActors(b.state());
  assert.equal(actors.visitor?.skin, "plum");
  assert.equal(actors.visitor?.skirt, "holly");
  assert.equal(actors.pet.skin, "citrus");
  await b.travel({ pair, id, action: "gift" });
  assert.equal(visitActors(b.state()).visitor, undefined);
  assert.equal(b.outing?.current?.guest, undefined);
  assert.equal(b.outing?.current?.card, undefined);
  await b.travel({ pair, mode: "allow" });
  const next = randomUUID();
  await a.travel({ pair, id: next, action: "invite" });
  await b.sync();
  assert.equal(visitActors(b.state()).visitor?.outfit, "melon");
});

test("合影只随明确确认的花束发送，重试不换装，收藏去重，解绑清空", async (t) => {
  const { a, b, pair, admin, profile } = await setup(t, false);
  a.db.selectPet("plum");
  a.db.setSkirt("holly");
  b.db.setOutfit("melon");
  await b.travel({ pair, mode: "ask" });
  const id = randomUUID();
  await a.travel({ pair, id, action: "invite" });
  await b.sync();
  assert.throws(() => photograph(b.state(), Date.now()));
  await b.travel({ pair, id, action: "accept" });
  const photo = photograph(
    { ...b.state(), pet: b.db.localPet, closet: b.db.closet },
    Date.now(),
  );
  b.db.set("card", photo);
  assert.ok(shareable(photo, b.outing));
  assert.equal(shareable(photo, { ...b.outing!, postcards: undefined }), false);
  assert.equal(shareable({ ...photo, id: randomUUID() }, b.outing), false);
  assert.deepEqual(photo.guest, { skin: "plum", skirt: "holly" });
  assert.deepEqual(photo.host, { skin: "citrus", outfit: "melon" });
  await a.sync();
  assert.equal(album(a.db).card, undefined);
  const gift = { pair, id, action: "gift", hostLook: photo.host } as const;
  assert.equal(command.safeParse({ op: "outing", body: gift }).success, false);
  await assert.rejects(a.request("outings", gift), { status: 403 });
  await assert.rejects(
    b.request("outings", {
      ...gift,
      hostLook: { ...photo.host, image: "data" },
    }),
    { status: 400 },
  );
  await assert.rejects(b.request("outings", { ...gift, guest: photo.guest }), {
    status: 400,
  });
  await b.travel(gift);
  await b.travel({ ...gift, hostLook: { skin: "plum", skirt: "snow" } });
  await a.sync();
  assert.deepEqual(album(a.db).card?.host, photo.host);
  assert.deepEqual(album(a.db).card?.guest, photo.guest);
  assert.equal(album(a.db).album.length, 0);
  assert.throws(() => keepCard(a.db, randomUUID()));
  keepCard(a.db, id);
  keepCard(a.db, id);
  a.stop();
  a.db.db.close();
  const again = await profile("a");
  await again.sync();
  assert.equal(album(again.db).album.length, 1);
  assert.equal(admin.one("SELECT COUNT(*) n FROM outing_cards")!.n, 1);
  await b.request("pairs/" + pair, undefined, "DELETE");
  await again.sync();
  assert.equal(album(again.db).album.length, 0);
  assert.equal(album(again.db).card, undefined);
  assert.equal(admin.one("SELECT COUNT(*) n FROM outing_cards")!.n, 0);
});
test("离线演示也可合影，只存两套枚举装扮，结束后不能再拍", () => {
  const demo = {
    demo: true,
    outing: demoOuting(1000, 5000),
    pet: { ...builtin("plum"), displayName: "只在本机" },
  };
  const photo = photograph(demo, 5000);
  assert.equal(shareable(photo, demo.outing), false);
  assert.ok(!JSON.stringify(photo).includes("只在本机"));
  assert.throws(() => photograph(demo, 14000));
});
test("串门 · 邀请须接待，回礼按编号结算，重启、反向召回和解绑", async (t) => {
  const { a, b, pair, admin, profile } = await setup(t, false);
  const id = randomUUID();
  const invite = { pair, id, action: "invite" } as const;
  await assert.rejects(
    a.request("outings", { ...invite, session_id: randomUUID() }),
    { status: 400 },
  );
  await assert.rejects(a.travel(invite), { status: 403 });
  await b.travel({ pair, mode: "ask" });
  await a.travel(invite);
  await a.travel(invite);
  await b.sync();
  assert.equal(journey(a.outing).away, false);
  assert.equal(b.outing?.current?.id, id);
  assert.equal(b.outing?.current?.host, true);
  await assert.rejects(a.travel({ pair, id, action: "accept" }), {
    status: 403,
  });
  await assert.rejects(b.travel({ pair, id, action: "gift" }), { status: 409 });
  await b.travel({ pair, id, action: "accept" });
  await a.sync();
  assert.equal(journey(a.outing).away, true);
  assert.equal(journey(b.outing).visitor, true);
  a.stop();
  a.db.db.close();
  const reopened = await profile("a");
  assert.equal(journey(reopened.outing).away, true);
  for (let i = 0; i < 2; i++) await b.travel({ pair, id, action: "gift" });
  await reopened.sync();
  assert.equal(reopened.outing?.gifts, 1);
  assert.equal(journey(reopened.outing).away, false);
  assert.equal(b.outing?.gifts, 0);
  assert.equal(reopened.db.mail().length, 0);
  await reopened.travel({ pair, mode: "ask" });
  const reverse = randomUUID();
  await b.travel({ pair, id: reverse, action: "invite" });
  await reopened.travel({ pair, id: reverse, action: "accept" });
  await b.sync();
  assert.ok(journey(b.outing).away);
  await b.travel({ pair, id: reverse, action: "recall" });
  await assert.rejects(reopened.travel({ pair, id: reverse, action: "gift" }), {
    status: 409,
  });
  await b.request("pairs/" + pair, undefined, "DELETE");
  await reopened.sync();
  assert.equal(reopened.outing, undefined);
  assert.equal(
    admin.one("SELECT 1 FROM outings WHERE pair=?", pair),
    undefined,
  );
});

test("串门 · 并发冲突、婉拒、离线过期和迟到请求", async (t) => {
  const { a, b, pair, admin } = await setup(t, false);
  for (const c of [a, b]) await c.travel({ pair, mode: "ask" });
  const attempts = await Promise.allSettled(
    [a, b].map((c) => c.travel({ pair, id: randomUUID(), action: "invite" })),
  );
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  await Promise.all([a.sync(), b.sync()]);
  const host = a.outing!.current!.host ? a : b;
  await host.travel({ pair, id: host.outing!.current!.id, action: "decline" });
  const id = randomUUID();
  await a.travel({ pair, id, action: "invite" });
  await b.travel({ pair, id, action: "accept" });
  await a.sync();
  assert.ok(journey(a.outing).away);
  const until = a.outing!.current!.expires;
  t.mock.method(Date, "now", () => until + 1000);
  assert.equal(journey(a.outing).away, false);
  assert.equal(journey(b.outing).visitor, false);
  await assert.rejects(b.travel({ pair, id, action: "gift" }), { status: 409 });
  assert.equal(
    admin.one("SELECT COUNT(*) n FROM outings WHERE phase='gift'")!.n,
    0,
  );
});

test("串门 · WebSocket 唤醒双端，忙碌时暂停自动接待，关门立即送客", async (t) => {
  const { a, b, pair, busy } = await setup(t, false);
  await b.travel({ pair, mode: "allow" });
  async function waitFor(check: () => boolean) {
    for (let i = 0; i < 200 && !check(); i++) await delay(20);
    assert.ok(check());
  }
  a.connect();
  b.connect();
  await waitFor(() => a.push && b.push && !a.running && !b.running);
  const id = randomUUID();
  busy.value = true;
  await a.request("outings", { pair, id, action: "invite" });
  await waitFor(() => b.outing?.current?.phase === "pending" && !b.running);
  busy.value = false;
  await b.sync();
  await waitFor(() => journey(a.outing).away && journey(b.outing).visitor);
  await b.travel({ pair, mode: "off" });
  await waitFor(() => a.outing?.current?.phase === "ended");
  assert.equal(journey(a.outing).away, false);
  await Promise.all([a.running, b.running]);
});

test("离线串门演示有固定结束点，不产生真实礼物", () => {
  const at = (ms: number) => journey(demoOuting(1, ms + 1));
  assert.equal(at(500).away, false);
  assert.equal(at(2000).away, true);
  assert.equal(at(4000).visitor, true);
  assert.equal(demoOuting(1, 9001)?.gifts, 0);
  assert.equal(at(12000).key, "");
});

test("串门实验：菜单点击后到访，收到对应回信才带礼物回来，超时自行回家", async (t) => {
  const { a, b, pair, admin } = await setup(t, false);
  assert.equal(hookMotion("UserPromptSubmit"), "code");
  assert.equal(hookMotion("Stop"), "wave");
  assert.equal(hookMotion("Interrupt"), "idle");
  let sent = false;
  const menu = visitMenu(
    () => !sent && a.active && a.pair === pair,
    () => {
      a.queue("bell", pair);
      sent = true;
    },
  );
  assert.ok(menu.enabled);
  a.db.set("sleeping", true);
  menu.click();
  assert.equal(a.db.jobs().length, 0);
  a.db.set("sleeping", false);
  menu.click();
  menu.click();
  assert.equal(a.db.jobs().length, 1);
  const nonce = a.db.jobs()[0].body.nonce;
  const trip = new VisitLab(pair, nonce);
  await a.sync();
  assert.equal(trip.frame(0).phase, "home");
  await b.sync();
  const invite = b.db.mail()[0];
  trip.observe("host", { ...invite, automatic: true }, 500);
  assert.equal(trip.frame(500).phase, "home");
  trip.observe("host", invite, 1000);
  assert.equal(trip.frame(2000).phase, "visiting");
  b.db.put({ ...invite, seen: true });
  b.queue("thanks", pair, invite.id);
  await b.sync();
  await a.sync();
  const reply = a.db.mail()[0];
  trip.observe("guest", { ...reply, nonce: randomUUID() }, 2500);
  assert.equal(trip.frame(2500).phase, "visiting");
  trip.observe("guest", reply, 4000);
  trip.observe("guest", reply, 4500);
  assert.deepEqual(trip.frame(5000), {
    phase: "returned",
    ms: 1000,
    gift: true,
  });
  assert.equal(admin.one("SELECT count(*) n FROM receipts")?.n, 1);
  const timeout = new VisitLab(pair, nonce);
  timeout.observe("host", invite, 0);
  timeout.observe("guest", reply, 31000);
  assert.deepEqual(timeout.frame(31000), {
    phase: "returned",
    ms: 1000,
    gift: false,
  });
});

test("各端一只：无素材寄信、回礼、重拉与换装回放均只传动作", async (t) => {
  const { a, b, pair, admin, clips } = await setup(t, false);
  a.db.set("pet", builtin("fox"));
  b.db.set("pet", builtin("bun"));
  assert.ok(a.actionsOnly && b.actionsOnly);
  assert.equal(a.shared, null);
  a.queue("flower", pair);
  assert.equal(clips.a.length, 0);
  assert.equal(a.db.jobs()[0].body.version, undefined);
  await a.sync();
  const first = a.db.mail()[0];
  assert.equal(first.asset, null);
  assert.deepEqual(clips.a, [
    { motion: "flower", exchange: "out", letterId: first.id },
  ]);
  await b.sync();
  await b.sync();
  assert.deepEqual(clips.b, [
    { motion: "flower", exchange: "in", letterId: first.id },
  ]);
  assert.equal(b.db.pet.skin, "bun");
  assert.equal(b.db.mail()[0].answer, null);
  assert.equal(admin.one("SELECT count(*) AS n FROM receipts")?.n, 0);
  b.db.put({ ...b.db.mail()[0], seen: true });
  b.queue("cuddle", pair, first.id);
  b.queue("cuddle", pair, first.id);
  await b.sync();
  await a.sync();
  await a.sync();
  assert.deepEqual(clips.b[1], {
    motion: "cuddle",
    exchange: "out",
    letterId: first.id,
  });
  assert.deepEqual(clips.a[1], {
    motion: "cuddle",
    exchange: "in",
    letterId: first.id,
  });
  assert.equal(clips.a.length, 2);
  assert.equal(clips.b.length, 2);
  assert.equal(admin.one("SELECT count(*) AS n FROM receipts")?.n, 1);
  assert.equal(admin.one("SELECT count(*) AS n FROM versions")?.n, 0);
  b.db.set("pet", builtin("fox"));
  b.present(b.db.mail()[0], true);
  assert.deepEqual(clips.b[2], clips.b[0]);
  assert.equal(b.db.pet.skin, "fox");
  assert.equal(a.db.jobs().length + b.db.jobs().length, 0);
});

test("送心意先在本机播放，服务端确认后不重复播放", async (t) => {
  const { a, b, pair, clips } = await setup(t, false);
  a.queue("flower", pair, undefined, true);
  assert.deepEqual(clips.a, [
    { motion: "flower", exchange: "out", letterId: undefined },
  ]);
  await a.sync();
  assert.equal(clips.a.length, 1);
  await b.sync();
  assert.deepEqual(clips.b, [
    { motion: "flower", exchange: "in", letterId: b.db.mail()[0].id },
  ]);
});

test("纯动作自动互动仍需接收方门牌，自动确认一次，关门后停止", async (t) => {
  const { a, b, pair, clips, admin } = await setup(t, false);
  const plan = { kind: "tea", hours: 6, pair } as const;
  assert.throws(() => a.schedule(plan));
  await assert.rejects(
    a.request("visits", {
      pair,
      kind: "tea",
      nonce: randomUUID(),
      automatic: true,
    }),
    { status: 403 },
  );
  await b.request("door", { pair, hours: 6 });
  await a.sync();
  a.schedule(plan);
  a.db.schedule(plan, Date.now() - 6 * hour);
  await a.sync();
  await a.sync();
  await b.sync();
  assert.deepEqual(
    clips.a.map((s) => s.exchange),
    ["out"],
  );
  assert.deepEqual(
    clips.b.map((s) => s.exchange),
    ["in"],
  );
  assert.equal(b.db.mail()[0].automatic, true);
  assert.equal(admin.one("SELECT count(*) AS n FROM versions")?.n, 0);
  await b.request("door", { pair, hours: 0 });
  await a.sync();
  assert.equal(a.db.plan, undefined);
});
test("兼容旧版信笺只用固定内置形象，来信播放不请求对方素材", async (t) => {
  const { a, b, pair, clips } = await setup(t, false);
  a.db.set("pet", { ...builtin("bun"), displayName: "不应被上传" });
  await a.share(pair, a.peer!, true);
  const version = a.shared;
  assert.ok(version);
  const id = (
    await a.request("visits", {
      pair,
      kind: "heart",
      nonce: randomUUID(),
      version,
    })
  ).id;
  const paths: string[] = [];
  const request = b.request.bind(b);
  b.request = (...args) => {
    paths.push(args[0]);
    return request(...args);
  };
  await b.pull();
  b.present(b.db.mail()[0], true);
  assert.ok(paths.every((path) => path.startsWith("sync?")));
  assert.deepEqual(clips.b[0], {
    motion: "heart",
    letterId: id,
    exchange: "in",
  });
  const stamp = await b.guest(b.db.mail()[0]);
  assert.equal(stamp.skin, "fox");
  assert.equal(stamp.displayName, "花伴信笺");
});

test("门牌默认仅手动，自动串门需双向选择，取较长间隔并保留手动来信", async (t) => {
  const { a, b, pair, schedule } = await setup(t);
  assert.equal(a.state().door?.peerHours, 0);
  assert.throws(() => a.schedule(schedule));
  const { version, kind } = schedule;
  const msg = { pair, version, kind, automatic: true, nonce: randomUUID() };
  await assert.rejects(a.request("visits", msg), { status: 403 });
  await assert.rejects(b.request("door", { pair, hours: 1 }), { status: 400 });
  await b.request("door", { pair, hours: 12 });
  await a.sync();
  assert.equal(a.state().schedule, undefined);
  const start = Date.now();
  a.schedule(schedule);
  assert.ok(a.state().schedule!.next >= start + 12 * hour);
  await b.request("door", { pair, hours: 6 });
  await a.sync();
  assert.ok(a.state().schedule!.next >= start + 12 * hour);
  await b.request("door", { pair, hours: 12 });
  assert.equal(a.db.mail().length, 0);
  a.db.schedule(schedule, Date.now() - 12 * hour);
  const nonce = a.db.plan!.nonce;
  await Promise.all([a.sync(), a.sync()]);
  assert.equal(a.running, undefined);
  assert.notEqual(a.db.plan!.nonce, nonce);
  assert.equal(a.db.mail().length, 1);
  const [sent] = a.db.mail();
  assert.equal(sent.automatic, true);
  assert.equal(sent.kind, "flower");
  assert.equal(a.db.plan?.next, sent.created + 12 * hour);
  assert.deepEqual(await a.request("visits", { ...msg, nonce }), {
    id: sent.id,
  });
  await assert.rejects(a.request("visits", { pair, version, kind, nonce }), {
    status: 409,
  });
  await assert.rejects(a.request("visits", msg), { status: 409 });
  await a.request("visits", { pair, version, kind, nonce: randomUUID() });
  b.db.set("prefs", { ...b.db.prefs, door: false });
  await b.sync();
  assert.equal(b.db.mail().length, 2);
  assert.equal(b.db.mail().filter((m) => m.automatic).length, 1);
  assert.ok(b.db.mail().every((m) => !m.seen && !m.answer));
  await b.request("door", { pair, hours: 0 });
  await a.sync();
  assert.equal(a.db.plan, undefined);
  await b.request("door", { pair, hours: 6 });
  await a.sync();
  assert.equal(a.db.plan, undefined);
});

test("门牌变更只发同步提示，旧版同步页取消计划但保留手动分享", async (t) => {
  const { a, b, pair, schedule } = await setup(t);
  const socket = new WS(a.server.replace("http", "ws") + "/v1/stream", {
    headers: { Authorization: "Bearer " + a.db.get("key", "") },
  });
  try {
    await once(socket, "message");
    const hint = once(socket, "message");
    const { op, ...body } = command.parse({ op: "door", pair, hours: 24 });
    assert.equal(op, "door");
    await b.request("door", body);
    assert.equal((await hint)[0].toString(), "sync_needed");
    await a.sync();
    assert.equal(a.db.door?.peerHours, 24);
    a.schedule(schedule);
    const previous = await a.request("sync?after=0");
    delete previous.door;
    a.db.apply(page.parse(previous), false);
    assert.equal(a.db.plan, undefined);
    assert.equal(a.shared, schedule.version);
    assert.throws(() => a.schedule(schedule));
  } finally {
    socket.terminate();
  }
});

test("勿扰、睡眠、全屏和超时跳过本轮，关闭计划或换装后不再寄送", async (t) => {
  const { a, b, busy, pair, schedule } = await setup(t);
  await b.request("door", { pair, hours: 6 });
  await a.sync();
  for (const mode of ["dnd", "sleep", "fullscreen", "expired"]) {
    a.db.set("prefs", { ...a.db.prefs, dnd: mode === "dnd" });
    a.db.set("sleeping", mode === "sleep");
    busy.value = mode === "fullscreen";
    a.db.schedule(
      schedule,
      Date.now() - 6 * hour - (mode === "expired" ? 120000 : 0),
    );
    await a.sync();
    assert.ok(a.db.plan!.next > Date.now());
    assert.equal(a.db.mail().length, 0);
  }
  a.db.schedule(schedule, Date.now() - 6 * hour);
  a.db.schedule(null);
  await a.sync();
  assert.equal(a.db.mail().length, 0);
  a.schedule(schedule);
  a.db.setShared(null);
  assert.equal(a.db.plan, undefined);
});

test("自动来信回包丢失后跨重启对账，撤回与解除配对清理计划和门牌", async (t) => {
  const { a, b, admin, pair, profile, schedule } = await setup(t);
  await b.request("door", { pair, hours: 6 });
  await a.sync();
  a.db.schedule(schedule, Date.now() - 6 * hour);
  const { version, kind, nonce } = a.db.plan!;
  await a.request("visits", { version, kind, pair, nonce, automatic: true });
  a.stop();
  a.db.db.close();
  const reopened = await profile("a");
  assert.equal(reopened.db.plan?.nonce, nonce);
  await reopened.sync();
  assert.notEqual(reopened.db.plan!.nonce, nonce);
  assert.equal(reopened.db.mail().length, 1);
  await reopened.request(
    "pet-versions/" + version + "/share",
    undefined,
    "DELETE",
  );
  await reopened.sync();
  assert.equal(reopened.db.plan, undefined);
  assert.equal(reopened.db.door?.current, null);
  await reopened.share(pair, reopened.peer!);
  reopened.schedule({ ...schedule, version: reopened.shared! });
  await b.request("pairs/" + pair, undefined, "DELETE");
  await reopened.sync();
  assert.equal(reopened.db.plan, undefined);
  assert.equal(reopened.db.door, null);
  assert.equal(admin.one("SELECT count(*) n FROM doors")?.n, 0);
  assert.equal(admin.one("SELECT count(*) n FROM automatic")?.n, 0);
});

test("旧中转资料升级保留当前形象，未寄信超过一天仍可用，换装后回收旧版", async (t) => {
  const { a, admin, pair, dir, schedule } = await setup(t);
  admin.db.exec(
    "DROP TABLE automatic; DROP TABLE doors; PRAGMA user_version=1;",
  );
  admin.run("UPDATE versions SET created=?", Date.now() - 25 * hour);
  const upgraded = new Store(dir);
  try {
    upgraded.collect();
    await a.sync();
    assert.equal(a.db.door?.current, schedule.version);
    assert.equal(a.db.door?.hours, 0);
    await a.share(pair, a.peer!);
    upgraded.collect();
    assert.equal(
      upgraded.one("SELECT id FROM versions WHERE id=?", schedule.version),
      undefined,
    );
    assert.equal(upgraded.one("SELECT id FROM versions")?.id, a.shared);
  } finally {
    upgraded.db.close();
  }
});
test("实时动作只发给另一端，位置需接收方同意，断线或停止即撤销", async (t) => {
  const { a, b, pair } = await setup(t, false);
  const seen: unknown[] = [];
  a.onMove = (m) => seen.push(["a", m]);
  b.onMove = (m) => seen.push(["b", m]);
  async function wait(check: () => boolean) {
    for (let i = 0; i < 100 && !check(); i++) await delay(20);
    assert.ok(check());
  }
  a.connect();
  b.connect();
  await wait(() => a.duet?.mode === "motion" && b.duet?.mode === "motion");
  assert.notEqual(a.duet?.leader, b.duet?.leader);
  const place = { type: "place", x: 0.4, y: 0.75 } as const;
  const malicious = (move: unknown) =>
    a.socket!.send(JSON.stringify({ type: "move", pair, move }));
  const { together } = await import("../apps/desktop/attention");
  assert.equal(together(a.state()), true);
  malicious({ type: "drag", x: 0.4, y: 0.7 });
  a.move({ type: "drag" });
  await wait(() => b.state().peerActivity === "drag");
  assert.deepEqual(seen, [["b", { type: "drag" }]]);
  assert.equal(a.state().peerActivity, undefined);
  b.move({ type: "act", motion: "pat" });
  await wait(() => a.state().peerActivity === "pat");
  seen.splice(0);
  await delay(3700);
  assert.equal(b.state().peerActivity, undefined);
  malicious(place);
  malicious({ ...place, x: -1 });
  malicious({ type: "act", motion: "wave", prompt: "hidden" });
  const walk = { type: "walk", distance: -1.8 } as const;
  a.move(walk);
  await wait(() => seen.length > 0);
  assert.deepEqual(seen, [["b", walk]]);
  assert.equal(b.state().peerActivity, undefined);
  a.control("ask");
  await wait(() => b.duet?.mode === "asked" && a.duet?.mode === "asking");
  const old = b.duet?.request;
  a.control("accept", old);
  b.control("decline", old);
  await wait(() => b.duet?.mode === "motion");
  a.control("ask");
  await wait(() => b.duet?.mode === "asked");
  b.control("accept", old);
  b.move({ type: "act", motion: "wave" });
  await wait(() => seen.length === 2);
  assert.equal(a.duet?.mode, "asking");
  b.control("accept", b.duet?.request);
  await wait(() => b.duet?.mode === "linked" && a.duet?.mode === "linked");
  malicious({ ...place, x: 1.1 });
  a.move(place);
  await wait(() => seen.length === 3);
  assert.deepEqual(seen.at(-1), ["b", place]);
  b.control("stop");
  await wait(() => !a.duet?.request && a.duet?.mode === "motion");
  malicious(place);
  a.move(walk);
  await wait(() => seen.length === 4);
  assert.deepEqual(seen.at(-1), ["b", walk]);
  a.control("ask");
  await wait(() => b.duet?.mode === "asked");
  b.control("accept", b.duet?.request);
  await wait(() => a.duet?.mode === "linked");
  b.stop();
  await wait(() => !a.duet);
  assert.equal(together(a.state()), false);
  assert.equal(a.state().peerActivity, undefined);
});
test("私信先挥手，再按本机偏好显示短预览，已读和勿扰不泄露正文", async (t) => {
  const { a, b, pair, clips } = await setup(t, false);
  const { previewFor, messageHint } = await import("../apps/desktop/attention");
  const text = "记得喝水，今天也辛苦了，抱抱你";
  a.message(pair, text);
  await a.sync();
  await b.sync();
  const id = b.db.mail()[0].id;
  assert.deepEqual(clips.b.at(-1), { motion: "wave", mailId: id });
  assert.equal(previewFor(b.state())?.label, "有新私信，点我查看");
  b.db.set("prefs", { previewMessages: true });
  const p = previewFor(b.state());
  assert.equal(messageHint(p, id, 1099), undefined);
  assert.equal(
    messageHint(p, id, 1100)?.label,
    Array.from(text).slice(0, 12).join("") + "…",
  );
  assert.equal(messageHint(p, id, 6100), undefined);
  assert.equal(messageHint(p, "different", 1500), undefined);
  b.db.set("prefs", { previewMessages: true, dnd: true });
  assert.equal(previewFor(b.state()), undefined);
  b.db.set("prefs", { previewMessages: true });
  b.db.put({ ...b.db.mail()[0], seen: true });
  assert.equal(previewFor(b.state()), undefined);
});

test("0.3.19 中转原地升级保留私信，清理和换机重拉均可查到", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "huapet-mail-migrate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const old = new Store(dir);
  old.db.exec(
    "ALTER TABLE notes ADD COLUMN expires INTEGER NOT NULL DEFAULT 0; CREATE INDEX notes_expiry ON notes(expires); PRAGMA user_version=4;",
  );
  const pair = randomUUID(),
    id = randomUUID();
  old.run(
    "INSERT INTO visits VALUES(?,?,?,?,?,?,?,?)",
    id,
    pair,
    randomUUID(),
    randomUUID(),
    randomUUID(),
    "bell",
    null,
    1,
  );
  old.run("INSERT INTO notes VALUES(?,?,?)", id, "旧信", 100);
  old.run("INSERT INTO events(pair,visit,created) VALUES(?,?,?)", pair, id, 1);
  old.db.close();
  const current = new Store(dir);
  try {
    current.collect();
    assert.equal(
      current.one("SELECT text FROM notes WHERE visit=?", id)?.text,
      "旧信",
    );
    assert.equal(
      current.one("SELECT count(*) n FROM events WHERE pair=?", pair)?.n,
      1,
    );
    assert.equal(current.one("PRAGMA integrity_check")?.integrity_check, "ok");
  } finally {
    current.db.close();
  }
});
