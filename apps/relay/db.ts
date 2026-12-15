// SQLite 单写事务、私有素材回收及管理员设备入驻码。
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
   CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,session TEXT UNIQUE);
   CREATE TABLE IF NOT EXISTS codes(digest TEXT PRIMARY KEY,owner TEXT,expires INTEGER);
   CREATE TABLE IF NOT EXISTS members(user TEXT PRIMARY KEY,pair TEXT);
   CREATE TABLE IF NOT EXISTS invites(digest TEXT PRIMARY KEY,user TEXT UNIQUE,expires INTEGER);
   CREATE TABLE IF NOT EXISTS versions(id TEXT PRIMARY KEY,owner TEXT,sha TEXT,size INTEGER,created INTEGER,pair TEXT,revoked INTEGER DEFAULT 0);
   CREATE TABLE IF NOT EXISTS visits(id TEXT PRIMARY KEY,pair TEXT,sender TEXT,recipient TEXT,nonce TEXT,kind TEXT,version TEXT,created INTEGER,UNIQUE(sender,nonce));
   CREATE TABLE IF NOT EXISTS receipts(visit TEXT PRIMARY KEY,recipient TEXT,nonce TEXT,answer TEXT,created INTEGER,UNIQUE(recipient,nonce));
   CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT,pair TEXT,visit TEXT,revoked TEXT,created INTEGER);
   CREATE INDEX IF NOT EXISTS by_pair ON events(pair,seq);
   PRAGMA user_version=1;`);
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
  issue(owner = randomUUID() as string) {
    const value = secret();
    this.tx(() => {
      this.run(
        "DELETE FROM codes WHERE owner=? OR expires<=?",
        owner,
        Date.now(),
      );
      this.run(
        "INSERT INTO codes VALUES(?,?,?)",
        hash(value),
        owner,
        Date.now() + 15 * 60000,
      );
    });
    return value;
  }
  collect() {
    const now = Date.now(),
      cut = now - lifetime;
    this.tx(() => {
      this.run("DELETE FROM codes WHERE expires<=?", now);
      this.run("DELETE FROM invites WHERE expires<=?", now);
      this.run("DELETE FROM events WHERE created<=?", cut);
      this.run("DELETE FROM visits WHERE created<=?", cut);
      this.run(
        "DELETE FROM receipts WHERE visit NOT IN (SELECT id FROM visits)",
      );
      this.run(
        "DELETE FROM versions WHERE revoked=1 OR (created<? AND id NOT IN (SELECT version FROM visits))",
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
