// 管理本机天气读数及提醒频率，发送前核对配对和用户看到的那条建议。
import { randomUUID } from "node:crypto";
import { hour } from "../../packages/protocol";
import type { Local } from "./local";
import type { Command } from "./model";

export type Conditions = {
  city: string;
  time: number;
  temperature: number;
  feels: number;
  sky: string;
};
type Reading = Conditions & { id: string };
export type WeatherState = {
  city: string;
  loading: boolean;
  error?: string;
  current?: Reading;
  suggestion?: string;
};

const messages = [
  "出门多穿一件呀，别冻着了。给你一个暖暖的抱抱！",
  "今天有好好穿暖吗？忙完喝点热的，照顾好自己哦。",
  "怕你着凉，想提醒你带件外套。隔着屏幕抱抱你～",
];

function fresh(r: Reading, now: number) {
  return r.time <= now + hour / 4 && now - r.time < 2 * hour;
}

export class WeatherCare {
  private city: string | null;
  private current?: Reading;
  private pending?: AbortController;
  private error?: string;
  private next = 0;

  constructor(
    private db: Local,
    private read: (city: string, signal: AbortSignal) => Promise<Conditions>,
    private changed: () => void,
    private now = () => Date.now(),
  ) {
    this.city = db.get<string | null>("weatherCity", null);
  }

  state(): WeatherState | undefined {
    if (this.city === null) return;
    const now = this.now();
    const current =
      this.current && fresh(this.current, now) ? this.current : undefined;
    const h = new Date(now).getHours();
    let suggestion: string | undefined;
    if (
      current &&
      Math.min(current.temperature, current.feels) <= 10 &&
      h >= 8 &&
      h < 22 &&
      !this.db.prefs.dnd &&
      now - this.db.get("weatherHandled", 0) >= 24 * hour
    ) {
      suggestion =
        messages[Math.floor(current.time / (24 * hour)) % messages.length];
    }
    return {
      city: this.city,
      loading: !!this.pending,
      error: this.error,
      current,
      suggestion,
    };
  }

  configure(city: string | null) {
    this.db.set("weatherCity", city);
    this.pending?.abort();
    this.pending = undefined;
    this.current = undefined;
    this.error = undefined;
    this.city = city;
    this.next = 0;
    if (city === null) this.changed();
    return this.tick();
  }

  async tick() {
    if (this.city === null || this.pending || this.now() < this.next) return;
    const task = new AbortController();
    this.pending = task;
    this.error = undefined;
    this.changed();
    try {
      const data = await this.read(
        this.city,
        AbortSignal.any([task.signal, AbortSignal.timeout(12000)]),
      );
      if (task.signal.aborted) return;
      const reading = { ...data, id: randomUUID() };
      if (!fresh(reading, this.now())) throw Error();
      this.current = reading;
      this.next = this.now() + hour;
    } catch {
      if (task.signal.aborted) return;
      this.current = undefined;
      this.error = "暂时取不到天气，请检查城市或网络。15 分钟后自动重试。";
      this.next = this.now() + hour / 4;
    } finally {
      if (this.pending === task) {
        this.pending = undefined;
        this.changed();
      }
    }
  }

  takeHint() {
    const now = this.now();
    if (
      !this.state()?.suggestion ||
      !this.db.prefs.bubbles ||
      now - this.db.get("weatherHint", 0) < 24 * hour
    )
      return;
    this.db.set("weatherHint", now);
    return this.db.get("pair", "") && this.db.get("messages", false)
      ? "天冷啦，点我送句暖话"
      : "天冷啦，记得添衣哦";
  }

  act(
    c: Extract<Command, { op: "care" }>,
    send: (pair: string, text: string) => void,
  ) {
    const state = this.state();
    if (
      !state?.suggestion ||
      state.current?.id !== c.reading ||
      this.db.get("pair", "") !== c.pair ||
      !this.db.get("messages", false)
    )
      throw Error("天气或配对已变化，请重新查看建议");
    if (c.action === "send") send(c.pair, state.suggestion);
    this.db.set("weatherHandled", this.now());
    this.changed();
  }
}
