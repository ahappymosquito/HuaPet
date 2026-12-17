// 只查询 HuaPet 的 GitHub 正式版，按固定附件名下载并核对字节数及摘要。
import { createHash } from "node:crypto";
import { desktopTarget, maxBytes, newer } from "./upgrade";

const repo = "ahappymosquito/HuaPet";
const api = "https://api.github.com/repos/" + repo + "/releases/latest";
const headers = { "User-Agent": "HuaPet-Desktop" };
export type Release = {
  version: string;
  url: string;
  size: number;
  digest?: string;
};

async function readLimited(
  res: Response,
  limit: number,
  progress?: (percent: number) => void,
  received?: () => void,
) {
  if (!res.ok || !res.body) throw Error("GitHub 暂时不可用，请稍后重试。");
  if (Number(res.headers.get("content-length")) > limit)
    throw Error("更新数据过大");
  const chunks: Buffer[] = [];
  let size = 0,
    last = 0;
  for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
    received?.();
    size += part.byteLength;
    if (size > limit) throw Error("更新数据过大");
    chunks.push(Buffer.from(part));
    const percent = Math.floor((100 * size) / limit);
    if (percent !== last) progress?.(percent);
    last = percent;
  }
  return Buffer.concat(chunks);
}

export async function latestRelease(
  current: string,
  target = desktopTarget,
  request = fetch,
): Promise<Release | undefined> {
  const res = await request(api, {
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(15000),
    headers: { ...headers, Accept: "application/vnd.github+json" },
  });
  if (res.status === 403 || res.status === 429)
    throw Error("GitHub 请求受限，请稍后重试。");
  const data = JSON.parse(
    (await readLimited(res, 1024 * 1024)).toString("utf8"),
  );
  if (
    data?.draft !== false ||
    data.prerelease !== false ||
    typeof data.tag_name !== "string" ||
    !Array.isArray(data.assets)
  )
    throw Error("未获取到有效的 GitHub 正式版");
  const tag: string = data.tag_name;
  const version = tag.replace(/^v/, "");
  if (!newer(version, current)) return;
  const url =
    "https://github.com/" +
    repo +
    "/releases/download/" +
    tag +
    "/" +
    target.packageName;
  const assets = data.assets.filter(
    (a: { name?: string }) => a?.name === target.packageName,
  );
  const a = assets[0];
  if (
    assets.length !== 1 ||
    a.state !== "uploaded" ||
    a.browser_download_url !== url ||
    !Number.isSafeInteger(a.size) ||
    a.size < 65 ||
    a.size > maxBytes ||
    (a.digest != null &&
      (typeof a.digest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(a.digest)))
  ) {
    throw Error(
      "v" + version + " 暂无兼容的签名更新包，请在 GitHub 查看发布说明。",
    );
  }
  return { version, url, size: a.size, digest: a.digest ?? undefined };
}

export async function downloadRelease(
  release: Release,
  progress: (percent: number) => void,
  request = fetch,
) {
  let url = new URL(release.url);
  const idle = new AbortController();
  const signal = AbortSignal.any([
    idle.signal,
    AbortSignal.timeout(10 * 60 * 1000),
  ]);
  const timer = setTimeout(() => idle.abort(), 60000);
  try {
    for (let i = 0; i <= 4; i++) {
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.port ||
        ![
          "github.com",
          "release-assets.githubusercontent.com",
          "objects.githubusercontent.com",
        ].includes(url.hostname)
      )
        throw Error("GitHub 下载地址不受信任");
      timer.refresh();
      const res = await request(url, {
        headers,
        redirect: "manual",
        credentials: "omit",
        signal,
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        await res.body?.cancel();
        const location = res.headers.get("location");
        if (!location) break;
        url = new URL(location, url);
        continue;
      }
      const bytes = await readLimited(res, release.size, progress, () =>
        timer.refresh(),
      );
      if (bytes.length !== release.size)
        throw Error("更新包下载不完整，请重试。");
      if (
        release.digest &&
        "sha256:" + createHash("sha256").update(bytes).digest("hex") !==
          release.digest
      )
        throw Error("更新包摘要校验失败，请重试。");
      return bytes;
    }
    throw Error("GitHub 下载跳转异常，请稍后重试。");
  } finally {
    clearTimeout(timer);
  }
}
