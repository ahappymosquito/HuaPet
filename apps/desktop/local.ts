// 管理 SQLite 本机资料、桌宠设置、限时信箱、待投递队列、串门与同步游标。
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  builtin,
  hour,
  type Profile,
  type note,
  type Door,
  type Pet,
  type Letter,
  type page,
} from "../../packages/protocol";
import type { z } from "zod";
import type { Mail, Schedule, Snapshot } from "./model";
import type { Art, Outfit } from "./artwork";
type Plan = Schedule & { start: number; nonce: string };
export type Job = {
  path: string;
  body: {
    pair: string;
    nonce: string;
    kind: string;
    version?: string;
    note?: z.infer<typeof note>;
  };
  expires?: number;
  letter?: string;
};
export class Local {
  db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT);
   CREATE TABLE IF NOT EXISTS mail(id TEXT PRIMARY KEY,v TEXT);
   CREATE TABLE IF NOT EXISTS queue(nonce TEXT PRIMARY KEY,v TEXT);
   CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,v TEXT);`);
  }
  get<T>(key: string, fallback: T): T {
    const row = this.db.prepare("SELECT v FROM kv WHERE k=?").get(key);
    return row ? JSON.parse(String(row.v)) : fallback;
  }
  set(key: string, value: unknown) {
    this.db
      .prepare("INSERT OR REPLACE INTO kv VALUES(?,?)")
      .run(key, JSON.stringify(value ?? null));
  }
  tx(fn: () => void) {
    this.db.exec("BEGIN");
    try {
      fn();
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  get pet() {
    return this.get<Pet>("pet", builtin("citrus"));
  }
  setOutfit(outfit: Outfit) {
    if (this.pet.skin !== "citrus") throw Error("请先在装扮中选用噜噜");
    this.set("artwork", { ...this.get<Art>("artwork", {}), outfit });
  }
  get door() {
    return this.get<Door | null>("door", null);
  }
  setShared(id: string | null) {
    this.set("shared", id);
    this.schedule(null);
  }
  schedule(settings: Schedule | null, start = Date.now()) {
    this.set(
      "schedule",
      settings && {
        pair: settings.pair,
        version: settings.version,
        kind: settings.kind,
        hours: settings.hours,
        start,
        nonce: randomUUID(),
      },
    );
  }
  get plan() {
    const p = this.get<Plan | null>("schedule", null),
      door = this.door;
    if (
      !p ||
      !door?.peerHours ||
      (p.version
        ? door.current !== p.version ||
          p.version !== this.get<string | null>("shared", null)
        : !this.get<boolean>("actionsOnly", false)) ||
      p.pair !== this.get<string | null>("pair", null)
    )
      return;
    const next =
      Math.max(p.start, door.lastAuto ?? 0) +
      Math.max(p.hours, door.peerHours) * hour;
    return { ...p, next };
  }
  get profile() {
    return this.get<Profile>("profile", { name: "", status: "unset" });
  }
  get prefs() {
    const saved = this.get<Partial<Snapshot["prefs"]>>("prefs", {});
    return {
      size: 160,
      autoSize: saved.size === undefined || saved.size === 132,
      hideFullscreen: false,
      mailHours: 168 as const,
      dnd: false,
      door: true,
      reduced: false,
      side: "left" as const,
      roam: true,
      inertia: true,
      bubbles: true,
      ...saved,
    };
  }
  private cutoff(now: number) {
    return Math.max(
      this.get<number>("mailFloor", 0),
      now - this.prefs.mailHours * hour,
    );
  }
  prune(now = Date.now()) {
    const cutoff = this.cutoff(now);
    const result = this.db
      .prepare(
        "DELETE FROM mail WHERE json_extract(v,'$.created')<=? OR json_extract(v,'$.expires')<=?",
      )
      .run(cutoff, now);
    if (result.changes) this.set("mailFloor", cutoff);
    const expired = this.db
      .prepare("DELETE FROM queue WHERE json_extract(v,'$.expires')<=?")
      .run(now);
    if (expired.changes) this.set("failed", "待发短消息已过期");
    return !!(result.changes || expired.changes);
  }
  mail() {
    const now = Date.now(),
      cutoff = this.cutoff(now);
    return this.db
      .prepare("SELECT v FROM mail ORDER BY rowid DESC")
      .all()
      .map((r) => JSON.parse(String(r.v)) as Mail)
      .filter(
        (m) =>
          m.created > cutoff && (m.expires === undefined || m.expires > now),
      )
      .sort((a, b) => b.created - a.created);
  }
  put(m: Mail) {
    this.db
      .prepare("INSERT OR REPLACE INTO mail VALUES(?,?)")
      .run(m.id, JSON.stringify(m));
  }
  simulate(kind: Letter["kind"] = "heart") {
    const m: Mail = {
      id: randomUUID(),
      pair: randomUUID(),
      nonce: randomUUID(),
      kind,
      created: Date.now(),
      incoming: true,
      answer: null,
      asset: null,
      seen: false,
      mock: true,
    };
    this.put(m);
    return m;
  }
  jobs(): Job[] {
    return this.db
      .prepare("SELECT v FROM queue ORDER BY rowid")
      .all()
      .map((r) => JSON.parse(String(r.v)));
  }
  enqueue(j: Job) {
    this.db
      .prepare("INSERT INTO queue VALUES(?,?)")
      .run(j.body.nonce, JSON.stringify(j));
  }
  done(nonce: string) {
    this.db.prepare("DELETE FROM queue WHERE nonce=?").run(nonce);
  }
  cache(id: string, p: Pet) {
    this.db
      .prepare("INSERT OR REPLACE INTO assets VALUES(?,?)")
      .run(id, JSON.stringify(p));
  }
  cached(id: string): Pet | undefined {
    const row = this.db.prepare("SELECT v FROM assets WHERE id=?").get(id);
    return row ? JSON.parse(String(row.v)) : undefined;
  }
  forget() {
    this.tx(() => {
      this.db.exec(
        "DELETE FROM kv WHERE k IN ('messages','peerProfile','publishedProfile','mailFloor')",
      );
      this.db.exec(
        "DELETE FROM assets; DELETE FROM queue; DELETE FROM mail WHERE json_extract(v,'$.mock') IS NULL; DELETE FROM kv WHERE k IN ('key','server','account','pair','peer','cursor','door','shared','schedule','actionsOnly','managed','failed','outing','lastGift')",
      );
    });
  }
  apply(data: z.infer<typeof page>, allowPlay: boolean) {
    const play: Letter[] = [];
    this.tx(() => {
      const changed = this.get("pair", null as string | null) !== data.pair;
      const previous = new Map(this.mail().map((m) => [m.id, m]));
      if (changed || data.reset) {
        this.db.exec(
          "DELETE FROM assets; DELETE FROM mail WHERE json_extract(v,'$.mock') IS NULL",
        );
        if (changed) {
          this.db.exec(
            "DELETE FROM kv WHERE k IN ('publishedProfile','mailFloor')",
          );
          this.db.exec("DELETE FROM queue");
          this.setShared(null);
        }
      }
      this.set("pair", data.pair);
      this.set("peer", data.peer);
      this.set("messages", !!data.messages);
      this.set("peerProfile", data.peerProfile);
      this.set("outing", data.outing);
      this.set("door", data.door);
      this.set("actionsOnly", !!data.actionsOnly);
      this.set("managed", !!data.managed);
      const shared = this.get<string | null>("shared", null);
      if (data.door && shared && data.door.current !== shared)
        this.setShared(null);
      const plan = this.plan;
      if (!plan && this.get<Plan | null>("schedule", null)) this.schedule(null);
      const mail = new Map(this.mail().map((m) => [m.id, m]));
      for (const row of data.letters) {
        const old = mail.get(row.id) ?? previous.get(row.id);
        const fresh = row.incoming ? !old : !!row.answer && !old?.answer;
        const m = { ...row, seen: fresh ? false : (old?.seen ?? true) };
        mail.set(row.id, m);
        this.put(m);
        if (!row.incoming) {
          this.done(row.nonce);
          if (plan?.nonce === row.nonce) this.schedule(plan, row.created);
        }
        if (row.incoming && row.answer) {
          for (const job of this.jobs())
            if (job.letter === row.id) this.done(job.body.nonce);
        }
        if (
          fresh &&
          allowPlay &&
          !data.reset &&
          Date.now() - ((!row.incoming && row.answeredAt) || row.created) <
            120000
        )
          play.push(m);
      }
      for (const id of data.revoked) {
        this.db.prepare("DELETE FROM assets WHERE id=?").run(id);
        if (this.get<string | null>("shared", null) === id)
          this.setShared(null);
        for (const m of mail.values())
          if (m.asset?.id === id) this.put({ ...m, asset: null });
      }
      this.prune();
      this.db.exec(
        "DELETE FROM assets WHERE id NOT IN (SELECT json_extract(v,'$.asset.id') FROM mail WHERE json_extract(v,'$.asset.id') IS NOT NULL)",
      );
      this.set("cursor", data.cursor);
    });
    return play;
  }
}
