// 校验睡衣小窝专用应用更新包。固定文件表和内置公钥，安装版与便携版共用本地切换逻辑。
import { verify, createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmdirSync,
  mkdtempSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { readFile, stat } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
export const bundleFiles = [
  "program.cjs",
  "preload.cjs",
  "ui.js",
  "index.html",
  "style.css",
  "room.png",
  "costume.png",
  "icon.png",
];
export const channel = "huapet.pajamas.win32.x64.1";
export const packageName = "HuaPet-Pajamas.hpu";
export const maxBytes = 16 * 1024 * 1024;
type Contents = {
  channel: string;
  version: string;
  files: Record<string, string>;
};
export function newer(target: string, current: string) {
  const format = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
  if (!format.test(target) || !format.test(current)) throw Error("版本号无效");
  const a = target.split(".").map(Number),
    b = current.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
export function unpack(bytes: Buffer, key: string): Contents {
  if (
    bytes.length > maxBytes ||
    bytes.length < 65 ||
    !verify(null, bytes.subarray(64), key, bytes.subarray(0, 64))
  )
    throw Error("更新包签名无效");
  const data: Contents = JSON.parse(
    gunzipSync(bytes.subarray(64), {
      maxOutputLength: 40 * 1024 * 1024,
    }).toString("utf8"),
  );
  if (
    data.channel !== channel ||
    typeof data.version !== "string" ||
    !data.files ||
    Object.keys(data.files).length !== bundleFiles.length ||
    !bundleFiles.every(
      (k) => typeof data.files[k] === "string" && data.files[k].length > 0,
    )
  )
    throw Error("更新包不适用于当前版本");
  newer(data.version, "0.0.0");
  return data;
}
export async function fetchPackage(source: string) {
  if (/^https:/i.test(source)) {
    const url = new URL(source);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error("请填写无密钥的 HTTPS 更新包地址");
    const res = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok || !res.body) throw Error("更新包暂时不可用");
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.byteLength;
      if (size > maxBytes) throw Error("更新包过大");
      chunks.push(Buffer.from(part));
    }
    return Buffer.concat(chunks);
  }
  if (/^[a-z]+:\/\//i.test(source)) throw Error("更新地址必须使用 HTTPS");
  const path = join(source, packageName);
  const info = await stat(path);
  if (!info.isFile() || info.size > maxBytes) throw Error("本地更新包无效");
  return readFile(path);
}
export function stagePackage(
  root: string,
  bytes: Buffer,
  key: string,
  current: string,
) {
  const data = unpack(bytes, key);
  if (!newer(data.version, current)) return;
  mkdirSync(root, { recursive: true });
  const active = join(root, packageName);
  if (existsSync(active) && statSync(active).size <= maxBytes) {
    let previous: string | undefined;
    try {
      previous = unpack(readFileSync(active), key).version;
    } catch {
      /* 损坏的缓存可由有效新包替换。 */
    }
    if (previous && newer(previous, data.version)) return previous;
  }
  const staging = mkdtempSync(join(root, "stage-"));
  writeFileSync(join(staging, packageName), bytes, { flag: "wx" });
  renameSync(join(staging, packageName), active);
  rmdirSync(staging);
  return data.version;
}
export function bootPath(root: string, key: string, base: string) {
  const file = join(root, packageName);
  if (!existsSync(file) || statSync(file).size > maxBytes) return;
  const data = unpack(readFileSync(file), key);
  if (!newer(data.version, base)) return;
  const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex");
  const dir = join(root, "v" + data.version);
  if (!existsSync(dir)) {
    const staging = mkdtempSync(join(root, "apply-"));
    for (const name of bundleFiles)
      writeFileSync(
        join(staging, name),
        Buffer.from(data.files[name], "base64"),
        { flag: "wx" },
      );
    renameSync(staging, dir);
  }
  for (const name of bundleFiles)
    if (
      digest(readFileSync(join(dir, name))) !==
      digest(Buffer.from(data.files[name], "base64"))
    )
      throw Error("更新文件校验失败");
  return join(dir, "program.cjs");
}
