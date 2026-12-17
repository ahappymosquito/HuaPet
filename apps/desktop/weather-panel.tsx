// 天气设置、温度摘要和一键关心建议，在小窝与信箱共用同一条预览。
import React, { useState } from "react";
import { CloudSun, Send, ChevronDown } from "lucide-react";
import type { Bridge, Command, Snapshot } from "./model";
import type { WeatherState } from "./weather";
import { peerName } from "./personal";

type Props = {
  s: Snapshot;
  run: (c: Command, message?: string) => ReturnType<Bridge["run"]>;
};

function Summary({ weather }: { weather: WeatherState }) {
  const { current, loading, error } = weather;
  if (!current) return <small role="status">{error || "正在查询天气…"}</small>;
  return (
    <div>
      <strong>
        {current.city}　{current.sky} {current.temperature}°C
      </strong>
      <small>
        体感 {current.feels}°C ·{" "}
        {loading
          ? "更新中"
          : new Date(current.time).toLocaleTimeString("zh-CN", {
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
        · Open-Meteo
      </small>
    </div>
  );
}

export function WeatherSettings({ s, run }: Props) {
  const w = s.weather;
  const [city, set] = useState(w?.city ?? "");
  const target = city.trim();
  return (
    <details className="fold weather-settings">
      <summary>
        <CloudSun size={19} />
        天气关心
        <small>{!w ? "已关闭" : w.city || "网络定位"}</small>
        <ChevronDown size={18} />
      </summary>
      <p>
        气温或体感温度不超过 10°C 时，{s.pet.displayName} 会在 8 点到 22
        点间提醒你添衣，每 24 小时最多一次。配对后还能一键送句暖话。
      </p>
      <small>
        留空时由 ipwho.is 根据公网 IP
        估算城市。异地或定位不准时，可填写对方的城市，由 Open-Meteo 查找，跳过
        IP 定位。坐标取一位小数后发给 Open-Meteo
        查询天气。位置不会发给对方或中转。
      </small>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault();
          void run({ op: "weather", city: target });
        }}
      >
        <input
          aria-label="关注的城市"
          placeholder="留空用网络定位，或填城市名"
          maxLength={60}
          value={city}
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary" disabled={w?.loading && target === w.city}>
          {target === w?.city
            ? "刷新天气"
            : target
              ? "使用此城市"
              : "使用网络定位"}
        </button>
        {w && (
          <button
            type="button"
            onClick={() => {
              set("");
              void run({ op: "weather", city: null });
            }}
          >
            关闭
          </button>
        )}
      </form>
      {w && <Summary weather={w} />}
    </details>
  );
}

export function WeatherCard({ s, run, inbox }: Props & { inbox?: boolean }) {
  const w = s.weather;
  if (!w) return null;
  const pair = s.pair;
  const reading = w.current?.id;
  const offer = pair && s.messages && reading && w.suggestion;
  if (inbox && !offer) return null;
  return (
    <section className="weather-card" aria-label="天气关心">
      <div className="line">
        <CloudSun size={23} />
        <Summary weather={w} />
      </div>
      {pair && reading && offer && (
        <>
          <p>{offer}</p>
          <div className="line">
            <button
              className="primary"
              onClick={() =>
                run(
                  { op: "care", pair, reading, action: "send" },
                  s.online ? "已加入发件箱" : "已暂存，联网后投递",
                )
              }
            >
              <Send />
              一键发给{peerName(s)}
            </button>
            <button
              onClick={() => run({ op: "care", pair, reading, action: "skip" })}
            >
              跳过
            </button>
            {!s.online && <small>离线中，联网后投递</small>}
          </div>
        </>
      )}
    </section>
  );
}
