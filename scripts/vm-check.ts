// 双进程回环与 VMware 验收。A 提供临时中转，双方用真实同步模块收发动作并双向串门。
import { randomUUID } from "node:crypto";
import { TaskBoard } from "../apps/desktop/tasks";
import { journey } from "../apps/desktop/journey";
import { createRelay } from "../apps/relay/server";
import { Store, hash, secret } from "../apps/relay/db";
import { Local } from "../apps/desktop/local";
import { Sync } from "../apps/desktop/sync";
import { builtin } from "../packages/protocol";
import { once } from "node:events";
import { connect } from "node:net";
import { createServer } from "node:tls";
import { networkInterfaces, tmpdir, release } from "node:os";
import { join } from "node:path";
import {
  readFileSync,
  writeFileSync,
  appendFileSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const side = process.argv[2];
if (side !== "A" && side !== "B") throw Error("Specify A or B");
const local = process.argv[3] === "--loopback";
const a = side === "A";
const ipA = local ? "127.0.0.1" : "192.168.65.128",
  ipB = local ? "127.0.0.1" : "192.168.65.129";
const port = 18443;
const url = "https://" + ipA + ":" + port;
const file = side + "-result.txt";
writeFileSync(
  file,
  "HuaPet " +
    (local ? "LOOPBACK" : "VMWARE") +
    " " +
    side +
    " | " +
    new Date().toISOString() +
    " | OS " +
    release() +
    "\n",
);
function log(line: string) {
  console.log(line);
  appendFileSync(file, line + "\n");
}
let stage = "IP";
async function until(title: string, condition: () => unknown, ms = 35000) {
  stage = title;
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw Error("timeout");
    await delay(100);
  }
}
async function main() {
  const addr = a ? ipA : ipB;
  if (
    !Object.values(networkInterfaces())
      .flat()
      .some((x) => x?.address === addr)
  )
    throw Error("wrong VM address");
  log("Test address: " + addr);
  const db = new Local(":memory:");
  db.set("pet", builtin(a ? "citrus" : "plum"));
  const scenes: string[] = [];
  const client = new Sync(
    db,
    () => db.get("key", ""),
    () => {},
    (scene) => {
      const stamp = scene.exchange + " " + scene.motion;
      scenes.push(stamp);
      log("ACTION " + stamp);
    },
  );
  let api: ReturnType<typeof createRelay> | undefined;
  let listener: ReturnType<typeof createServer> | undefined,
    dir: string | undefined;
  const open = new Set<import("node:tls").TLSSocket>();
  const packageId = readFileSync("test-id", "utf8").trim();
  let group = "",
    couple = "",
    code = "";
  async function portal(path: string, token?: string, data?: object) {
    const r = await api!.inject({
      url: "/portal/" + path,
      method: data ? "POST" : "GET",
      payload: data,
      headers: token ? { authorization: "Bearer " + token } : {},
    });
    if (r.statusCode !== 200) throw Error("portal");
    return r.json();
  }
  try {
    if (a) {
      stage = "bootstrap temporary site";
      dir = mkdtempSync(join(tmpdir(), "huapet-vm-"));
      const store = new Store(dir);
      const setup = secret();
      store.run(
        "UPDATE site SET setup=?,expires=?",
        hash(setup),
        Date.now() + 120000,
      );
      store.db.close();
      api = createRelay(dir, 0);
      let bKey = "";
      api.post("/join-b", async (req, res) => {
        if ((req.body as any)?.ticket !== packageId || !bKey)
          return res.code(403).send();
        return { code: bKey };
      });
      const localUrl = await api.listen({ host: "127.0.0.1", port: 0 });
      const owner = await portal("register", undefined, {
        name: "demo-admin",
        password: secret(),
        ticket: setup,
        setup: true,
      });
      const t = await portal("ticket", owner.token, {});
      couple = (
        await portal("register", undefined, {
          name: "demo-pair",
          password: secret(),
          ticket: t.code,
        })
      ).token;
      code = (await portal("key", couple, { slot: "a" })).code;
      bKey = (await portal("key", couple, { slot: "b" })).code;
      stage = "listen A";
      listener = createServer(
        { key: readFileSync("test.key"), cert: readFileSync("test.crt") },
        (socket) => {
          if (![ipA, ipB].includes(socket.remoteAddress || "")) {
            socket.destroy();
            return;
          }
          const upstream = connect(Number(new URL(localUrl).port), "127.0.0.1");
          open.add(socket);
          const stop = () => {
            open.delete(socket);
            socket.destroy();
            upstream.destroy();
          };
          socket.on("error", stop);
          upstream.on("error", stop);
          socket.on("close", stop);
          upstream.on("close", stop);
          socket.pipe(upstream).pipe(socket);
        },
      );
      listener.listen(port, ipA);
      await once(listener, "listening");
    } else {
      stage = "connect to A HTTPS";
      const reply = await fetch(url + "/join-b", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket: packageId }),
        signal: AbortSignal.timeout(12000),
      });
      if (reply.status !== 200) throw Error("wrong package");
      code = (await reply.json()).code;
    }
    stage = "device enrollment";
    await client.enroll(url, code, (v) => v);
    let messages = 0;
    client.socket!.on("message", () => messages++);
    await until(
      "WSS connection",
      () => client.online && client.pair && messages > 0,
    );
    group = client.pair!;
    assert(client.state().managed);
    log("WSS connected | run " + hash(group).slice(0, 12));
    const waitFor = async (kind: string, ms = 30000) => {
      await until(kind, () => scenes.includes(kind), ms);
      await client.running;
    };
    if (a) {
      log("READY - Run B.cmd on the second VM within 10 minutes.");
      await waitFor("in star", 600000);
      client.queue(
        "pat",
        group,
        db.mail().find((x) => x.incoming && x.kind === "star")!.id,
      );
      await waitFor("out pat");
      await delay(1300);
      client.queue("flower", group);
      await waitFor("out flower");
      await waitFor("in cuddle");
      await delay(800);
      const rows = (await portal("history", couple)).items;
      assert.equal(rows.length, 2);
      assert(rows.some((m: any) => m.sender === "B" && m.answer === "摸摸头"));
      assert(rows.some((m: any) => m.sender === "A" && m.answer === "抱回去"));
      log("Portal verified: 2 wishes and 2 replies");
    } else {
      client.queue("star", group);
      await waitFor("out star");
      await waitFor("in pat");
      await waitFor("in flower");
      client.queue(
        "cuddle",
        group,
        db.mail().find((x) => x.incoming && x.kind === "flower")!.id,
      );
      await waitFor("out cuddle");
    }
    // 用接待设置作双端屏障。只有访客同步到离家状态，接待端才会送花。
    const tasks = new TaskBoard();
    if (a)
      for (const i of [1, 2, 3])
        tasks.receive({
          event: "UserPromptSubmit",
          session: randomUUID(),
          turn: "turn",
          at: Date.now(),
          reply: false,
        });
    const setMode = (mode: "off" | "ask" | "allow") =>
      client.travel({ pair: group, mode });
    const peerMode = (mode: string) =>
      until("peer " + mode, () => client.outing?.peerMode === mode);
    const visit = async () => {
      await peerMode("ask");
      const id = randomUUID();
      await client.travel({ pair: group, id, action: "invite" });
      await until("away", () => journey(client.outing).away);
      assert.equal(client.outing?.current?.id, id);
      await setMode("allow");
      await until("home", () => client.outing?.gifts === 1);
      assert.equal(client.outing?.current?.id, id);
      assert(!journey(client.outing).away);
      log("HOME | outing " + hash(id).slice(0, 12) + " | 1 gift");
    };
    const host = async () => {
      await setMode("ask");
      await until("guest", () => client.outing?.current?.phase === "pending");
      const id = client.outing!.current!.id;
      await client.travel({ pair: group, id, action: "accept" });
      assert(journey(client.outing).visitor);
      await peerMode("allow");
      await client.travel({ pair: group, id, action: "gift" });
      await client.travel({ pair: group, id, action: "gift" });
      log("HOST | outing " + hash(id).slice(0, 12) + " | gift retried");
    };
    if (a) {
      await visit();
      await host();
      await peerMode("off");
      await delay(800);
    } else {
      await host();
      await visit();
      await setMode("off");
    }
    assert.equal(tasks.list().length, a ? 3 : 0);
    assert.equal(client.outing?.gifts, 1);
    assert(
      !JSON.stringify(await client.request("sync?after=0")).includes("codex"),
    );
    stage = "duplicate check";
    await client.sync();
    await client.running;
    assert.equal(scenes.length, 4);
    assert.equal(messages >= 3, true);
    assert.equal(db.pet.skin, a ? "citrus" : "plum");
    log(
      "PASS " +
        side +
        " | WSS messages=" +
        messages +
        " | 4 actions | resync clean",
    );
  } finally {
    client.stop();
    await client.running;
    db.db.close();
    listener?.close();
    for (const socket of open) socket.destroy();
    await api?.close();
    if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
main().catch((e) => {
  log(
    "FAIL " +
      stage +
      " | " +
      (e?.cause?.code || e?.code || "check setup and retry"),
  );
  process.exitCode = 1;
});
