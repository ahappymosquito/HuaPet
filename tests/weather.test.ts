// 用模拟天气、内存信箱和静态组件验证隐私边界、限频、取消和一键投递。
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hour } from "../packages/protocol";
import { Local } from "../apps/desktop/local";
import { command } from "../apps/desktop/model";
import { Sync } from "../apps/desktop/sync";
import { WeatherCare, type Conditions } from "../apps/desktop/weather";
import { readWeather } from "../apps/desktop/weather-source";
import { WeatherCard, WeatherSettings } from "../apps/desktop/weather-panel";

const noon = new Date(2026, 11, 17, 12).getTime();
const cold = {
  city: "测试城",
  time: noon,
  temperature: 12,
  feels: 10,
  sky: "晴",
};
function setup(t: TestContext) {
  const db = new Local(":memory:");
  t.after(() => db.db.close());
  const pair = randomUUID();
  db.set("pair", pair);
  db.set("messages", true);
  db.set("permanentMail", true);
  const client = new Sync(
    db,
    () => "",
    () => {},
    () => {},
  );
  let now = noon;
  const make = () =>
    new WeatherCare(
      db,
      async () => ({ ...cold, time: now }),
      () => {},
      () => now,
    );
  return { db, pair, client, make, clock: (at: number) => (now = at) };
}

test("网络定位只传粗略坐标，手填城市不查 IP，返回值不含位置原始字段", async () => {
  const calls: URL[] = [];
  const coords = { latitude: 31.231, longitude: 121.478 };
  const request: typeof fetch = async (input, init) => {
    assert.equal(init?.redirect, "error");
    assert.equal(init?.credentials, "omit");
    const url = new URL(String(input));
    calls.push(url);
    if (url.hostname === "ipwho.is")
      return Response.json({
        success: true,
        city: "测试城",
        ip: "example",
        ...coords,
      });
    if (url.hostname === "geocoding-api.open-meteo.com")
      return Response.json({ results: [{ name: "测试城", ...coords }] });
    assert.equal(url.origin, "https://api.open-meteo.com");
    assert.equal(url.searchParams.get("latitude"), "31.2");
    assert.equal(url.searchParams.get("longitude"), "121.5");
    assert.equal(url.searchParams.get("timeformat"), "unixtime");
    assert.doesNotMatch(url.href, /example|31\.231|121\.478/);
    return Response.json({
      current: {
        time: noon / 1000,
        temperature_2m: 12,
        apparent_temperature: 10,
        weather_code: 0,
      },
    });
  };
  const signal = new AbortController().signal;
  assert.deepEqual(await readWeather("", signal, request), cold);
  assert.deepEqual(await readWeather("测试城", signal, request), cold);
  assert.deepEqual(
    calls.map((url) => url.hostname),
    [
      "ipwho.is",
      "api.open-meteo.com",
      "geocoding-api.open-meteo.com",
      "api.open-meteo.com",
    ],
  );
  assert.equal(calls[2].searchParams.get("name"), "测试城");
  for (const bad of [
    { success: false, ...coords },
    { success: true, city: "错误", ...coords, longitude: 200 },
  ])
    await assert.rejects(
      readWeather("", signal, async () => Response.json(bad)),
    );
  assert.ok(
    !command.safeParse({ op: "weather", city: "https://example.org" }).success,
  );
});

test("默认不查，切换和关闭时取消过期查询，失败不显示旧天气", async (t) => {
  const { db } = setup(t);
  let now = noon;
  const calls: AbortSignal[] = [];
  let finish!: (data: Conditions) => void;
  const pending = new Promise<Conditions>((resolve) => {
    finish = resolve;
  });
  const w = new WeatherCare(
    db,
    async (city, signal) => {
      calls.push(signal);
      if (!city) return pending;
      if (calls.length === 2) return { ...cold, temperature: 16, feels: 17 };
      if (calls.length === 3) throw Error("private");
      return cold;
    },
    () => {},
    () => now,
  );
  await w.tick();
  assert.equal(w.state(), undefined);
  assert.equal(calls.length, 0);
  const old = w.configure("");
  await w.configure("测试城");
  assert.equal(calls[0].aborted, true);
  finish(cold);
  await old;
  assert.equal(w.state()?.current?.feels, 17);
  assert.equal(w.state()?.suggestion, undefined);
  await w.tick();
  assert.equal(calls.length, 2);
  now += hour;
  await w.tick();
  assert.ok(w.state()?.error && !w.state()?.error?.includes("private"));
  assert.equal(w.state()?.current, undefined);
  await w.tick();
  assert.equal(calls.length, 3);
  now += hour;
  await w.tick();
  assert.equal(calls.length, 4);
  assert.ok(w.state()?.error);
  await w.configure(null);
  assert.equal(w.state(), undefined);
  assert.equal(db.get("weatherCity", ""), null);
});

test("夜间、勿扰、关闭气泡不打扰，重启与刷新仍受 24 小时限制", async (t) => {
  const { db, make, clock } = setup(t);
  const w = make();
  clock(noon - 5 * hour);
  await w.configure("");
  assert.equal(w.takeHint(), undefined);
  clock(noon);
  db.set("prefs", { dnd: true });
  await w.tick();
  assert.equal(w.takeHint(), undefined);
  db.set("prefs", { bubbles: false });
  assert.equal(w.takeHint(), undefined);
  db.set("prefs", {});
  assert.match(w.takeHint()!, /暖话/);
  const other = make();
  await other.tick();
  assert.equal(other.takeHint(), undefined);
  clock(noon + 10 * hour);
  await other.tick();
  assert.equal(other.state()?.suggestion, undefined);
  clock(noon + 24 * hour);
  db.set("pair", null);
  await other.tick();
  assert.match(other.takeHint()!, /添衣/);
  assert.equal(db.jobs().length, 0);
});

test("卡片只对配对信箱开放发送，拒绝旧快照、换人和连点，离线只排一封预览文字", async (t) => {
  const { db, client, pair, make } = setup(t);
  const w = make();
  const run = async () => assert.fail("渲染不应发送命令");
  const s = client.state();
  const settings = renderToStaticMarkup(
    createElement(WeatherSettings, { s, run }),
  );
  assert.match(settings, /已关闭/);
  assert.match(settings, /ipwho.is/);
  await w.configure("");
  s.weather = w.state();
  const html = renderToStaticMarkup(
    createElement(WeatherCard, { s, run, inbox: true }),
  );
  assert.match(html, /一键发给/);
  assert.match(html, /跳过/);
  assert.ok(html.includes(s.weather!.suggestion!));
  assert.equal(
    renderToStaticMarkup(
      createElement(WeatherCard, {
        s: { ...s, messages: false },
        run,
        inbox: true,
      }),
    ),
    "",
  );
  const c = {
    op: "care",
    action: "send",
    pair,
    reading: s.weather!.current!.id,
  } as const;
  assert.ok(command.safeParse(c).success);
  assert.ok(!command.safeParse({ ...c, text: "替换" }).success);
  const send = client.message.bind(client);
  assert.throws(() => w.act({ ...c, pair: randomUUID() }, send));
  assert.throws(() => w.act({ ...c, reading: randomUUID() }, send));
  assert.throws(() =>
    w.act(c, () => {
      throw Error("队列故障");
    }),
  );
  assert.equal(db.jobs().length, 0);
  w.act(c, send);
  assert.throws(() => w.act(c, send));
  assert.equal(db.jobs().length, 1);
  assert.deepEqual(db.jobs()[0].body.note, {
    text: s.weather!.suggestion,
  });
  assert.ok(!JSON.stringify(db.jobs()).includes("测试城"));
  const other = make();
  await other.tick();
  assert.equal(other.state()?.suggestion, undefined);
});

test("跳过和读数过期都不发送", async (t) => {
  const { db, pair, make, clock } = setup(t);
  const w = make();
  await w.configure("");
  const c = {
    op: "care",
    action: "skip",
    pair,
    reading: w.state()!.current!.id,
  } as const;
  w.act(c, () => assert.fail());
  await w.configure("");
  assert.equal(w.state()?.suggestion, undefined);
  clock(noon + 24 * hour);
  await w.tick();
  const reading = w.state()!.current!.id;
  assert.ok(w.state()?.suggestion);
  clock(noon + 26 * hour);
  assert.throws(
    () => w.act({ ...c, reading, action: "send" }, () => assert.fail()),
    /变化/,
  );
  assert.equal(db.jobs().length, 0);
});

test("旧中转未支持永久信箱时只提醒添衣，不允许发送暖话", async (t) => {
  const { db, pair, make } = setup(t);
  db.set("permanentMail", false);
  const w = make();
  await w.configure("");
  assert.match(w.takeHint()!, /添衣/);
  assert.throws(
    () =>
      w.act(
        {
          op: "care",
          action: "send",
          pair,
          reading: w.state()!.current!.id,
        },
        () => assert.fail(),
      ),
    /配对已变化/,
  );
  assert.equal(db.jobs().length, 0);
});
