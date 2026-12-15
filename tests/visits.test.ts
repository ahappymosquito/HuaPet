// 用回环中转和临时 SQLite 资料验证门牌、自动串门、升级及跨重启去重。
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { once } from "node:events";
import WS from "ws";
import { Local } from "../apps/desktop/local";
import { command } from "../apps/desktop/model";
import { Sync } from "../apps/desktop/sync";
import { Store } from "../apps/relay/db";
import { createRelay } from "../apps/relay/server";
import { hour, page } from "../packages/protocol";

async function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "huapet-door-"));
  const dir = join(root, "relay");
  const app = createRelay(dir, 0);
  const url = await app.listen({ host: "127.0.0.1", port: 0 });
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
      () => {},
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
  await a.share(pair, a.peer!);
  const schedule = {
    pair,
    version: a.shared!,
    kind: "flower",
    hours: 6,
  } as const;
  return { a, b, admin, dir, busy, pair, profile, schedule };
}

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
