// 两个独立客户端和第三个测试身份验证离线、幂等、授权、恢复以及撤回。
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import WS from "ws";
import { Store } from "../apps/relay/db";
import { snapshot } from "../apps/relay/backup";
import { createRelay } from "../apps/relay/server";
import { Sync, origin } from "../apps/desktop/sync";
import { Local } from "../apps/desktop/local";
import { builtin } from "../packages/protocol";
import sharp from "sharp";
import { importFile } from "../packages/petpack";

test("两个 profile 离线收信、事务恢复、授权下载与撤回", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "hua-"));
  const dir = join(root, "server");
  let app = createRelay(dir, 0);
  const base = await app.listen({ host: "127.0.0.1", port: 0 });
  async function healthy(url: string) {
    for (const path of ["/healthz", "/readyz"]) {
      const response = await fetch(url + path);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true });
    }
  }
  const admin = new Store(dir);
  const clients: Sync[] = [];
  t.after(async () => {
    for (const c of clients) {
      c.stop();
      c.db.db.close();
    }
    admin.db.close();
    await app.close();
    rmSync(root, { force: true, recursive: true });
  });
  const profiles = ["a", "b", "c"];
  await healthy(base);
  const play: string[] = [];
  function make(profile: string) {
    const db = new Local(join(root, profile + ".sqlite"));
    const c = new Sync(
      db,
      () => db.get("key", ""),
      () => {},
      (s) => play.push(s.motion),
    );
    clients.push(c);
    return c;
  }
  for (const profile of profiles) {
    const c = make(profile);
    const code = admin.issue();
    const r = await c.request("device/bootstrap", { code }, "POST", base);
    c.db.set("server", base);
    c.db.set("key", r.token);
    await assert.rejects(() => c.request("device/bootstrap", { code }));
  }
  const [a, b, c] = clients;
  const invite = await a.request("pair-invites", {});
  await b.request("pair-invites/redeem", invite);
  await assert.rejects(() => c.request("pair-invites/redeem", invite));
  await a.pull();
  await b.pull();
  const pair = a.pair!;
  assert.ok(pair && b.pair === pair);
  const ws = new WS(base.replace("http", "ws") + "/v1/stream", {
    headers: { Authorization: "Bearer " + b.db.get("key", "") },
  });
  const [hint] = await once(ws, "message");
  assert.equal(hint.toString(), "sync_needed");
  const image = await sharp({
    create: { width: 25, height: 24, channels: 4, background: "red" },
  })
    .png()
    .toBuffer();
  a.db.set("pet", await importFile(image, false));
  await a.share(pair, a.peer!);
  const id = a.shared!;
  const path = "pet-versions/" + id + "/assets/pack";
  await assert.rejects(() => c.request(path));
  const msg = { pair, nonce: randomUUID(), kind: "heart", version: id };
  a.db.enqueue({ path: "visits", body: msg });
  const notified = once(ws, "message");
  const first = await a.request("visits", msg);
  await notified;
  ws.close();
  assert.deepEqual(await a.request("visits", msg), first);
  await assert.rejects(() => a.request("visits", { ...msg, kind: "tea" }));
  await a.sync();
  assert.equal(a.db.jobs().length, 0);
  assert.equal(a.db.mail().length, 1);
  a.db.set("pet", builtin("bun"));
  await snapshot(dir, join(root, "recovered"));
  await app.close();
  app = createRelay(join(root, "recovered"), 0);
  const restored = await app.listen({ host: "127.0.0.1", port: 0 });
  await healthy(restored);
  for (const client of clients) client.db.set("server", restored);
  b.db.set("prefs", { ...b.db.prefs, dnd: true });
  await b.pull();
  await b.pull();
  assert.deepEqual(play, ["heart"]);
  const [m] = b.db.mail();
  assert.equal(m.id, first.id);
  assert.equal(m.seen, false);
  assert.equal((await b.guest(m)).skin, "custom");
  const response = { pair, kind: "pat", nonce: randomUUID() };
  const route = "visits/" + m.id + "/reaction";
  await assert.rejects(() => c.request(route, response));
  await assert.rejects(() => a.request(route, response));
  await b.request(route, response);
  await b.request(route, response);
  await assert.rejects(() =>
    b.request(route, { ...response, nonce: randomUUID() }),
  );
  await a.pull();
  await a.pull();
  assert.equal(a.db.mail()[0].answer, "pat");
  assert.deepEqual(play, ["heart", "pat"]);
  const reopened = make("b");
  await reopened.pull();
  assert.equal(reopened.db.mail().length, 1);
  await a.request("pet-versions/" + id + "/share", undefined, "DELETE");
  await b.pull();
  assert.equal(b.db.cached(id), undefined);
  assert.equal(b.db.mail()[0].asset, null);
  await assert.rejects(() => b.request(path));
  await b.share(pair, b.peer!);
  const sentVersion = b.shared!;
  await b.request("visits", {
    pair,
    kind: "tea",
    version: b.shared,
    nonce: randomUUID(),
  });
  await a.pull();
  assert.equal(a.db.mail().length, 2);
  await a.request("pairs/" + pair, undefined, "DELETE");
  await b.pull();
  assert.equal(b.db.mail().length, 0);
  assert.equal(b.pair, null);
  await assert.rejects(() =>
    a.request("pet-versions/" + sentVersion + "/assets/pack"),
  );
  await assert.rejects(() => b.request("visits", msg));
});
test("本地模式不请求网络，模拟信件可读，生产端点必须使用 TLS", async () => {
  const db = new Local(":memory:");
  const sync = new Sync(
    db,
    () => {
      throw Error();
    },
    () => {},
    () => {},
  );
  await sync.sync();
  assert.equal(sync.online, false);
  assert.throws(() => origin("http://example.org"));
  assert.throws(() => origin("https://user@example.org"));
  assert.equal(
    origin("https://pet.tingle272.xyz/"),
    "https://pet.tingle272.xyz",
  );
  db.simulate();
  assert.ok(db.mail()[0].mock);
  db.db.close();
});
