// 仅在用户启用后按网络位置或指定城市查天气，粗化坐标，不返回 IP 和坐标。
import { z } from "zod";
import type { Conditions } from "./weather";

const place = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
const name = z.string().trim().min(1).max(100);
const temperature = z.number().min(-120).max(90);
const conditions = z.object({
  time: z.int(),
  temperature_2m: temperature,
  apparent_temperature: temperature,
  weather_code: z.int().min(0).max(99),
});

function sky(code: number) {
  if (code === 0) return "晴";
  if (code <= 2) return "多云";
  if (code === 3) return "阴";
  if (code === 45 || code === 48) return "雾";
  if (code >= 95) return "雷雨";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "雪";
  if (code >= 51 && code <= 82) return "雨";
  return "";
}

export async function readWeather(
  city: string,
  signal: AbortSignal,
  request = fetch,
): Promise<Conditions> {
  async function json(url: URL) {
    const response = await request(url, {
      signal,
      redirect: "error",
      credentials: "omit",
    });
    if (!response.ok) throw Error();
    return response.json();
  }
  async function locate() {
    if (!city) {
      const url = new URL(
        "https://ipwho.is/?lang=zh-CN&fields=success,city,latitude,longitude",
      );
      return place
        .extend({ success: z.literal(true), city: name })
        .parse(await json(url));
    }
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.search = new URLSearchParams({
      name: city.replace("，", ","),
      language: "zh",
      count: "1",
    }).toString();
    const {
      results: [first],
    } = z
      .object({
        results: z
          .array(
            place.extend({
              name,
              admin1: name.optional(),
              country: name.optional(),
            }),
          )
          .min(1),
      })
      .parse(await json(url));
    const region = first.admin1 !== first.name ? first.admin1 : first.country;
    return { ...first, city: [first.name, region].filter(Boolean).join(" · ") };
  }
  const location = await locate();
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: location.latitude.toFixed(1),
    longitude: location.longitude.toFixed(1),
    current: "temperature_2m,apparent_temperature,weather_code",
    timeformat: "unixtime",
  }).toString();
  const { current } = z.object({ current: conditions }).parse(await json(url));
  return {
    city: location.city,
    time: current.time * 1000,
    temperature: current.temperature_2m,
    feels: current.apparent_temperature,
    sky: sky(current.weather_code),
  };
}
