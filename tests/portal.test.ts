// 通过真实 Fastify 路由验证管理员直发双密钥、权限期限、旧账户隔离与换机。
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { Store, secret, hash } from "../apps/relay/db";
import { createRelay } from "../apps/relay/server";
import { testAdmin } from "../apps/relay/setup";
import { Local } from "../apps/desktop/local";
import { page } from "../packages/protocol";

async function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "huapet-portal-"));
  const s = new Store(dir),
    api = createRelay(dir, 0);
  t.after(async () => {
    await api.close();
    s.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const call = async (
    path: string,
    token?: string,
    data?: object,
    status = 200,
    method?: "DELETE",
  ) => {
    const res = await api.inject({
      method: method ?? (data ? "POST" : "GET"),
      url: path,
      headers: token ? { authorization: "Bearer " + token } : {},
      payload: data,
    });
    assert.equal(res.statusCode, status, path);
    return res.json();
  };
  const password = secret();
  const ticket = secret();
  s.run("UPDATE site SET setup=?,expires=?", hash(ticket), Date.now() + 100000);
  const create = (name: string, extra = {}, status = 200) =>
    call("/portal/register", undefined, { name, password, ...extra }, status);
  const admin = async () =>
    (await create("owner", { setup: true, ticket })).token;
  const couple = async (a: string, name = "pair1") =>
    (await create(name, { ticket: (await call("/portal/ticket", a, {})).code }))
      .token;
  const key = async (c: string, slot = "a") =>
    (await call("/portal/key", c, { slot })).code;
  const connect = (code: string, status = 200) =>
    call("/v1/device/bootstrap", undefined, { code }, status);
  return {
    s,
    api,
    call,
    password,
    ticket,
    create,
    admin,
    couple,
    key,
    connect,
  };
}
test("直发两把独立密钥，自动配对、单端换机及撤销，旧账户不可接管", async (t) => {
  const { s, admin, couple, call, connect, password } = await fixture(t);
  const owner = await admin(),
    legacy = await couple(owner);
  const name = "lulu-test",
    device = { name, slot: "a", action: "issue" };
  await call("/portal/pairs", undefined, { name }, 401);
  await call("/portal/pairs", legacy, { name }, 403);
  await call("/portal/device", owner, { ...device, name: "pair1" }, 404);
  const keys = await call("/portal/pairs", owner, { name });
  assert.notEqual(keys.a, keys.b);
  assert.ok(keys.expires > Date.now() + 23 * 3600000);
  await call("/portal/pairs", owner, { name }, 409);
  await call("/portal/login", undefined, { name, password }, 401);
  assert.equal(
    s.one("SELECT count(*) n FROM codes WHERE digest IN (?,?)", keys.a, keys.b)
      ?.n,
    0,
  );
  const a = await connect(keys.a),
    b = await connect(keys.b);
  await connect(keys.a, 400);
  assert.equal((await call("/v1/sync", a.token)).peer, b.id);
  assert.equal((await call("/v1/sync", b.token)).peer, a.id);
  const home = await call("/portal/home", owner);
  const pair = home.accounts.find((x: { name: string }) => x.name === name);
  assert.ok(pair.direct && pair.linkedA && pair.linkedB);
  assert.ok(!JSON.stringify(home).includes(keys.a));
  const stale = await call("/portal/device", owner, device);
  const replacement = await call("/portal/device", owner, device);
  await connect(stale.code, 400);
  await call("/v1/sync", a.token);
  const moved = await connect(replacement.code);
  assert.equal(moved.id, a.id);
  await call("/v1/sync", a.token, undefined, 401);
  await call("/portal/device", owner, { ...device, action: "revoke" });
  await call("/v1/sync", moved.token, undefined, 401);
  await call("/v1/sync", b.token);
  await call("/portal/access", owner, { name, disabled: true });
  await call("/portal/device", owner, device, 404);
  await call("/v1/sync", b.token, undefined, 401);
  await call("/portal/settings", owner, { open: false, capacity: 2 });
  await call("/portal/pairs", owner, { name: "over-limit" }, 409);
});
test("临时管理员过期后登录与已有会话均失效，保留原管理员", async (t) => {
  const { admin, call, s } = await fixture(t);
  await assert.rejects(testAdmin(s));
  const owner = await admin();
  const { name, password } = await testAdmin(s);
  const { token } = await call("/portal/login", undefined, { name, password });
  await call("/portal/pairs", token, { name: "our-test" });
  s.run("UPDATE accounts SET admin_until=1 WHERE name=?", name);
  await call("/portal/home", token, undefined, 401);
  await call("/portal/login", undefined, { name, password }, 401);
  assert.equal((await call("/portal/home", owner)).accounts.length, 1);
});
test("站点需终端初始化，默认邀请注册，支持限额、停用和恢复", async (t) => {
  const { api, call, ticket, admin, couple, create, password } =
    await fixture(t);
  for (const path of ["/", "/panel.js", "/panel.css"]) {
    const res = await api.inject(path);
    assert.equal(res.statusCode, 200);
    assert.match(
      res.headers["content-security-policy"] as string,
      /frame-ancestors 'none'/,
    );
    assert.ok(res.body.length > 1000);
  }
  assert.deepEqual(await call("/portal/status"), {
    configured: false,
    open: false,
  });
  await create("first", {}, 403);
  await create("first", { setup: true, ticket: secret() }, 403);
  const a = await admin();
  await create("second", { setup: true, ticket }, 403);
  await create("pair1", {}, 403);
  const invite = (await call("/portal/ticket", a, {})).code;
  const c = (await create("pair1", { ticket: invite })).token;
  await create("other", { ticket: invite }, 403);
  await call("/portal/settings", c, { open: true, capacity: 2 }, 403);
  await call("/portal/settings", a, { open: true, capacity: 2 });
  assert.equal((await call("/portal/status")).open, true);
  await create("pair2");
  assert.equal((await call("/portal/status")).open, false);
  await create("pair3", {}, 409);
  await call("/portal/settings", a, { open: false, capacity: 1 }, 409);
  assert.equal((await call("/portal/home", a)).accounts.length, 2);
  await call("/portal/access", a, { name: "pair1", disabled: true });
  await call("/portal/home", c, undefined, 401);
  await call("/portal/login", undefined, { name: "pair1", password }, 401);
  await call("/portal/access", a, { name: "pair1", disabled: false });
  const login = await call("/portal/login", undefined, {
    name: "PAIR1",
    password,
  });
  assert.equal((await call("/portal/home", login.token)).admin, false);
  await call("/portal/logout", login.token, {});
  await call("/portal/home", login.token, undefined, 401);
});
test("两个密钥自动配对，收发和回礼只展示给本情侣，换机与撤销互不影响", async (t) => {
  const { call, admin, couple, key, connect, s } = await fixture(t);
  const manager = await admin(),
    c = await couple(manager),
    other = await couple(manager, "other");
  await call("/portal/key", manager, { slot: "a" }, 403);
  await call("/portal/key", c, { slot: "c" }, 400);
  const first = await key(c),
    second = await key(c);
  await connect(first, 400);
  const a = await connect(second),
    b = await connect(await key(c, "b"));
  await connect(second, 400);
  const inbox = page.parse(await call("/v1/sync", a.token));
  assert.ok(inbox.managed && inbox.actionsOnly);
  assert.equal(inbox.peer, b.id);
  const pair = inbox.pair;
  await call("/v1/pairs/" + pair, a.token, undefined, 409, "DELETE");
  const { id } = await call("/v1/visits", a.token, {
    nonce: randomUUID(),
    pair,
    kind: "flower",
  });
  await call("/v1/visits/" + id + "/reaction", b.token, {
    nonce: randomUUID(),
    pair,
    kind: "pat",
  });
  const log = await call("/portal/history", c);
  assert.equal(log.items.length, 1);
  assert.equal(log.items[0].kind, "送花花");
  assert.equal(log.items[0].answer, "摸摸头");
  assert.equal(log.items[0].sender, "A");
  assert.equal((await call("/portal/home", c)).answered, 1);
  assert.equal((await call("/portal/history", other)).items.length, 0);
  await call("/portal/history", manager, undefined, 403);
  await call("/portal/history", a.token, undefined, 401);
  const swap = await key(c);
  await call("/v1/sync", a.token);
  const replacement = await connect(swap);
  assert.equal(replacement.id, a.id);
  await call("/v1/sync", a.token, undefined, 401);
  assert.equal((await call("/v1/sync", replacement.token)).pair, pair);
  const future = await key(c);
  await call("/portal/revoke", c, { slot: "a" });
  await connect(future, 400);
  await call("/v1/sync", replacement.token, undefined, 401);
  await call("/v1/sync", b.token);
  const stale = await key(c);
  s.run("UPDATE codes SET expires=0");
  await connect(stale, 400);
  await call("/portal/access", manager, { name: "pair1", disabled: true });
  await call("/v1/sync", b.token, undefined, 401);
});
test("修改密码后应重新登录，本地移除连接保留宠物和模拟信件", async (t) => {
  const { call, admin, couple, password } = await fixture(t);
  const manager = await admin(),
    c = await couple(manager),
    next = secret();
  await call("/portal/password", c, { password, next });
  await call("/portal/home", c, undefined, 401);
  await call("/portal/login", undefined, { name: "pair1", password }, 401);
  await call("/portal/login", undefined, { name: "pair1", password: next });
  const db = new Local(":memory:");
  try {
    db.set("pet", { ...db.pet, displayName: "小花" });
    db.set("account", randomUUID());
    db.set("key", secret());
    db.set("server", "https://example.org");
    db.simulate();
    db.forget();
    assert.equal(db.mail().length, 1);
    assert.equal(db.pet.displayName, "小花");
    assert.equal(db.get("key", null), null);
    assert.equal(db.get("server", null), null);
    assert.equal(db.get("account", null), null);
  } finally {
    db.db.close();
  }
});
