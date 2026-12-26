// 主进程同步在线互动、位置授权、配对资料、永久消息与心意，串门只发送发起时的内置角色和装扮编号。
import WebSocket from "ws";
import {
  downstream,
  type Move,
  type DuetState,
  type upstream,
} from "../../packages/duet";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import {
  page,
  newMessage,
  type Profile,
  outingDuration,
  type OutingState,
  type OutingRequest,
  version,
  uuid,
  code,
  pet,
  builtin,
  maxWire,
  type Letter,
  type Pet,
} from "../../packages/protocol";
import { Local } from "./local";
import { visitingLook } from "./artwork";
import type { Interaction, Snapshot, Scene, Schedule } from "./model";

export function origin(input: string) {
  const url = new URL(input);
  if (
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && url.hostname === "127.0.0.1")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error("请输入 HTTPS 服务地址");
  return url.origin;
}
class Status extends Error {
  constructor(public status: number) {
    super(
      (
        {
          400: "格式有误或入驻码已过期",
          401: "设备会话已失效",
          403: "配对或共享已失效",
          409: "邀请码或操作已失效",
          429: "请稍后再试",
          507: "中转空间不足",
        } as Record<number, string>
      )[status] || "暂时无法连接中转",
    );
  }
}
export class Sync {
  socket?: WebSocket;
  duet?: DuetState;
  private joined?: string;
  private activity?: Snapshot["peerActivity"];
  private hideActivity?: NodeJS.Timeout;
  private clearActivity() {
    clearTimeout(this.hideActivity);
    this.activity = undefined;
  }
  private showActivity(activity: "pat" | "drag") {
    if (this.db.prefs.dnd || this.busy()) return;
    this.clearActivity();
    this.activity = activity;
    this.hideActivity = setTimeout(() => {
      this.activity = undefined;
      if (!this.closed) this.notify();
    }, 3600);
    this.hideActivity.unref();
    this.notify();
  }
  onMove?: (m: Move) => void;
  onMode?: (initialPosition: boolean) => void;
  private transmit(msg: z.infer<typeof upstream>) {
    if (!this.push || this.closed || this.socket!.bufferedAmount > 8192)
      return false;
    this.socket!.send(JSON.stringify(msg));
    return true;
  }
  private join() {
    if (this.joined === this.pair) return;
    this.clearActivity();
    this.duet = undefined;
    this.joined = undefined;
    if (this.pair && this.transmit({ type: "hello", pair: this.pair }))
      this.joined = this.pair;
  }
  control(action: "ask" | "accept" | "decline" | "stop", request?: string) {
    const { pair, duet } = this;
    if (
      !pair ||
      !duet?.mode ||
      duet.pair !== pair ||
      !this.transmit({ type: "control", action, request, pair })
    )
      throw Error("等对方上线后再试");
  }
  move(move: Move) {
    const { pair, duet } = this;
    if (
      !pair ||
      !duet?.mode ||
      duet.pair !== pair ||
      (move.type === "place" && duet.mode !== "linked")
    )
      return;
    this.transmit({ type: "move", pair, move });
  }
  private receive(raw: string) {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return;
    }
    const msg = downstream.safeParse(json);
    if (!msg.success || msg.data.pair !== this.pair || this.closed) return;
    const data = msg.data;
    if (data.type === "state") {
      const before = this.duet;
      this.duet = data.mode ? data : undefined;
      if (!this.duet) this.clearActivity();
      this.onMode?.(before?.mode === "asking" && data.mode === "linked");
      this.notify();
    } else if (
      this.duet &&
      (data.move.type !== "place" || this.duet.mode === "linked")
    ) {
      const move = data.move;
      if (move.type === "drag") this.showActivity("drag");
      else if (move.type === "act" && move.motion === "pat")
        this.showActivity("pat");
      this.onMove?.(move);
    }
  }
  running?: Promise<void>;
  again = false;
  online = false;
  lastSync?: number;
  private trip?: OutingState;
  // 即时送出后记录已播放的本地动作，服务端回执到达时避免再次播放。
  private optimistic = new Set<string>();
  get push() {
    return this.socket?.readyState === WebSocket.OPEN;
  }
  get outing() {
    const t = this.trip;
    if (!this.pair || !t) return;
    return t.current && t.current.expires <= Date.now()
      ? { ...t, current: undefined }
      : t;
  }
  get available() {
    const p = this.db.prefs;
    return (
      !this.busy() && !p.dnd && !p.reduced && !this.db.get("sleeping", false)
    );
  }
  async travel(body: OutingRequest) {
    if (body.pair !== this.pair || !this.outing)
      throw Error("请先同步配对状态或更新中转");
    if (
      "action" in body &&
      ["invite", "accept"].includes(body.action) &&
      !this.available
    )
      throw Error("请先唤醒桌宠，退出全屏、勿扰或减少动态");
    try {
      if ("action" in body && body.action === "invite") {
        const guest = this.outing.guestLooks
          ? visitingLook(this.db.localPet)
          : undefined;
        await this.request("outings", { ...body, guest });
      } else await this.request("outings", body);
    } finally {
      await this.sync();
    }
  }
  error = "";
  closed = false;
  retry?: NodeJS.Timeout;
  reconnect?: NodeJS.Timeout;
  heartbeat?: NodeJS.Timeout;
  constructor(
    public db: Local,
    private key: () => string,
    public notify: () => void,
    private play: (scene: Scene) => void,
    private busy: () => boolean = () => false,
  ) {
    this.trip =
      db.get<OutingState | undefined>("outing", undefined) ?? undefined;
  }
  get server() {
    return this.db.get("server", "");
  }
  get pair() {
    return this.db.get<string | undefined>("pair", undefined);
  }
  get peer() {
    return this.db.get<string | undefined>("peer", undefined);
  }
  get shared() {
    return this.db.get<string | undefined>("shared", undefined);
  }
  get actionsOnly() {
    return this.db.get<boolean>("actionsOnly", false);
  }
  get canMessage() {
    return this.db.canMessage;
  }
  get active() {
    const p = this.db.prefs;
    return (
      p.door &&
      !p.dnd &&
      !p.reduced &&
      !this.busy() &&
      !this.db.get("sleeping", false)
    );
  }
  state(): Snapshot {
    const jobs = this.db.jobs();
    const plan = this.db.plan;
    return {
      pet: this.db.pet,
      duet: this.duet,
      peerActivity:
        this.duet?.pair === this.pair && !this.db.prefs.dnd
          ? this.activity
          : undefined,
      profile: this.db.profile,
      peerProfile:
        this.db.get<Profile | null>("peerProfile", null) ?? undefined,
      messages: this.canMessage,
      prefs: this.db.prefs,
      mail: this.db
        .mail()
        .map((m) => ({ ...m, pending: jobs.some((j) => j.letter === m.id) })),
      pending: jobs.length,
      account: this.db.get("account", ""),
      pair: this.pair,
      peer: this.peer,
      shared: this.shared,
      actionsOnly: this.actionsOnly,
      managed: this.db.get("managed", false),
      door: this.db.door ?? undefined,
      schedule: plan && {
        pair: plan.pair,
        version: plan.version,
        kind: plan.kind,
        hours: plan.hours,
        next: plan.next,
      },
      server: this.server,
      online: this.online,
      push: this.push,
      lastSync: this.lastSync,
      outing: this.outing,
      error: this.error,
    };
  }
  async request(
    path: string,
    body?: object,
    method = body ? "POST" : "GET",
    base = this.server,
    assetSize?: number,
  ) {
    const res = await fetch(base + "/v1/" + path, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(assetSize ? 6500 : 20000),
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(path === "device/bootstrap"
          ? {}
          : { Authorization: "Bearer " + this.key() }),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new Status(res.status);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    if (!res.body) throw Error();
    for await (const c of res.body) {
      size += c.length;
      if (size > (assetSize ?? maxWire)) throw Error();
      chunks.push(Buffer.from(c));
    }
    const buf = Buffer.concat(chunks);
    return assetSize ? buf : JSON.parse(buf.toString("utf8"));
  }
  async enroll(url: string, value: string, protect: (t: string) => string) {
    if (this.server) throw Error("此设备已入驻");
    const base = origin(url);
    const r = z
      .object({ id: uuid, token: code })
      .parse(
        await this.request("device/bootstrap", { code: value }, "POST", base),
      );
    this.db.tx(() => {
      this.db.set("server", base);
      this.db.set("account", r.id);
      this.db.set("key", protect(r.token));
    });
    this.connect();
  }
  connect() {
    if (!this.server || this.socket || this.closed) return;
    const ws = (this.socket = new WebSocket(
      this.server.replace(/^http/, "ws") + "/v1/stream",
      {
        headers: { Authorization: "Bearer " + this.key() },
        handshakeTimeout: 9000,
        maxPayload: 512,
      },
    ));
    ws.on("open", () => {
      void this.sync();
      this.heartbeat = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.ping();
      }, 30000);
    });
    ws.on("message", (m) => {
      if (m.toString() === "sync_needed") void this.sync();
      else this.receive(m.toString());
    });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearInterval(this.heartbeat);
      this.socket = undefined;
      this.clearActivity();
      this.duet = undefined;
      this.joined = undefined;
      if (!this.closed) this.notify();
      if (!this.closed)
        this.reconnect = setTimeout(
          () => this.connect(),
          10000 + Math.random() * 5000,
        );
    });
  }
  stop() {
    this.closed = true;
    this.clearActivity();
    this.duet = undefined;
    this.joined = undefined;
    clearTimeout(this.retry);
    clearTimeout(this.reconnect);
    clearInterval(this.heartbeat);
    this.socket?.terminate();
  }
  async share(pair: string, peer: string, stationery = false) {
    if (pair !== this.pair || peer !== this.peer) throw Error("配对已变化");
    const p = stationery
      ? { ...builtin("fox"), displayName: "花伴信笺" }
      : this.db.pet;
    const v = version.parse(await this.request("pet-versions", p));
    await this.request("pet-versions/" + v.id + "/share", { pair, peer });
    await this.sync();
    if (
      this.pair === pair &&
      (stationery || JSON.stringify(this.db.pet) === JSON.stringify(p))
    )
      this.db.setShared(v.id);
  }
  schedule(settings: Schedule) {
    const d = this.db.door;
    if (
      !this.online ||
      !d?.peerHours ||
      settings.pair !== this.pair ||
      (settings.version
        ? settings.version !== this.shared || settings.version !== d.current
        : !this.actionsOnly)
    )
      throw Error("请同步后确认对方门牌和当前共享形象");
    // 对方今后降低间隔，也不能比这次确认的频率更高。
    this.db.schedule({
      ...settings,
      hours: settings.hours < d.peerHours ? d.peerHours : settings.hours,
    });
  }
  // 每轮先拉取门牌和回执。计划中的 nonce 跨重启保留，只有同步到来信才确认寄出。
  private async visitIfDue() {
    const plan = this.db.plan,
      now = Date.now();
    if (!plan || now < plan.next || this.closed) return;
    if (
      now - plan.next >= 120000 ||
      this.db.prefs.dnd ||
      this.db.get("sleeping", false) ||
      this.busy()
    ) {
      this.db.schedule(plan, now);
      return;
    }
    const { pair, version, kind, nonce } = plan;
    try {
      await this.request("visits", {
        pair,
        version,
        kind,
        nonce,
        automatic: true,
      });
    } catch (e) {
      if (!(e instanceof Status && [400, 403, 409].includes(e.status))) throw e;
      if (this.db.plan?.nonce === nonce) {
        this.db.schedule(null);
        this.db.set("failed", "门牌、频率或形象已变化，自动互动已停止");
      }
    }
    await this.pull();
  }
  message(pair: string, text: string) {
    if (!this.pair || this.pair !== pair)
      throw Error("配对已变化，请重新打开信箱");
    if (!this.canMessage) throw Error("请先升级中转并同步");
    this.db.enqueue({
      path: "visits",
      body: {
        pair,
        nonce: randomUUID(),
        kind: "bell",
        note: { text: newMessage.parse(text) },
      },
    });
    this.db.set("failed", "");
    this.notify();
    void this.sync();
  }
  queue(kind: string, pair: string, letter?: string, immediate = false) {
    const v = this.actionsOnly ? undefined : this.shared;
    if (
      !this.pair ||
      pair !== this.pair ||
      (!letter && !v && !this.actionsOnly)
    )
      throw Error("请先配对并分享当前形象");
    if (letter && this.db.jobs().some((j) => j.letter === letter)) return;
    this.db.set("failed", "");
    const nonce = randomUUID();
    this.db.enqueue({
      path: letter ? "visits/" + letter + "/reaction" : "visits",
      body: {
        pair,
        nonce,
        kind,
        ...(letter || !v ? {} : { version: v }),
      },
      letter,
    });
    if (immediate && this.active) {
      this.optimistic.add(letter ?? nonce);
      this.play({
        motion: kind as Interaction,
        exchange: "out",
        letterId: letter,
      });
    }
    this.notify();
    void this.sync();
  }
  async guest(m: Letter): Promise<Pet> {
    const fallback = builtin(this.db.pet.skin === "bun" ? "fox" : "bun");
    if (!m.asset) return fallback;
    const { id, size, sha } = m.asset;
    try {
      const cached = this.db.cached(id);
      if (cached) return cached;
      const raw: Buffer = await this.request(
        "pet-versions/" + id + "/assets/pack",
        undefined,
        "GET",
        this.server,
        size,
      );
      if (
        raw.length !== size ||
        createHash("sha256").update(raw).digest("hex") !== sha
      )
        return fallback;
      const p = pet.parse(JSON.parse(raw.toString()));
      if (!this.db.mail().some((x) => x.asset?.id === id)) return fallback;
      this.db.cache(id, p);
      return p;
    } catch {
      return fallback;
    }
  }
  present(m: Letter, manual = false) {
    if (!manual && !this.active) return;
    if (!this.db.findMail(m.id)) return;
    if (m.text) {
      if (m.incoming) this.play({ motion: "wave", mailId: m.id });
      return;
    }
    this.play({
      motion: m.incoming ? m.kind : (m.answer ?? m.kind),
      exchange: m.incoming || m.answer ? "in" : "out",
      letterId: m.id,
    });
  }
  // 只有中转对账成功才演送出；旧信重拉和丢包重试不能重复挥手。
  private confirmed(rows: Letter[]) {
    const jobs = this.db.jobs();
    const plan = this.db.plan;
    for (const row of rows) {
      if (
        this.optimistic.delete(row.nonce) ||
        (row.incoming && row.answer && this.optimistic.delete(row.id))
      )
        continue;
      if (
        !row.incoming &&
        !row.text &&
        (row.nonce === plan?.nonce ||
          jobs.some((j) => !j.letter && j.body.nonce === row.nonce))
      )
        return { motion: row.kind, exchange: "out", letterId: row.id } as const;
      if (
        row.incoming &&
        row.answer &&
        jobs.some((j) => j.letter === row.id && j.body.kind === row.answer)
      )
        return {
          motion: row.answer,
          exchange: "out",
          letterId: row.id,
        } as const;
    }
  }
  async pull() {
    let more = true,
      restoring = false;
    while (more) {
      const sent = Date.now();
      const data = page.parse(
        await this.request("sync?after=" + this.db.get("cursor", 0)),
      );
      restoring ||= data.reset;
      const outgoing =
        !restoring && this.pair === data.pair
          ? this.confirmed(data.letters)
          : undefined;
      const t = data.outing;
      const current = t?.current;
      if (t && current) {
        // 按服务端剩余时间计算本地截止点，断线也能回家。
        current.expires =
          sent + Math.min(outingDuration, current.expires - t.now);
      }
      const plays = this.db.apply(data, this.active && !restoring);
      this.trip = t;
      this.join();
      more = data.more;
      if (t && current) {
        if (
          !more &&
          current.host &&
          current.phase === "pending" &&
          t.mode === "allow" &&
          this.available &&
          current.expires > Date.now()
        ) {
          try {
            await this.request("outings", {
              pair: this.pair,
              id: current.id,
              action: "accept",
            });
            this.again = true;
          } catch (e) {
            if (!(e instanceof Status && [403, 409].includes(e.status)))
              throw e;
          }
        }
        if (current.phase === "away") continue;
      }
      const latest = plays.at(-1);
      if (latest) this.present(latest);
      else if (
        outgoing &&
        !this.busy() &&
        !this.db.get("sleeping", false) &&
        !this.db.prefs.dnd
      )
        this.play(outgoing);
    }
  }
  sync(): Promise<void> {
    if (!this.server || this.closed) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.cycle().finally(() => {
      this.running = undefined;
      if (this.again) {
        this.again = false;
        return this.sync();
      }
    });
    return this.running;
  }
  private async cycle() {
    try {
      await this.pull();
      const pair = this.pair;
      const profile = this.db.profile;
      const published = this.db.get("publishedProfile", "");
      if (
        pair &&
        this.db.get("messages", false) &&
        (published || profile.name || profile.status !== "unset") &&
        published !== JSON.stringify(profile)
      ) {
        await this.request("profile", { pair, ...profile });
        this.db.set("publishedProfile", JSON.stringify(profile));
      }
      const jobs = this.db.jobs();
      for (const job of jobs) {
        if (job.body.note && !this.canMessage) continue;
        try {
          await this.request(job.path, job.body);
        } catch (e) {
          if (!(e instanceof Status && [400, 403, 409].includes(e.status)))
            throw e;
          if (
            e.status === 403 &&
            job.body.version &&
            job.body.version === this.shared
          )
            this.db.setShared(null);
          this.db.set("failed", "有一封信或回礼已失效，未重复投递");
          this.db.done(job.body.nonce);
        }
      }
      if (jobs.length) await this.pull();
      await this.visitIfDue();
      this.online = true;
      this.lastSync = Date.now();
      this.error = this.db.get("failed", "");
    } catch (e) {
      this.online = false;
      if (e instanceof Status && e.status === 401) {
        this.trip = undefined;
        this.db.set("outing", null);
      }
      this.error =
        e instanceof Status ? e.message : "暂时离线，联网后会自动补拉";
      if (!this.closed && this.db.jobs().length && !this.retry)
        this.retry = setTimeout(
          () => {
            this.retry = undefined;
            void this.sync();
          },
          6000 + Math.random() * 3000,
        );
    }
    this.notify();
  }
}
