// 管理中转账户、双端密钥、永久信箱、配对、串门装扮与限时合影，升级 SQLite 并回收临时数据。
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { lifetime } from "../../packages/protocol";
export const hash = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
export const secret = () => randomBytes(32).toString("base64url");
export const dataDir = () => process.env.HUAPET_DATA || "data";
export class Store {
  db: DatabaseSync;
  assets: string;
  constructor(public dir: string) {
    this.assets = join(dir, "assets");
    mkdirSync(this.assets, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(dir, "relay.sqlite"));
    this.db.exec(`
   PRAGMA busy_timeout=5000;
   PRAGMA journal_mode=WAL;
   PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,session TEXT UNIQUE);
   CREATE TABLE IF NOT EXISTS codes(digest TEXT PRIMARY KEY,owner TEXT,expires INTEGER);
   CREATE TABLE IF NOT EXISTS members(user TEXT PRIMARY KEY,pair TEXT);
   CREATE TABLE IF NOT EXISTS invites(digest TEXT PRIMARY KEY,user TEXT UNIQUE,expires INTEGER);
   CREATE TABLE IF NOT EXISTS versions(id TEXT PRIMARY KEY,owner TEXT,sha TEXT,size INTEGER,created INTEGER,pair TEXT,revoked INTEGER DEFAULT 0);
   CREATE TABLE IF NOT EXISTS visits(id TEXT PRIMARY KEY,pair TEXT,sender TEXT,recipient TEXT,nonce TEXT,kind TEXT,version TEXT,created INTEGER,UNIQUE(sender,nonce));
   CREATE TABLE IF NOT EXISTS notes(visit TEXT PRIMARY KEY REFERENCES visits(id) ON DELETE CASCADE,text TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS profiles(user TEXT PRIMARY KEY,pair TEXT NOT NULL,name TEXT NOT NULL,status TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS receipts(visit TEXT PRIMARY KEY,recipient TEXT,nonce TEXT,answer TEXT,created INTEGER,UNIQUE(recipient,nonce));
   CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT,pair TEXT,visit TEXT,revoked TEXT,created INTEGER);
   CREATE INDEX IF NOT EXISTS by_pair ON events(pair,seq);
   CREATE TABLE IF NOT EXISTS doors(user TEXT PRIMARY KEY,pair TEXT NOT NULL,hours INTEGER NOT NULL DEFAULT 0,current TEXT);
   CREATE TABLE IF NOT EXISTS automatic(visit TEXT PRIMARY KEY REFERENCES visits(id) ON DELETE CASCADE);
   CREATE TABLE IF NOT EXISTS hospitality(user TEXT PRIMARY KEY,pair TEXT NOT NULL,mode TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS outings(id TEXT PRIMARY KEY,pair TEXT NOT NULL,guest TEXT NOT NULL,phase TEXT NOT NULL,expires INTEGER NOT NULL);
   CREATE INDEX IF NOT EXISTS outing_pair ON outings(pair);
   CREATE TABLE IF NOT EXISTS outing_looks(id TEXT PRIMARY KEY REFERENCES outings(id) ON DELETE CASCADE,appearance TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS outing_cards(id TEXT PRIMARY KEY REFERENCES outings(id) ON DELETE CASCADE,card TEXT NOT NULL);
   CREATE TRIGGER IF NOT EXISTS end_outing_look AFTER UPDATE OF phase ON outings
     WHEN new.phase IN ('gift','ended') BEGIN DELETE FROM outing_looks WHERE id=new.id; END;
   CREATE INDEX IF NOT EXISTS by_sender ON visits(pair,sender,created DESC);
   INSERT OR IGNORE INTO doors(user,pair,current)
     SELECT m.user,m.pair,(SELECT id FROM versions WHERE owner=m.user AND pair=m.pair AND revoked=0 ORDER BY rowid DESC LIMIT 1)
     FROM members m;
   CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL, pair TEXT UNIQUE, a TEXT UNIQUE, b TEXT UNIQUE, disabled INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS site(id INTEGER PRIMARY KEY CHECK(id=1), registration INTEGER NOT NULL DEFAULT 0, capacity INTEGER NOT NULL DEFAULT 20, setup TEXT, expires INTEGER);
   INSERT OR IGNORE INTO site(id) VALUES(1);
   CREATE TABLE IF NOT EXISTS tickets(digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS websessions(digest TEXT PRIMARY KEY,name TEXT NOT NULL REFERENCES accounts(name),expires INTEGER NOT NULL);
   `);
    this.tx(() => {
      if (
        this.one(
          "SELECT 1 FROM pragma_table_info('notes') WHERE name='expires'",
        )
      )
        this.db.exec(
          "DROP INDEX IF EXISTS notes_expiry; ALTER TABLE notes DROP COLUMN expires;",
        );
      if (
        !this.one(
          "SELECT 1 FROM pragma_table_info('accounts') WHERE name='admin_until'",
        )
      ) {
        this.db.exec(`
          ALTER TABLE accounts ADD COLUMN admin_until INTEGER;
          ALTER TABLE accounts ADD COLUMN key_only INTEGER NOT NULL DEFAULT 0;
          DROP INDEX IF EXISTS single_admin;
          CREATE UNIQUE INDEX single_admin ON accounts((1)) WHERE pair IS NULL AND admin_until IS NULL;
        `);
      }
      if (Number(this.one("PRAGMA user_version")?.user_version) < 5)
        this.db.exec("PRAGMA user_version=5");
    });
  }
  tx<T>(fn: () => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  one(sql: string, ...args: (string | number)[]) {
    return this.db.prepare(sql).get(...args) as Record<string, any> | undefined;
  }
  run(sql: string, ...args: (string | number | null)[]) {
    return this.db.prepare(sql).run(...args);
  }
  pair(user: string) {
    return this.one(
      "SELECT a.pair,b.user AS peer FROM members a JOIN members b ON a.pair=b.pair AND a.user<>b.user WHERE a.user=?",
      user,
    ) as { pair: string; peer: string } | undefined;
  }
  door(user: string, pair: string, peer: string) {
    const own = this.one(
      "SELECT hours,current FROM doors WHERE user=? AND pair=?",
      user,
      pair,
    );
    const other = this.one(
      "SELECT hours FROM doors WHERE user=? AND pair=?",
      peer,
      pair,
    );
    const last = this.one(
      "SELECT created FROM visits JOIN automatic ON automatic.visit=visits.id WHERE pair=? AND sender=? ORDER BY created DESC LIMIT 1",
      pair,
      user,
    );
    return {
      hours: own?.hours ?? 0,
      peerHours: other?.hours ?? 0,
      current: own?.current ?? null,
      lastAuto: last?.created ?? null,
    };
  }
  issue(owner = randomUUID() as string, expires = Date.now() + 15 * 60000) {
    const value = secret();
    const replace = () => {
      this.run(
        "DELETE FROM codes WHERE owner=? OR expires<=?",
        owner,
        Date.now(),
      );
      this.run("INSERT INTO codes VALUES(?,?,?)", hash(value), owner, expires);
    };
    if (this.db.isTransaction) replace();
    else this.tx(replace);
    return value;
  }
  collect() {
    const now = Date.now(),
      cut = now - lifetime;
    this.tx(() => {
      this.run("DELETE FROM codes WHERE expires<=?", now);
      this.run("DELETE FROM tickets WHERE expires<=?", now);
      this.run("DELETE FROM websessions WHERE expires<=?", now);
      this.run("DELETE FROM invites WHERE expires<=?", now);
      this.run(
        "DELETE FROM outing_looks WHERE id IN (SELECT id FROM outings WHERE expires<=?)",
        now,
      );
      this.run(
        "DELETE FROM outing_cards WHERE id IN (SELECT id FROM outings WHERE expires<=?)",
        now,
      );
      this.run("DELETE FROM outings WHERE expires<=?", cut);
      this.run(
        "DELETE FROM receipts WHERE visit NOT IN (SELECT id FROM visits)",
      );
      this.run(
        `DELETE FROM versions WHERE revoked=1 OR (created<?
          AND id NOT IN (SELECT version FROM visits WHERE version IS NOT NULL)
          AND id NOT IN (SELECT current FROM doors WHERE current IS NOT NULL))`,
        now - 86400000,
      );
    });
    const ids = new Set(
      this.db
        .prepare("SELECT id FROM versions")
        .all()
        .map((r) => r.id),
    );
    for (const f of readdirSync(this.assets))
      if (/^[a-f0-9-]{36}$/.test(f) && !ids.has(f))
        rmSync(join(this.assets, f), { force: true });
  }
}
