// Fastify 私人中转。校验配对范围，同步手动状态、限时短消息、心意及串门。
import Fastify, { type FastifyRequest } from "fastify";
import websocket from "@fastify/websocket";
import rateLimit from "@fastify/rate-limit";
import type { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
import {
  accessSync,
  constants,
  createReadStream,
  statfsSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  code,
  doorSetting,
  hour,
  lifetime,
  maxWire,
  page,
  profile,
  reply,
  send,
  uuid,
} from "../../packages/protocol";
import { normalize } from "../../packages/petpack";
import { Store, hash, secret } from "./db";
import { registerPortal } from "./portal";
import { changeOuting, readOuting } from "./outings";

function check(value: unknown, statusCode = 403): asserts value {
  if (!value) throw Object.assign(Error(), { statusCode });
}
const routeId = (r: FastifyRequest) =>
  z.object({ id: uuid }).parse(r.params).id;
export function createRelay(dir: string, reserve = 5 * 1024 ** 3) {
  const app = Fastify({
    trustProxy: "127.0.0.1",
    bodyLimit: 4096,
    requestTimeout: 30000,
    logger: false,
  });
  const s = new Store(dir);
  const sockets = new Map<string, WebSocket>();
  const wake = (...users: string[]) =>
    users.forEach((u) => {
      const w = sockets.get(u);
      if (w?.readyState === 1) w.send("sync_needed");
    });
  s.collect();
  const timer = setInterval(() => s.collect(), 3600000);
  timer.unref();
  app.addHook("preClose", async () => {
    for (const w of sockets.values()) w.terminate();
  });
  app.addHook("onClose", async () => {
    clearInterval(timer);
    s.db.close();
  });
  app.register(rateLimit, { max: 150, timeWindow: "1 minute" });
  app.register(websocket, { options: { maxPayload: 256 } });
  app.setErrorHandler((e: any, _, res) => {
    const status = e instanceof z.ZodError ? 400 : e.statusCode || 500;
    res.code(status).send({ error: status });
  });
  const user = (req: FastifyRequest): string => {
    const auth = req.headers.authorization;
    check(auth && auth.startsWith("Bearer "), 401);
    const u = s.one(
      "SELECT id FROM users WHERE session=?",
      hash(auth.slice(7)),
    );
    check(u, 401);
    return u.id;
  };
  app.addHook("onRequest", async (req, res) => {
    res.header("Cache-Control", "private, no-store");
    if (
      req.url.startsWith("/v1/") &&
      req.url.split("?")[0] !== "/v1/device/bootstrap"
    )
      user(req);
  });
  registerPortal(app, s, (id) => sockets.get(id)?.close());
  app.get("/healthz", async () => ({ ok: true }));
  app.get("/readyz", async () => {
    accessSync(s.assets, constants.W_OK);
    s.one("SELECT 1");
    return { ok: true };
  });
  const limited = {
    config: { rateLimit: { max: 12, timeWindow: "1 minute" } },
  };
  app.post("/v1/device/bootstrap", limited, async (req) => {
    const key = code.parse((req.body as any)?.code),
      token = secret();
    const id = s.tx(() => {
      const row = s.one(
        "DELETE FROM codes WHERE digest=? AND expires>? RETURNING owner",
        hash(key),
        Date.now(),
      );
      check(row, 400);
      check(
        !s.one(
          "SELECT 1 FROM accounts WHERE disabled=1 AND (a=? OR b=?)",
          row.owner,
          row.owner,
        ),
      );
      s.run("INSERT OR REPLACE INTO users VALUES(?,?)", row.owner, hash(token));
      return row.owner;
    });
    sockets.get(id)?.close();
    return { token, id };
  });
  app.post("/v1/pair-invites", limited, async (req) => {
    const id = user(req),
      value = secret().slice(0, 20);
    check(!s.pair(id), 409);
    s.run(
      "INSERT OR REPLACE INTO invites VALUES(?,?,?)",
      hash(value),
      id,
      Date.now() + 600000,
    );
    return { code: value };
  });
  app.post("/v1/pair-invites/redeem", limited, async (req) => {
    const u = user(req),
      key = code.parse((req.body as any)?.code);
    const peer = s.tx(() => {
      const invite = s.one(
        "SELECT user FROM invites WHERE digest=? AND expires>?",
        hash(key),
        Date.now(),
      );
      check(
        invite && invite.user !== u && !s.pair(u) && !s.pair(invite.user),
        409,
      );
      const pair = randomUUID();
      s.run(
        "INSERT INTO members VALUES(?,?),(?,?)",
        u,
        pair,
        invite.user,
        pair,
      );
      s.run("DELETE FROM invites WHERE user IN (?,?)", u, invite.user);
      s.run(
        "INSERT OR REPLACE INTO doors(user,pair) VALUES(?,?),(?,?)",
        u,
        pair,
        invite.user,
        pair,
      );
      return invite.user;
    });
    wake(u, peer);
    return { ok: true };
  });
  app.post("/v1/outings", async (req) => {
    const u = user(req);
    const peer = changeOuting(s, u, req.body);
    wake(u, peer);
    return { ok: true };
  });
  app.post("/v1/profile", async (req) => {
    const u = user(req),
      p = s.pair(u);
    const b = profile.extend({ pair: uuid }).parse(req.body);
    check(p && p.pair === b.pair);
    s.run(
      "INSERT OR REPLACE INTO profiles(user,pair,name,status) VALUES(?,?,?,?)",
      u,
      p.pair,
      b.name,
      b.status,
    );
    wake(p.peer);
    return { ok: true };
  });
  app.post("/v1/door", async (req) => {
    const u = user(req),
      p = s.pair(u);
    const b = doorSetting.parse(req.body);
    check(p && p.pair === b.pair);
    s.run(
      "UPDATE doors SET hours=? WHERE user=? AND pair=?",
      b.hours,
      u,
      p.pair,
    );
    wake(u, p.peer);
    return { ok: true };
  });
  app.delete("/v1/pairs/:id", async (req) => {
    const u = user(req),
      p = s.pair(u);
    check(p && p.pair === routeId(req));
    check(!s.one("SELECT 1 FROM accounts WHERE pair=?", p.pair), 409);
    s.tx(() => {
      s.run("DELETE FROM members WHERE pair=?", p.pair);
      s.run("DELETE FROM profiles WHERE pair=?", p.pair);
      s.run("DELETE FROM doors WHERE pair=?", p.pair);
      s.run("DELETE FROM hospitality WHERE pair=?", p.pair);
      s.run("DELETE FROM outings WHERE pair=?", p.pair);
      s.run("UPDATE versions SET revoked=1 WHERE pair=?", p.pair);
      s.run("DELETE FROM events WHERE pair=?", p.pair);
      s.run(
        "DELETE FROM receipts WHERE visit IN (SELECT id FROM visits WHERE pair=?)",
        p.pair,
      );
      s.run("DELETE FROM visits WHERE pair=?", p.pair);
    });
    wake(u, p.peer);
    for (const id of [u, p.peer]) sockets.get(id)?.close();
    s.collect();
    return { ok: true };
  });
  let busy = false;
  app.post(
    "/v1/pet-versions",
    { ...limited, bodyLimit: maxWire },
    async (req) => {
      const u = user(req),
        p = s.pair(u);
      check(p);
      check(!busy, 429);
      busy = true;
      try {
        const disk = statfsSync(dir);
        check(disk.bavail * disk.bsize > reserve + maxWire, 507);
        const clean = await normalize(req.body).catch(() => null);
        check(clean, 400);
        check(user(req) === u && s.pair(u)?.pair === p.pair);
        const bytes = Buffer.from(JSON.stringify(clean));
        const total = s.one("SELECT COALESCE(SUM(size),0) n FROM versions")!.n;
        check(total + bytes.length <= 512 * 1024 ** 2, 507);
        const id = randomUUID(),
          sha = hash(bytes),
          path = join(s.assets, id);
        writeFileSync(path, bytes, { flag: "wx", mode: 0o600 });
        try {
          s.run(
            "INSERT INTO versions(id,owner,sha,size,created) VALUES(?,?,?,?,?)",
            id,
            u,
            sha,
            bytes.length,
            Date.now(),
          );
        } catch (e) {
          rmSync(path);
          throw e;
        }
        return { id, sha, size: bytes.length };
      } finally {
        busy = false;
      }
    },
  );
  app.post("/v1/pet-versions/:id/share", async (req) => {
    const u = user(req),
      p = s.pair(u),
      id = routeId(req);
    const target = z.object({ pair: uuid, peer: uuid }).parse(req.body);
    check(p && p.pair === target.pair && p.peer === target.peer);
    s.tx(() => {
      check(
        s.run(
          "UPDATE versions SET pair=? WHERE id=? AND owner=? AND revoked=0 AND (pair IS NULL OR pair=?)",
          p.pair,
          id,
          u,
          p.pair,
        ).changes,
      );
      s.run(
        "UPDATE doors SET current=? WHERE user=? AND pair=?",
        id,
        u,
        p.pair,
      );
    });
    return { ok: true };
  });
  app.delete("/v1/pet-versions/:id/share", async (req) => {
    const u = user(req),
      p = s.pair(u),
      id = routeId(req);
    check(p);
    s.tx(() => {
      check(
        s.run(
          "UPDATE versions SET revoked=1 WHERE pair=? AND id=? AND owner=? AND revoked=0",
          p.pair,
          id,
          u,
        ).changes,
      );
      s.run("UPDATE doors SET current=NULL WHERE current=?", id);
      s.run(
        "INSERT INTO events(pair,revoked,created) VALUES(?,?,?)",
        p.pair,
        id,
        Date.now(),
      );
    });
    s.collect();
    wake(u, p.peer);
    return { ok: true };
  });
  app.get("/v1/pet-versions/:id/assets/pack", async (req, res) => {
    const p = s.pair(user(req)),
      id = routeId(req);
    check(
      p &&
        s.one(
          "SELECT 1 FROM versions WHERE id=? AND pair=? AND revoked=0",
          id,
          p.pair,
        ),
    );
    return res
      .type("application/octet-stream")
      .send(createReadStream(join(s.assets, id)));
  });
  app.post("/v1/visits", async (req) => {
    const u = user(req),
      p = s.pair(u),
      b = send.parse(req.body);
    check(p?.pair === b.pair);
    const id = s.tx(() => {
      const old = s.one(
        "SELECT v.*,a.visit,n.text,n.expires FROM visits v LEFT JOIN automatic a ON a.visit=v.id LEFT JOIN notes n ON n.visit=v.id WHERE sender=? AND nonce=?",
        u,
        b.nonce,
      );
      if (old) {
        check(
          old.kind === b.kind &&
            old.text === (b.note?.text ?? null) &&
            (!b.note || old.expires === old.created + b.note.hours * hour) &&
            old.version === (b.version ?? null) &&
            !!old.visit === !!b.automatic &&
            old.pair === b.pair,
          409,
        );
        return old.id;
      }
      if (b.version)
        check(
          s.one(
            "SELECT 1 FROM versions WHERE id=? AND owner=? AND pair=? AND revoked=0",
            b.version,
            u,
            b.pair,
          ),
        );
      const key = randomUUID(),
        now = Date.now();
      if (b.automatic) {
        const d = s.door(u, p.pair, p.peer);
        check(d.peerHours && (!b.version || d.current === b.version));
        check(
          d.lastAuto === null || now - d.lastAuto >= d.peerHours * hour,
          409,
        );
      }
      s.run(
        "INSERT INTO visits VALUES(?,?,?,?,?,?,?,?)",
        key,
        b.pair,
        u,
        p.peer,
        b.nonce,
        b.kind,
        b.version ?? null,
        now,
      );
      if (b.automatic) s.run("INSERT INTO automatic VALUES(?)", key);
      if (b.note)
        s.run(
          "INSERT INTO notes(visit,text,expires) VALUES(?,?,?)",
          key,
          b.note.text,
          now + b.note.hours * hour,
        );
      s.run(
        "INSERT INTO events(pair,visit,created) VALUES(?,?,?)",
        b.pair,
        key,
        now,
      );
      return key;
    });
    wake(u, p.peer);
    return { id };
  });
  app.post("/v1/visits/:id/reaction", async (req) => {
    const u = user(req),
      p = s.pair(u),
      id = routeId(req),
      b = reply.parse(req.body);
    check(p?.pair === b.pair);
    s.tx(() => {
      const now = Date.now();
      check(
        s.one(
          "SELECT 1 FROM visits WHERE id=? AND recipient=? AND pair=? AND created>? AND NOT EXISTS (SELECT 1 FROM notes WHERE visit=visits.id)",
          id,
          u,
          p.pair,
          now - lifetime,
        ),
      );
      const old = s.one(
        "SELECT * FROM receipts WHERE visit=? OR (recipient=? AND nonce=?)",
        id,
        u,
        b.nonce,
      );
      if (old) {
        check(
          old.visit === id && old.nonce === b.nonce && old.answer === b.kind,
          409,
        );
        return;
      }
      s.run(
        "INSERT INTO receipts VALUES(?,?,?,?,?)",
        id,
        u,
        b.nonce,
        b.kind,
        now,
      );
      s.run(
        "INSERT INTO events(pair,visit,created) VALUES(?,?,?)",
        p.pair,
        id,
        now,
      );
    });
    wake(u, p.peer);
    return { ok: true };
  });
  app.get("/v1/sync", async (req) => {
    const u = user(req),
      p = s.pair(u);
    let { after } = z
      .object({ after: z.coerce.number().int().nonnegative().default(0) })
      .parse(req.query);
    if (!p)
      return {
        pair: null,
        peer: null,
        reset: true,
        cursor: 0,
        more: false,
        letters: [],
        revoked: [],
      };
    const range = s.one(
      "SELECT min(seq) lo,max(seq) hi FROM events WHERE pair=?",
      p.pair,
    )!;
    const reset = after > 0 && (after < range.lo || after > range.hi);
    if (reset) after = 0;
    const rows = s.db
      .prepare(
        `SELECT e.seq,e.revoked,v.id,v.pair,v.nonce,v.sender,v.kind,v.created,r.answer,r.created answeredAt,a.id aid,a.sha,a.size,auto.visit automatic,n.text,n.expires
    FROM events e LEFT JOIN visits v ON v.id=e.visit AND v.created>?
    LEFT JOIN notes n ON n.visit=v.id
    LEFT JOIN automatic auto ON auto.visit=v.id
    LEFT JOIN receipts r ON r.visit=v.id LEFT JOIN versions a ON a.id=v.version AND a.revoked=0 AND a.pair=v.pair
    WHERE e.pair=? AND e.seq>? ORDER BY e.seq LIMIT 51`,
      )
      .all(Date.now() - lifetime, p.pair, after);
    const more = rows.length > 50;
    if (more) rows.pop();
    return page.parse({
      ...p,
      actionsOnly: true,
      messages: true,
      peerProfile: s.one(
        "SELECT name,status FROM profiles WHERE user=? AND pair=?",
        p.peer,
        p.pair,
      ),
      outing: readOuting(s, u, p.pair, p.peer),
      managed: !!s.one("SELECT 1 FROM accounts WHERE pair=?", p.pair),
      door: s.door(u, p.pair, p.peer),
      reset,
      more,
      cursor: rows.at(-1)?.seq ?? after,
      revoked: rows.flatMap((r) => (r.revoked ? [r.revoked] : [])),
      letters: rows
        .filter(
          (r) => r.id && (r.expires == null || Number(r.expires) > Date.now()),
        )
        .map((r) => ({
          ...r,
          text: r.text ?? undefined,
          expires: r.expires ?? undefined,
          automatic: r.automatic ? true : undefined,
          incoming: r.sender !== u,
          asset: r.aid ? { id: r.aid, sha: r.sha, size: r.size } : null,
        })),
    });
  });
  app.register(async (api) => {
    api.get("/v1/stream", { websocket: true }, (socket, req) => {
      const id = user(req);
      sockets.get(id)?.close();
      sockets.set(id, socket);
      socket.on("close", () => {
        if (sockets.get(id) === socket) sockets.delete(id);
      });
      socket.send("sync_needed");
    });
  });
  return app;
}
