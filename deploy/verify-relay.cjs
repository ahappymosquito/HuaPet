// 只读检查中转，或在临时目录演练管理员直发双密钥、旧版配对、双向寄信及备份。
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { randomBytes, randomUUID } = require("node:crypto");
const { once } = require("node:events");
const fs = require("node:fs");
const { join, resolve } = require("node:path");
const { tmpdir } = require("node:os");
const { setTimeout: delay } = require("node:timers/promises");
const { createRequire } = require("node:module");
const { createServer } = require("node:net");
const base = resolve(process.argv[3] || join(__dirname, ".."));
const option = process.argv[2] || "http://127.0.0.1:17861";
let endpoint;
async function call(path, token, data) {
  const r = await fetch(endpoint + path, {
    method: data ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!r.ok) throw Error(path + " HTTP " + r.status);
  return r.json();
}
async function status() {
  for (const path of ["/healthz", "/readyz"])
    assert.equal((await call(path)).ok, true, path);
  const state = await call("/portal/status");
  assert.equal(typeof state.configured, "boolean");
  assert.equal(typeof state.open, "boolean");
  console.log(
    "OK healthz + readyz | administrator configured:",
    state.configured,
    "| public registration available:",
    state.open,
  );
  return state;
}
async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  server.close();
  await once(server, "close");
  return port;
}
async function rehearse() {
  const entry = join(base, "dist/relay/start.cjs");
  const WS = createRequire(entry)("ws");
  const dir = fs.mkdtempSync(join(tmpdir(), "huapet-check-"));
  const sockets = [];
  const port = await freePort();
  const env = { ...process.env, HUAPET_DATA: dir, PORT: String(port) };
  const cli = (file) =>
    execFileSync(process.execPath, [join(base, "dist/relay", file + ".cjs")], {
      cwd: base,
      env,
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 20000,
    });
  let child;
  try {
    const ticket = cli("setup").trim().split(" ").at(-1);
    assert.equal(ticket.length, 43);
    child = spawn(process.execPath, [entry], {
      cwd: base,
      env,
      windowsHide: true,
      stdio: "ignore",
    });
    endpoint = "http://127.0.0.1:" + port;
    for (let i = 0; i < 60; i++) {
      if (child.exitCode !== null)
        throw Error("Temporary relay stopped unexpectedly");
      try {
        await call("/readyz");
        break;
      } catch {
        await delay(150);
      }
    }
    assert.deepEqual(await status(), { configured: false, open: false });
    const register = (name, ticket, setup = false) =>
      call("/portal/register", null, {
        name,
        password: randomBytes(24).toString("hex"),
        ticket,
        setup,
      });
    const owner = await register("test-admin", ticket, true);
    const keys = await call("/portal/pairs", owner.token, { name: "direct" });
    assert.ok(keys.a && keys.b && keys.a !== keys.b);
    const connect = (code) => call("/v1/device/bootstrap", null, { code });
    const left = await connect(keys.a);
    const right = await connect(keys.b);
    assert.ok((await call("/v1/sync", left.token)).peer === right.id);
    assert.ok((await call("/v1/sync", right.token)).peer === left.id);
    console.log("OK administrator-issued A/B keys + mutual sync");
    const invite = await call("/portal/ticket", owner.token, {});
    const c = await register("test-couple", invite.code);
    const message = (ws) =>
      once(ws, "message", { signal: AbortSignal.timeout(7000) }).then(([v]) =>
        assert.equal(v.toString(), "sync_needed"),
      );
    async function device(slot) {
      const key = await call("/portal/key", c.token, { slot });
      const d = await call("/v1/device/bootstrap", null, key);
      const ws = new WS(endpoint.replace("http:", "ws:") + "/v1/stream", {
        headers: { Authorization: "Bearer " + d.token },
      });
      sockets.push(ws);
      await message(ws);
      return { ...d, ws };
    }
    const a = await device("a"),
      b = await device("b");
    const home = await call("/v1/sync", a.token);
    assert.equal(home.peer, b.id);
    assert.ok(home.managed);
    const pair = home.pair;
    console.log("OK setup + invitation + A/B automatic pairing");
    const [, letter] = await Promise.all([
      message(b.ws),
      call("/v1/visits", a.token, {
        pair,
        nonce: randomUUID(),
        kind: "flower",
      }),
    ]);
    assert.equal((await call("/v1/sync", b.token)).letters[0].kind, "flower");
    await Promise.all([
      message(a.ws),
      call("/v1/visits/" + letter.id + "/reaction", b.token, {
        pair,
        nonce: randomUUID(),
        kind: "pat",
      }),
    ]);
    const history = await call("/portal/history", c.token);
    assert.equal(history.items.length, 1);
    assert.equal(history.items[0].sender, "A");
    assert.equal(history.items[0].answer, "摸摸头");
    console.log("OK two WebSocket notifications + flower + reply + history");
    cli("backup");
    const root = join(dir, "backups");
    const snapshot = fs.readdirSync(root).find((name) => /^\d{13}$/.test(name));
    assert.ok(snapshot);
    const db = new (require("node:sqlite").DatabaseSync)(
      join(root, snapshot, "relay.sqlite"),
      { readOnly: true },
    );
    try {
      assert.equal(
        db.prepare("PRAGMA integrity_check").get().integrity_check,
        "ok",
      );
      assert.equal(db.prepare("SELECT COUNT(*) n FROM receipts").get().n, 1);
    } finally {
      db.close();
    }
    console.log("OK isolated backup + integrity");
  } finally {
    sockets.forEach((ws) => ws.terminate());
    if (child && child.exitCode === null && child.signalCode === null) {
      const closed = once(child, "close");
      child.kill();
      await closed;
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
async function main() {
  if (option === "--rehearse") return rehearse();
  const url = new URL(option);
  if (
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && url.hostname === "127.0.0.1")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error("Use an HTTPS origin or http://127.0.0.1:17861");
  endpoint = url.origin;
  await status();
}
main().catch((e) => {
  console.error("Check failed:", e.message);
  process.exitCode = 1;
});
