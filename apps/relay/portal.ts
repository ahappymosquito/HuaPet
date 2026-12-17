// 管理后台登录、管理员直发双端密钥及兼容的情侣账户，互动统计排除私人短消息。
import { randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { hash, secret, type Store } from "./db";
import {
  lifetime,
  hour,
  code,
  wishes,
  responses,
} from "../../packages/protocol";

function requireThat(ok: unknown, statusCode = 403): asserts ok {
  if (!ok) throw Object.assign(Error(), { statusCode });
}
const name = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_-]{3,32}$/);
const credentials = z.object({ name, password: z.string().min(12).max(128) });
const slot = z.object({ slot: z.enum(["a", "b"]) }).strict();
const authLimit = {
  config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
};
let pending = 0;
export async function derive(text: string, salt: string) {
  requireThat(pending < 2, 429);
  pending++;
  try {
    return await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        text,
        salt,
        32,
        { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 },
        (e, key) => (e ? reject(e) : resolve(key)),
      ),
    );
  } finally {
    pending--;
  }
}
export function registerPortal(
  app: FastifyInstance,
  s: Store,
  close: (id: string) => void,
) {
  const files = join(
    typeof __dirname === "string"
      ? __dirname
      : join(process.cwd(), "apps", "relay"),
    "public",
  );
  for (const [path, file, mime] of [
    ["/", "index.html", "text/html"],
    ["/panel.css", "panel.css", "text/css"],
    ["/panel.js", "panel.js", "text/javascript"],
  ]) {
    const contents = readFileSync(join(files, file));
    app.get(path, async (_, res) =>
      res
        .header(
          "Content-Security-Policy",
          "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'",
        )
        .header("Referrer-Policy", "no-referrer")
        .header("X-Content-Type-Options", "nosniff")
        .type(mime + "; charset=utf-8")
        .send(contents),
    );
  }
  const settings = () =>
    s.one(
      "SELECT registration,capacity,EXISTS(SELECT 1 FROM accounts WHERE pair IS NULL) configured FROM site WHERE id=1",
    )!;
  const count = () =>
    s.one("SELECT COUNT(*) n FROM accounts WHERE pair IS NOT NULL")!.n;
  const createPair = () => {
    const pair = randomUUID(),
      a = randomUUID(),
      b = randomUUID();
    s.run("INSERT INTO members VALUES(?,?),(?,?)", a, pair, b, pair);
    s.run("INSERT INTO doors(user,pair) VALUES(?,?),(?,?)", a, pair, b, pair);
    return { pair, a, b };
  };
  const session = (req: FastifyRequest, role?: "admin" | "couple") => {
    const auth = req.headers.authorization;
    requireThat(auth?.startsWith("Bearer "), 401);
    const row = s.one(
      "SELECT a.name,a.pair,a.a,a.b,w.digest,a.admin_until FROM websessions w JOIN accounts a ON w.name=a.name WHERE w.digest=? AND w.expires>? AND a.disabled=0 AND a.key_only=0 AND (a.admin_until IS NULL OR a.admin_until>?)",
      hash(auth!.slice(7)),
      Date.now(),
      Date.now(),
    );
    requireThat(row, 401);
    if (role) requireThat(role === (row.pair ? "couple" : "admin"));
    return row;
  };
  const login = (id: string) => {
    const token = secret();
    s.run(
      "DELETE FROM websessions WHERE name=? AND digest NOT IN (SELECT digest FROM websessions WHERE name=? ORDER BY expires DESC LIMIT 4)",
      id,
      id,
    );
    s.run(
      "INSERT INTO websessions VALUES(?,?,?)",
      hash(token),
      id,
      Date.now() + 8 * hour,
    );
    return { token };
  };
  app.get("/portal/status", async () => {
    const cfg = settings();
    return {
      configured: !!cfg.configured,
      open: !!cfg.registration && count() < cfg.capacity,
    };
  });
  app.post("/portal/register", authLimit, async (req) => {
    const data = credentials
      .extend({ ticket: code.optional(), setup: z.boolean().optional() })
      .strict()
      .parse(req.body);
    const validate = () => {
      const cfg = settings();
      if (data.setup) {
        requireThat(
          !cfg.configured &&
            data.ticket &&
            s.one(
              "SELECT 1 FROM site WHERE setup=? AND expires>?",
              hash(data.ticket),
              Date.now(),
            ),
        );
      } else {
        requireThat(cfg.configured);
        requireThat(count() < cfg.capacity, 409);
        requireThat(
          cfg.registration ||
            (data.ticket &&
              s.one(
                "SELECT 1 FROM tickets WHERE digest=? AND expires>?",
                hash(data.ticket),
                Date.now(),
              )),
        );
      }
      requireThat(
        !s.one("SELECT 1 FROM accounts WHERE name=?", data.name),
        409,
      );
    };
    validate();
    const salt = secret(),
      verifier = (await derive(data.password, salt)).toString("hex");
    return s.tx(() => {
      validate();
      const { pair, a, b } = data.setup
        ? { pair: null, a: null, b: null }
        : createPair();
      if (pair && a && b) {
        if (data.ticket)
          s.run("DELETE FROM tickets WHERE digest=?", hash(data.ticket));
      } else s.run("UPDATE site SET setup=NULL,expires=NULL WHERE id=1");
      s.run(
        "INSERT INTO accounts(name,salt,verifier,pair,a,b,created) VALUES(?,?,?,?,?,?,?)",
        data.name,
        salt,
        verifier,
        pair,
        a,
        b,
        Date.now(),
      );
      return login(data.name);
    });
  });
  app.post("/portal/login", authLimit, async (req) => {
    const data = credentials.strict().parse(req.body);
    const row = s.one(
      "SELECT salt,verifier FROM accounts WHERE name=? AND key_only=0",
      data.name,
    );
    const actual = await derive(data.password, row?.salt ?? secret());
    requireThat(
      row &&
        timingSafeEqual(actual, Buffer.from(row.verifier, "hex")) &&
        s.one(
          "SELECT 1 FROM accounts WHERE name=? AND disabled=0 AND verifier=? AND (admin_until IS NULL OR admin_until>?)",
          data.name,
          row.verifier,
          Date.now(),
        ),
      401,
    );
    return login(data.name);
  });
  app.post("/portal/logout", async (req) => {
    s.run("DELETE FROM websessions WHERE digest=?", session(req).digest);
    return { ok: true };
  });
  app.post("/portal/password", authLimit, async (req) => {
    const me = session(req);
    const { password, next } = z
      .object({
        password: credentials.shape.password,
        next: credentials.shape.password,
      })
      .strict()
      .parse(req.body);
    const row = s.one(
      "SELECT salt,verifier FROM accounts WHERE name=?",
      me.name,
    )!;
    requireThat(
      timingSafeEqual(
        await derive(password, row.salt),
        Buffer.from(row.verifier, "hex"),
      ),
    );
    const salt = secret(),
      verifier = (await derive(next, salt)).toString("hex");
    session(req);
    s.tx(() => {
      s.run(
        "UPDATE accounts SET salt=?,verifier=? WHERE name=?",
        salt,
        verifier,
        me.name,
      );
      s.run("DELETE FROM websessions WHERE name=?", me.name);
    });
    return { ok: true };
  });
  app.get("/portal/home", async (req) => {
    const me = session(req);
    if (!me.pair) {
      const cfg = settings();
      return {
        name: me.name,
        admin: true,
        adminUntil: me.admin_until,
        open: !!cfg.registration,
        capacity: cfg.capacity,
        accounts: s.db
          .prepare(
            `SELECT name,created,disabled,key_only AS direct,
            EXISTS(SELECT 1 FROM users WHERE id=a AND session IS NOT NULL) AS linkedA,
            EXISTS(SELECT 1 FROM users WHERE id=b AND session IS NOT NULL) AS linkedB
            FROM accounts WHERE pair IS NOT NULL ORDER BY created DESC`,
          )
          .all(),
      };
    }
    const state = (id: string) => ({
      connected: !!s.one(
        "SELECT 1 FROM users WHERE id=? AND session IS NOT NULL",
        id,
      ),
      pending: !!s.one(
        "SELECT 1 FROM codes WHERE owner=? AND expires>?",
        id,
        Date.now(),
      ),
    });
    const records = s.one(
      "SELECT COUNT(*) total,COUNT(r.answer) answered FROM visits v LEFT JOIN receipts r ON r.visit=v.id WHERE v.pair=? AND v.created>? AND NOT EXISTS (SELECT 1 FROM notes WHERE visit=v.id)",
      me.pair,
      Date.now() - lifetime,
    )!;
    return {
      name: me.name,
      admin: false,
      a: state(me.a),
      b: state(me.b),
      ...records,
    };
  });
  app.get("/portal/history", async (req) => {
    const me = session(req, "couple");
    const { before } = z
      .object({ before: z.coerce.number().int().positive().optional() })
      .strict()
      .parse(req.query);
    const rows = s.db
      .prepare(
        `SELECT v.rowid id,CASE WHEN v.sender=? THEN 'A' ELSE 'B' END sender,v.kind,v.created,r.answer,r.created answeredAt,(auto.visit IS NOT NULL) automatic FROM visits v LEFT JOIN receipts r ON r.visit=v.id LEFT JOIN automatic auto ON auto.visit=v.id WHERE v.pair=? AND v.created>? AND v.rowid<? AND NOT EXISTS (SELECT 1 FROM notes WHERE visit=v.id) ORDER BY v.rowid DESC LIMIT 31`,
      )
      .all(
        me.a,
        me.pair,
        Date.now() - lifetime,
        before ?? Number.MAX_SAFE_INTEGER,
      );
    return {
      more: rows.length > 30,
      items: rows.slice(0, 30).map((row) => ({
        ...row,
        kind: wishes[row.kind as keyof typeof wishes],
        answer: row.answer
          ? responses[row.answer as keyof typeof responses]
          : null,
      })),
    };
  });
  app.post("/portal/key", authLimit, async (req) => {
    const me = session(req, "couple");
    return { code: s.issue(me[slot.parse(req.body).slot]) };
  });
  const revoke = (id: string) => {
    s.run("DELETE FROM codes WHERE owner=?", id);
    s.run("UPDATE users SET session=NULL WHERE id=?", id);
  };
  app.post("/portal/revoke", async (req) => {
    const me = session(req, "couple"),
      id = me[slot.parse(req.body).slot];
    s.tx(() => revoke(id));
    close(id);
    return { ok: true };
  });
  app.post("/portal/settings", async (req) => {
    session(req, "admin");
    const data = z
      .object({ open: z.boolean(), capacity: z.int().min(1).max(1000) })
      .strict()
      .parse(req.body);
    requireThat(count() <= data.capacity, 409);
    s.run(
      "UPDATE site SET registration=?,capacity=? WHERE id=1",
      Number(data.open),
      data.capacity,
    );
    return { ok: true };
  });
  // 管理员直发的配对没有网页登录凭据。原情侣账户仍由本人管理，管理员不能接管。
  app.post("/portal/pairs", authLimit, async (req) => {
    session(req, "admin");
    const data = z.object({ name }).strict().parse(req.body);
    return s.tx(() => {
      requireThat(count() < settings().capacity, 409);
      requireThat(
        !s.one("SELECT 1 FROM accounts WHERE name=?", data.name),
        409,
      );
      const { pair, a, b } = createPair();
      const expires = Date.now() + 24 * hour;
      s.run(
        "INSERT INTO accounts(name,salt,verifier,pair,a,b,created,key_only) VALUES(?,'','',?,?,?,?,1)",
        data.name,
        pair,
        a,
        b,
        Date.now(),
      );
      return { a: s.issue(a, expires), b: s.issue(b, expires), expires };
    });
  });
  app.post("/portal/device", authLimit, async (req) => {
    session(req, "admin");
    const data = slot
      .extend({ name, action: z.enum(["issue", "revoke"]) })
      .strict()
      .parse(req.body);
    const target = s.one(
      "SELECT a,b FROM accounts WHERE name=? AND key_only=1 AND disabled=0",
      data.name,
    );
    requireThat(target, 404);
    const id = target[data.slot];
    if (data.action === "issue") {
      const expires = Date.now() + 24 * hour;
      return { code: s.issue(id, expires), expires };
    }
    s.tx(() => revoke(id));
    close(id);
    return { ok: true };
  });
  app.post("/portal/ticket", authLimit, async (req) => {
    session(req, "admin");
    requireThat(count() < settings().capacity, 409);
    const value = secret();
    s.run(
      "INSERT INTO tickets VALUES(?,?)",
      hash(value),
      Date.now() + 24 * hour,
    );
    return { code: value };
  });
  app.post("/portal/access", async (req) => {
    session(req, "admin");
    const data = z
      .object({ name, disabled: z.boolean() })
      .strict()
      .parse(req.body);
    const target = s.one(
      "SELECT a,b FROM accounts WHERE name=? AND pair IS NOT NULL",
      data.name,
    );
    requireThat(target, 404);
    s.tx(() => {
      s.run(
        "UPDATE accounts SET disabled=? WHERE name=?",
        Number(data.disabled),
        data.name,
      );
      if (data.disabled) {
        s.run("DELETE FROM websessions WHERE name=?", data.name);
        revoke(target.a);
        revoke(target.b);
      }
    });
    if (data.disabled) {
      close(target.a);
      close(target.b);
    }
    return { ok: true };
  });
}
